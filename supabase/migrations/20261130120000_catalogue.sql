-- Phase 1 catalogue: genres and books, readable by everyone, writable by no one through the Data API.
-- Ported from server/src/db/migrations/001_initial_schema.sql (MySQL) to Postgres.

create table public.categories (
  category_id   int generated always as identity primary key,
  category_name varchar(80)  not null unique,
  description   text,
  slug          varchar(100) not null unique
);

create table public.books (
  book_id             int generated always as identity primary key,
  category_id         int           not null references public.categories (category_id) on delete restrict on update cascade,
  title               varchar(200)  not null,
  author              varchar(150)  not null,
  isbn                varchar(20)   not null unique,
  price               numeric(10,2) not null check (price >= 0),
  stock_qty           int           not null default 0 check (stock_qty >= 0),
  low_stock_threshold int           not null default 5 check (low_stock_threshold >= 0),
  image_url           varchar(255),
  published_year      smallint,
  description         text
);
create index books_category_id_idx on public.books (category_id);

alter table public.categories enable row level security;
alter table public.books enable row level security;

-- Read-only for the public. Writes come later through admin-only paths (Phase 3).
grant select on public.categories, public.books to anon, authenticated;
create policy "Anyone can read genres" on public.categories for select to anon, authenticated using (true);
create policy "Anyone can read books" on public.books for select to anon, authenticated using (true);

-- The shapes the storefront reads. security_invoker keeps the tables' RLS in force.
create view public.book_list with (security_invoker = true) as
select
  b.book_id             as id,
  b.title,
  b.author,
  b.isbn,
  b.price,
  b.stock_qty           as stock,
  b.low_stock_threshold as "lowStockThreshold",
  b.image_url           as "imageUrl",
  b.published_year      as year,
  b.description,
  c.slug                as genre,
  c.category_name       as "genreName"
from public.books b
join public.categories c on c.category_id = b.category_id;

create view public.genre_list with (security_invoker = true) as
select
  c.category_id   as id,
  c.slug,
  c.category_name as name,
  c.description,
  (select count(*) from public.books b where b.category_id = c.category_id)::int as "bookCount"
from public.categories c;

grant select on public.book_list, public.genre_list to anon, authenticated;

-- Search by title, author or ISBN (hyphens ignored), filter by genre, sort, page.
-- Returns { total, books: [...] } so the page count is known even past the last page.
create function public.search_books(
  q           text default null,
  genre       text default null,
  sort        text default 'title',
  page_size   int  default 24,
  page_number int  default 1
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  term    text := nullif(btrim(q), '');
  digits  text := regexp_replace(coalesce(q, ''), '[-\s]', '', 'g');
  pattern text;
begin
  if search_books.sort not in ('title', 'price-asc', 'price-desc', 'newest') then
    raise exception 'Unknown sort: %', search_books.sort using errcode = '22023';
  end if;
  if page_size not between 1 and 100 or page_number not between 1 and 10000 then
    raise exception 'Page size must be 1-100 and page number 1-10000' using errcode = '22023';
  end if;
  if length(term) > 100 then
    raise exception 'Search is limited to 100 characters' using errcode = '22023';
  end if;

  -- LIKE wildcards in the visitor's text are matched literally.
  pattern := '%' || replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return (
    with matched as (
      select v.*
      from public.book_list v
      where (search_books.genre is null or v.genre = search_books.genre)
        and (
          term is null
          or v.title ilike pattern
          or v.author ilike pattern
          or (digits ~ '^\d+[Xx]?$' and v.isbn like digits || '%')
        )
    ),
    ranked as (
      select m.*, row_number() over (
        order by
          case when search_books.sort = 'price-asc'  then m.price end asc,
          case when search_books.sort = 'price-desc' then m.price end desc,
          case when search_books.sort = 'newest'     then m.year  end desc nulls last,
          m.title asc
      ) as rn
      from matched m
    )
    select jsonb_build_object(
      'total', (select count(*) from ranked),
      'books', coalesce(
        (select jsonb_agg(to_jsonb(r) - 'rn' order by r.rn)
         from ranked r
         where r.rn > (page_number - 1) * page_size and r.rn <= page_number * page_size),
        '[]'::jsonb
      )
    )
  );
end;
$$;

revoke execute on function public.search_books(text, text, text, int, int) from public;
grant execute on function public.search_books(text, text, text, int, int) to anon, authenticated;
