-- The unique index also protects concurrent imports with differently formatted ISBNs.
-- FILE: migration 20261217030000_admin.sql — the admin write functions: save/import books, archive books,
--   suspend customers, delivery settings, coupons.
-- Design patterns / concepts:
--   - Command functions behind a Facade (called through run() in showcase/store.jsx); each begins with an admin check.
--   - Optimistic concurrency: store_save_books refuses an edit if the stock or archived flag changed since the form opened.
--   - Atomic bulk import: the whole CSV is one function call = one transaction (all books saved, or none).
--   - Audit trail: every change is written to store_audit via store_log().
-- Connected to: showcase/Admin.jsx (Inventory, Customers, Coupons, Delivery panels), showcase/adminInventory.js (CSV parsing).

-- One ISBN per book, ignoring dashes, spaces and letter case.
create unique index books_normalized_isbn on public.books
  -- Index on the normalised ISBN.
  (upper(regexp_replace(isbn, '[-\s]', '', 'g')));

-- store_save_books: add new books (p_id null; one or many) or edit one book (p_id set).
create function public.store_save_books(
  -- JSON array of book objects; the book to edit; its stock and archived flag as seen by the admin.
  p_books jsonb, p_id int default null, p_stock int default null,
  -- Reason text (required when the stock changes).
  p_archived boolean default null, p_reason text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare
  -- Current book from the JSON.
  b record;
  -- The edited book before the change.
  previous public.books%rowtype;
  -- Genre id to use.
  genre_id int;
  -- Slug for a new genre.
  genre_slug text;
  -- Audit text.
  detail text;
begin
  -- Admins only.
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  -- Must be a non-empty array; editing allows exactly one book.
  if jsonb_typeof(p_books) is distinct from 'array' or jsonb_array_length(p_books) = 0
     or (p_id is not null and jsonb_array_length(p_books) <> 1) then
    raise exception 'Supply new books or edit one book';
  end if;

  -- Editing: lock the book and make sure nobody changed its stock or availability meanwhile.
  if p_id is not null then
    -- Lock the row.
    select * into previous from public.books where book_id = p_id for update;
    -- Optimistic concurrency check.
    if not found or previous.stock_qty is distinct from p_stock or previous.archived is distinct from p_archived then
      raise exception 'Stock or availability changed. Cancel and reopen this book.';
    end if;
  end if;

  -- Each book in the JSON array, read as typed columns.
  for b in select * from jsonb_to_recordset(p_books) as r(
    -- Expected fields and types.
    title text, author text, isbn text, genre text, year int, price numeric,
    stock int, threshold int, description text, sample text, cover text
  ) loop
    -- Trim spaces.
    b.title := btrim(b.title);
    b.author := btrim(b.author);
    b.isbn := btrim(b.isbn);
    b.genre := btrim(b.genre);
    -- Validate: non-blank text, a sensible ISBN without URL characters, year 1–9999, non-negative stock and threshold,
    -- price ৳0.01–99,999,999.99 with at most 2 decimals.
    if (b.title ~ '\S' and b.author ~ '\S' and b.genre ~ '\S'
        and b.isbn ~ '[[:alnum:]]' and b.isbn !~ '[/?#%\\]'
        and b.year between 1 and 9999 and b.stock >= 0 and b.threshold >= 0
        and b.price between 0.01 and 99999999.99 and b.price = round(b.price, 2)) is not true then
      raise exception 'Invalid book fields for ISBN %', b.isbn;
    end if;
    -- Cover must be a small base64 image data URL, an https URL, or a site path (max ~1.5 MB).
    if coalesce(b.cover, '') <> '' and (length(b.cover) > 1500000 or
        b.cover !~ '^(data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*|https://\S+|/[^/]\S*)$') then
      raise exception 'Invalid cover image';
    end if;

    -- Find the genre by name or slug (case-insensitive, exact name preferred).
    select category_id into genre_id from public.categories
      where lower(category_name) = lower(b.genre) or slug = lower(b.genre)
      order by (category_name = b.genre) desc, category_id limit 1;
    -- New genre → create it.
    if genre_id is null then
      -- Slug: lower-case, runs of non-alphanumerics (Bangla letters allowed) → '-', trimmed.
      genre_slug := trim(both '-' from regexp_replace(lower(b.genre), '[^a-z0-9ঀ-৿]+', '-', 'g'));
      -- Nothing usable left.
      if genre_slug = '' then raise exception 'Invalid genre'; end if;
      -- Insert the genre and remember its id.
      insert into public.categories(category_name, slug) values (b.genre, genre_slug)
        returning category_id into genre_id;
    end if;

    -- New book.
    if p_id is null then
      -- Insert (the unique ISBN index rejects duplicates, cancelling the whole import).
      insert into public.books(category_id, title, author, isbn, price, stock_qty,
        low_stock_threshold, published_year, description, sample, cover)
      values (genre_id, b.title, b.author, b.isbn, b.price, b.stock, b.threshold,
        b.year, coalesce(b.description,''), coalesce(b.sample,''), coalesce(b.cover,''));
      -- Audit.
      perform public.store_log(format('Added %s (%s), opening stock %s', b.title, b.isbn, b.stock));
    -- Editing an existing book.
    else
      -- Audit text.
      detail := format('Updated %s (%s)', b.title, b.isbn);
      -- Stock changed → a reason is required and recorded.
      if b.stock <> previous.stock_qty then
        if coalesce(p_reason,'') !~ '\S' then raise exception 'Enter a reason for the stock change'; end if;
        detail := detail || format(' · stock %s → %s · %s', previous.stock_qty, b.stock, btrim(p_reason));
      end if;
      -- Price change recorded.
      if b.price <> previous.price then
        detail := detail || format(' · price ৳%s → ৳%s', previous.price, b.price);
      end if;
      -- Save every field (the store_restock trigger notifies waiting readers if it came back in stock).
      update public.books set category_id = genre_id, title = b.title, author = b.author,
        isbn = b.isbn, price = b.price, stock_qty = b.stock, low_stock_threshold = b.threshold,
        published_year = b.year, description = coalesce(b.description,''), sample = coalesce(b.sample,''),
        cover = coalesce(b.cover,'') where book_id = p_id;
      -- Audit.
      perform public.store_log(detail);
    end if;
  end loop;
end;
$$;

-- store_archive_book(id, archived): hide a book from customers (or show it again) without deleting it.
create function public.store_archive_book(p_id int, p_archived boolean)
-- Security definer with an admin check.
returns void language plpgsql security definer set search_path = '' as $$
declare
  -- "Title (ISBN)" for the audit.
  label text;
begin
  -- Admins only.
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  -- Flip the flag (the restock trigger runs on un-archive).
  update public.books set archived = p_archived where book_id = p_id and p_archived is not null
    returning format('%s (%s)', title, isbn) into label;
  -- Unknown book or a null flag.
  if not found then raise exception 'Invalid book or availability'; end if;
  -- Audit.
  perform public.store_log((case when p_archived then 'Archived ' else 'Restored ' end) || label);
end;
$$;

-- store_suspend_customer(id, suspended): block or unblock a customer account.
create function public.store_suspend_customer(p_id uuid, p_suspended boolean)
-- Security definer with an admin check.
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Admins only.
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  -- Only customers can be suspended (not admins). A suspended user's store_role() becomes null everywhere.
  update public.profiles set suspended = p_suspended
    where id = p_id and role = 'customer' and p_suspended is not null;
  -- Unknown customer or a null flag.
  if not found then raise exception 'Invalid customer or suspension status'; end if;
  -- Audit.
  perform public.store_log((case when p_suspended then 'Suspended ' else 'Reactivated ' end) || p_id);
end;
$$;

-- store_save_delivery(inside, outside, free): update the delivery fees and the free-delivery threshold.
create function public.store_save_delivery(p_inside int, p_outside int, p_free int)
-- Security definer with an admin check.
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Admins only.
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  -- All values present and non-negative.
  if (p_inside >= 0 and p_outside >= 0 and p_free >= 0) is not true then
    raise exception 'Invalid delivery settings';
  end if;
  -- Upsert the single settings row.
  insert into public.store_settings(id, inside, outside, free) values (1, p_inside, p_outside, p_free)
    on conflict (id) do update set inside = p_inside, outside = p_outside, free = p_free;
  -- Audit.
  perform public.store_log(format('Delivery inside ৳%s, outside ৳%s, free from ৳%s', p_inside, p_outside, p_free));
end;
$$;

-- store_save_coupon(config, edit): create a coupon (edit = false) or update an existing one (edit = true).
create function public.store_save_coupon(p_config jsonb, p_edit boolean)
-- Security definer with an admin check.
returns void language plpgsql security definer set search_path = '' as $$
declare
  -- The parsed coupon.
  c record;
begin
  -- Admins only.
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  -- JSON → typed record ("limit" is quoted because LIMIT is an SQL keyword).
  select * into c from jsonb_to_record(p_config) as r(
    -- Fields and types.
    code text, type text, value int, min int, "limit" int, cap int,
    genre text, expires text, first boolean, active boolean
  );
  -- Codes are stored upper-case.
  c.code := upper(btrim(c.code));
  -- Validate: no spaces in the code; non-negative min/limit/cap; a value that suits the type; flags present;
  -- genre empty or existing; expiry empty or YYYY-MM-DD.
  if (p_edit is not null and c.code ~ '^\S+$' and c.min >= 0 and c."limit" >= 0 and c.cap >= 0
      and ((c.type = 'shipping' and c.value = 0) or (c.type = 'fixed' and c.value > 0)
        or (c.type = 'percent' and c.value between 1 and 100))
      and c.active is not null and c.first is not null
      and (c.genre = '' or exists (select 1 from public.categories where category_name = c.genre or slug = c.genre))
      and (c.expires = '' or c.expires ~ '^\d{4}-\d{2}-\d{2}$')) is not true then
    raise exception 'Invalid coupon settings';
  end if;
  -- Throws if the date is impossible (e.g. 2026-02-31).
  perform nullif(c.expires, '')::date;
  -- Edit existing.
  if p_edit then
    -- Replace the config.
    update public.coupons set config = to_jsonb(c) where code = c.code;
    -- Deleted meanwhile.
    if not found then raise exception 'Coupon no longer exists'; end if;
  -- Create new (a duplicate code fails on the primary key).
  else
    insert into public.coupons(code, config) values (c.code, to_jsonb(c));
  end if;
  -- Audit.
  perform public.store_log(format('%s coupon %s · active %s · per customer %s',
    case when p_edit then 'Updated' else 'Created' end, c.code, c.active, c."limit"));
end;
$$;

-- Nobody but signed-in users may call these…
revoke execute on function
  public.store_save_books(jsonb,int,int,boolean,text),
  public.store_archive_book(int,boolean),
  public.store_suspend_customer(uuid,boolean),
  public.store_save_delivery(int,int,int),
  public.store_save_coupon(jsonb,boolean)
from public, anon;

-- …and each function itself checks for the admin role.
grant execute on function
  public.store_save_books(jsonb,int,int,boolean,text),
  public.store_archive_book(int,boolean),
  public.store_suspend_customer(uuid,boolean),
  public.store_save_delivery(int,int,int),
  public.store_save_coupon(jsonb,boolean)
to authenticated;
