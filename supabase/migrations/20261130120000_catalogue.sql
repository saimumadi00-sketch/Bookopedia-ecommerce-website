-- Phase 1 catalogue: genres and books, readable by everyone, writable by no one through the Data API.
-- Ported from server/src/db/migrations/001_initial_schema.sql (MySQL) to Postgres.
-- FILE: migration 20261130120000_catalogue.sql — the first migration: the catalogue tables, two read-only views,
--   and the search_books() function.
-- Design patterns / concepts:
--   - Normalised schema: categories (1) → books (many) through a foreign key.
--   - Row Level Security (RLS): every row is checked against a policy before anyone can read or write it.
--   - View as an API shape (Adapter): book_list / genre_list rename columns into what the browser expects.
--   - Stored procedure: search_books() runs search, filtering, sorting and paging inside the database.
-- Connected to: later migrations (store.sql adds archived, cover, sample; reader.sql adds reviews); client/tests/catalogue.test.js
--   calls search_books and book_list. The live website now reads books through store_snapshot() instead.

-- Genres ("stalls").
create table public.categories (
  -- Auto-numbered primary key.
  category_id   int generated always as identity primary key,
  -- Display name, unique (e.g. 'Novel').
  category_name varchar(80)  not null unique,
  -- Optional blurb.
  description   text,
  -- URL-friendly name, unique (e.g. 'science-fiction').
  slug          varchar(100) not null unique
);

-- Books.
create table public.books (
  -- Auto-numbered primary key.
  book_id             int generated always as identity primary key,
  -- Genre; a genre cannot be deleted while books use it (restrict); id changes follow (cascade).
  category_id         int           not null references public.categories (category_id) on delete restrict on update cascade,
  -- Title.
  title               varchar(200)  not null,
  -- Author.
  author              varchar(150)  not null,
  -- ISBN, unique across the catalogue.
  isbn                varchar(20)   not null unique,
  -- Price in taka with 2 decimals; never negative.
  price               numeric(10,2) not null check (price >= 0),
  -- Copies in stock; never negative (checkout relies on this check).
  stock_qty           int           not null default 0 check (stock_qty >= 0),
  -- Show "low stock" at or below this number.
  low_stock_threshold int           not null default 5 check (low_stock_threshold >= 0),
  -- Cover image URL (later replaced by books.cover).
  image_url           varchar(255),
  -- Publication year.
  published_year      smallint,
  -- Blurb.
  description         text
);
-- Index to speed up "books in this genre" queries.
create index books_category_id_idx on public.books (category_id);

-- Turn on Row Level Security: with no policy, nobody can read or write.
alter table public.categories enable row level security;
-- Same for books.
alter table public.books enable row level security;

-- Read-only for the public. Writes come later through admin-only paths (Phase 3).
-- Table privilege: guests (anon) and signed-in users may SELECT.
grant select on public.categories, public.books to anon, authenticated;
-- RLS policy: every genre row is readable.
create policy "Anyone can read genres" on public.categories for select to anon, authenticated using (true);
-- RLS policy: every book row is readable.
create policy "Anyone can read books" on public.books for select to anon, authenticated using (true);

-- The shapes the storefront reads. security_invoker keeps the tables' RLS in force.
-- book_list: books joined to their genre, with browser-friendly column names.
create view public.book_list with (security_invoker = true) as
select
  -- id instead of book_id.
  b.book_id             as id,
  -- Title.
  b.title,
  -- Author.
  b.author,
  -- ISBN.
  b.isbn,
  -- Price.
  b.price,
  -- stock instead of stock_qty.
  b.stock_qty           as stock,
  -- camelCase for JavaScript.
  b.low_stock_threshold as "lowStockThreshold",
  -- camelCase.
  b.image_url           as "imageUrl",
  -- year.
  b.published_year      as year,
  -- Blurb.
  b.description,
  -- Genre slug.
  c.slug                as genre,
  -- Genre display name.
  c.category_name       as "genreName"
-- From books…
from public.books b
-- …joined to their genre.
join public.categories c on c.category_id = b.category_id;

-- genre_list: each genre with how many books it has.
create view public.genre_list with (security_invoker = true) as
select
  -- id.
  c.category_id   as id,
  -- Slug.
  c.slug,
  -- Name.
  c.category_name as name,
  -- Blurb.
  c.description,
  -- Count of books in this genre.
  (select count(*) from public.books b where b.category_id = c.category_id)::int as "bookCount"
