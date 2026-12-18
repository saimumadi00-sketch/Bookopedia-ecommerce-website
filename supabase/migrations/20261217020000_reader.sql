-- FILE: migration 20261217020000_reader.sql — the three customer write functions: store_reader (wishlist, alerts,
--   recently viewed, saved addresses), store_cart (set a cart quantity), store_review (publish a review).
-- Design patterns / concepts:
--   - Command functions behind a Facade: the browser calls these through run() in showcase/store.jsx; it cannot write
--     the tables directly (privileges were revoked in store.sql).
--   - Validation at the trust boundary: every input is checked here even though the browser checks too.
--   - Row locking (FOR SHARE) to avoid race conditions with restocks and checkouts.
-- Connected to: showcase/Browse.jsx (cart, wishlist, alerts, recent, reviews), showcase/Checkout.jsx (cart quantities,
--   saved addresses).

-- store_reader(field, value): replace one of the reader's lists with `value` (a JSON array).
create function public.store_reader(p_field text, p_value jsonb)
-- Security definer: runs with owner rights; checks the caller itself.
returns void language plpgsql security definer set search_path = '' as $$
declare
  -- The caller.
  reader uuid := auth.uid();
  -- Book ids parsed from p_value.
  ids int[];
  -- How many requested books were found.
  matched bigint;
begin
  -- Only active customers.
  if reader is null or public.store_role() is distinct from 'customer' then
    raise exception 'Customer account required.';
  end if;
  -- The value must be a JSON array.
  if jsonb_typeof(p_value) is distinct from 'array' then
    raise exception 'Expected a list.';
  end if;

  -- Saved addresses: validate each {address, phone, region} object.
  if p_field = 'addresses' then
    -- Reject if ANY address is invalid:
    if exists (
      select 1 from jsonb_array_elements(p_value) as a(value)
      -- address must be a non-blank string…
      where jsonb_typeof(value->'address') is distinct from 'string'
         or value->>'address' !~ '[^[:space:]]'
         -- …phone must be a Bangladesh mobile number…
         or jsonb_typeof(value->'phone') is distinct from 'string'
         or regexp_replace(value->>'phone', '[[:space:]-]', '', 'g') !~ '^([+]?88)?01[3-9][0-9]{8}$'
         -- …region inside/outside…
         or coalesce(value->>'region','') not in ('inside','outside')
         -- …and no extra keys.
         or value - array['address','phone','region'] <> '{}'::jsonb
    ) then
      raise exception 'Invalid address, mobile number or delivery region.';
    end if;
    -- Insert or replace the reader's address book.
    insert into public.reader_data(user_id, addresses) values (reader, p_value)
      on conflict (user_id) do update set addresses = excluded.addresses;
    -- Done.
    return;
  end if;

  -- Book lists: field must be wishlist/alerts/recent; recent max 12; every item a positive whole number.
  if p_field is null or p_field not in ('wishlist','alerts','recent')
     or (p_field = 'recent' and jsonb_array_length(p_value) > 12)
     or exists (select 1 from jsonb_array_elements(p_value)
                where jsonb_typeof(value) <> 'number' or value::text !~ '^[1-9][0-9]*$') then
    raise exception 'Invalid reading list.';
  end if;
  -- JSON array → integer array.
  ids := array(select value::int from jsonb_array_elements_text(p_value));
  -- Lock before writing alerts so a concurrent restock cannot miss the subscription.
  -- Check (and lock for reading) that every book is allowed in this list:
  perform 1 from public.books b
    where b.book_id = any(ids) and (
      -- Visible books (alerts only for sold-out books)…
      (not b.archived and (p_field <> 'alerts' or b.stock_qty = 0))
      -- Keep previously saved books while hidden from the catalogue.
      -- …or archived books that were already in this list.
      or (b.archived and exists (
        select 1 from public.reader_data d where d.user_id = reader
          and b.book_id = any(case p_field when 'wishlist' then d.wishlist
            when 'alerts' then d.alerts else d.recent end)
      ))
    -- Lock in a consistent order (avoids deadlocks).
    ) order by b.book_id for share;
  -- Number of valid books found.
  get diagnostics matched = row_count;
  -- Fewer than requested → a duplicate, missing or disallowed book.
  if matched <> cardinality(ids) then
    raise exception 'Duplicate or unavailable book. Refresh and try again.';
  end if;

  -- Make sure the reader has a reader_data row.
  insert into public.reader_data(user_id) values (reader) on conflict do nothing;
  -- Save the chosen list.
  case p_field
    -- Wishlist.
    when 'wishlist' then update public.reader_data set wishlist = ids where user_id = reader;
    -- Back-in-stock alerts.
    when 'alerts' then update public.reader_data set alerts = ids where user_id = reader;
    -- Recently viewed.
    when 'recent' then update public.reader_data set recent = ids where user_id = reader;
  end case;
end $$;

-- store_cart(book, qty): set the cart quantity for a book (0 removes it).
create function public.store_cart(p_book int, p_qty int)
-- Security definer with its own checks.
returns void language plpgsql security definer set search_path = '' as $$
declare
  -- The caller.
  reader uuid := auth.uid();
begin
  -- Only active customers.
  if reader is null or public.store_role() is distinct from 'customer' then
    raise exception 'Customer account required.';
  end if;
  -- Valid book id and non-negative quantity.
  if p_book is null or p_book <= 0 or p_qty is null or p_qty < 0 then
    raise exception 'Invalid book or quantity.';
  end if;
  -- 0 → remove the line.
  if p_qty = 0 then
    delete from public.cart_items where user_id = reader and book_id = p_book;
    -- Done.
    return;
  end if;
  -- The book must be for sale with enough stock (locked so stock can't drop meanwhile).
  perform 1 from public.books where book_id = p_book and not archived and stock_qty >= p_qty for share;
  -- Not available.
  if not found then
    raise exception 'Book unavailable or stock limit reached.';
  end if;
  -- Insert the line, or update the quantity if it already exists ("upsert").
  insert into public.cart_items(user_id, book_id, quantity) values (reader, p_book, p_qty)
    on conflict (user_id, book_id) do update set quantity = excluded.quantity, updated_at = now();
end $$;

-- store_review(book, rating, text): publish one review (verified purchase only).
create function public.store_review(p_book int, p_rating int, p_body text)
-- Security definer with its own checks.
returns void language plpgsql security definer set search_path = '' as $$
declare
  -- The caller.
  reader uuid := auth.uid();
begin
  -- Only active customers.
  if reader is null or public.store_role() is distinct from 'customer' then
    raise exception 'Customer account required.';
  end if;
  -- Rating 1–5 and non-blank text of at most 1000 characters.
  if p_rating is null or p_rating not between 1 and 5 or p_body is null
     or p_body !~ '[^[:space:]]' or length(p_body) > 1000 then
    raise exception 'Enter a rating from 1 to 5 and a review of up to 1000 characters.';
  end if;
  -- A rejected return leaves the delivered purchase with the reader.
  -- The reader must have a delivered (or return-rejected) order containing this visible book.
  perform 1 from public.orders o
    join public.order_items i using (order_id)
    join public.books b using (book_id)
    where o.user_id = reader and o.order_status in ('delivered','rejected')
      and b.book_id = p_book and not b.archived
    limit 1 for share of o, b;
  -- No such purchase.
  if not found then
    raise exception 'A delivered purchase is required to review this book.';
  end if;
  -- Save the review; the (user_id, book_id) primary key allows only one per book.
  insert into public.reviews(user_id, book_id, rating, body)
    values (reader, p_book, p_rating, trim(p_body)) on conflict do nothing;
  -- Nothing inserted → already reviewed.
  if not found then
    raise exception 'You already reviewed this book.';
  end if;
end $$;

-- Signed-in users only (each function checks the customer role itself).
revoke execute on function public.store_reader(text,jsonb), public.store_cart(int,int),
  public.store_review(int,int,text) from public, anon;
grant execute on function public.store_reader(text,jsonb), public.store_cart(int,int),
  public.store_review(int,int,text) to authenticated;