-- From genres.
from public.categories c;

-- Both views readable by guests and users.
grant select on public.book_list, public.genre_list to anon, authenticated;

-- Search by title, author or ISBN (hyphens ignored), filter by genre, sort, page.
-- Returns { total, books: [...] } so the page count is known even past the last page.
create function public.search_books(
  -- Search text (optional).
  q           text default null,
  -- Genre slug filter (optional).
  genre       text default null,
  -- 'title' | 'price-asc' | 'price-desc' | 'newest'.
  sort        text default 'title',
  -- Results per page.
  page_size   int  default 24,
  -- Page to return (1-based).
  page_number int  default 1
)
-- One JSON object.
returns jsonb
-- Procedural SQL.
language plpgsql
-- Reads only (lets Postgres optimise).
stable
-- Runs with the caller's permissions, so RLS applies.
security invoker
-- Empty search path: every object must be schema-qualified (protects against search-path attacks).
set search_path = ''
as $$
declare
  -- Trimmed search text, or null if blank.
  term    text := nullif(btrim(q), '');
  -- The query without hyphens and spaces (for ISBN search).
  digits  text := regexp_replace(coalesce(q, ''), '[-\s]', '', 'g');
  -- LIKE pattern, built below.
  pattern text;
begin
  -- Reject unknown sort values (error code 22023 = invalid parameter; the browser shows the message).
  if search_books.sort not in ('title', 'price-asc', 'price-desc', 'newest') then
    raise exception 'Unknown sort: %', search_books.sort using errcode = '22023';
  end if;
  -- Bound the page size and number (prevents huge or abusive queries).
  if page_size not between 1 and 100 or page_number not between 1 and 10000 then
    raise exception 'Page size must be 1-100 and page number 1-10000' using errcode = '22023';
  end if;
  -- Bound the search length.
  if length(term) > 100 then
    raise exception 'Search is limited to 100 characters' using errcode = '22023';
  end if;

  -- LIKE wildcards in the visitor's text are matched literally.
  -- Escape \ % _ so a visitor's "%" is treated as a character, not a wildcard.
  pattern := '%' || replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  -- Build and return the result.
  return (
    -- Step 1: books matching the genre and the search text.
    with matched as (
      -- All columns of the view.
      select v.*
      from public.book_list v
      -- Genre filter (null = any genre).
      where (search_books.genre is null or v.genre = search_books.genre)
        and (
          -- No search text → everything.
          term is null
          -- Title contains the text (case-insensitive).
          or v.title ilike pattern
          -- Author contains the text.
          or v.author ilike pattern
          -- Digits (optionally ending in X) → match the start of the ISBN.
          or (digits ~ '^\d+[Xx]?$' and v.isbn like digits || '%')
        )
    ),
    -- Step 2: number the rows in the requested order.
    ranked as (
      -- Each match with its position (rn).
      select m.*, row_number() over (
        order by
          -- Cheapest first.
          case when search_books.sort = 'price-asc'  then m.price end asc,
          -- Most expensive first.
          case when search_books.sort = 'price-desc' then m.price end desc,
          -- Newest first, unknown years last.
          case when search_books.sort = 'newest'     then m.year  end desc nulls last,
          -- Tie-breaker / default: by title.
          m.title asc
      ) as rn
      from matched m
    )
    -- Step 3: { total, books } with only the requested page.
    select jsonb_build_object(
      -- Total number of matches.
      'total', (select count(*) from ranked),
      -- The page's books as JSON (without the rn helper column), or [] if none.
      'books', coalesce(
        (select jsonb_agg(to_jsonb(r) - 'rn' order by r.rn)
         from ranked r
         -- Rows belonging to this page.
         where r.rn > (page_number - 1) * page_size and r.rn <= page_number * page_size),
        '[]'::jsonb
      )
    )
  );
end;
$$;

-- Remove the default "everyone may execute" permission…
revoke execute on function public.search_books(text, text, text, int, int) from public;
-- …then allow guests and signed-in users explicitly.
grant execute on function public.search_books(text, text, text, int, int) to anon, authenticated;
