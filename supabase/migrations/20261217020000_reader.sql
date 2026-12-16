create function public.store_reader(p_field text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  reader uuid := auth.uid();
  ids int[];
  matched bigint;
begin
  if reader is null or public.store_role() is distinct from 'customer' then
    raise exception 'Customer account required.';
  end if;
  if jsonb_typeof(p_value) is distinct from 'array' then
    raise exception 'Expected a list.';
  end if;

  if p_field = 'addresses' then
    if exists (
      select 1 from jsonb_array_elements(p_value) as a(value)
      where jsonb_typeof(value->'address') is distinct from 'string'
         or value->>'address' !~ '[^[:space:]]'
         or jsonb_typeof(value->'phone') is distinct from 'string'
         or regexp_replace(value->>'phone', '[[:space:]-]', '', 'g') !~ '^([+]?88)?01[3-9][0-9]{8}$'
         or coalesce(value->>'region','') not in ('inside','outside')
         or value - array['address','phone','region'] <> '{}'::jsonb
    ) then
      raise exception 'Invalid address, mobile number or delivery region.';
    end if;
    insert into public.reader_data(user_id, addresses) values (reader, p_value)
      on conflict (user_id) do update set addresses = excluded.addresses;
    return;
  end if;

  if p_field is null or p_field not in ('wishlist','alerts','recent')
     or (p_field = 'recent' and jsonb_array_length(p_value) > 12)
     or exists (select 1 from jsonb_array_elements(p_value)
                where jsonb_typeof(value) <> 'number' or value::text !~ '^[1-9][0-9]*$') then
    raise exception 'Invalid reading list.';
  end if;
  ids := array(select value::int from jsonb_array_elements_text(p_value));
  -- Lock before writing alerts so a concurrent restock cannot miss the subscription.
  perform 1 from public.books b
    where b.book_id = any(ids) and (
      (not b.archived and (p_field <> 'alerts' or b.stock_qty = 0))
      -- Keep previously saved books while hidden from the catalogue.
      or (b.archived and exists (
        select 1 from public.reader_data d where d.user_id = reader
          and b.book_id = any(case p_field when 'wishlist' then d.wishlist
            when 'alerts' then d.alerts else d.recent end)
      ))
    ) order by b.book_id for share;
  get diagnostics matched = row_count;
  if matched <> cardinality(ids) then
    raise exception 'Duplicate or unavailable book. Refresh and try again.';
  end if;

  insert into public.reader_data(user_id) values (reader) on conflict do nothing;
  case p_field
    when 'wishlist' then update public.reader_data set wishlist = ids where user_id = reader;
    when 'alerts' then update public.reader_data set alerts = ids where user_id = reader;
    when 'recent' then update public.reader_data set recent = ids where user_id = reader;
  end case;
end $$;

create function public.store_cart(p_book int, p_qty int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  reader uuid := auth.uid();
begin
  if reader is null or public.store_role() is distinct from 'customer' then
    raise exception 'Customer account required.';
  end if;
  if p_book is null or p_book <= 0 or p_qty is null or p_qty < 0 then
    raise exception 'Invalid book or quantity.';
  end if;
  if p_qty = 0 then
    delete from public.cart_items where user_id = reader and book_id = p_book;
    return;
  end if;
  perform 1 from public.books where book_id = p_book and not archived and stock_qty >= p_qty for share;
  if not found then
    raise exception 'Book unavailable or stock limit reached.';
  end if;
  insert into public.cart_items(user_id, book_id, quantity) values (reader, p_book, p_qty)
    on conflict (user_id, book_id) do update set quantity = excluded.quantity, updated_at = now();
end $$;

create function public.store_review(p_book int, p_rating int, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  reader uuid := auth.uid();
begin
  if reader is null or public.store_role() is distinct from 'customer' then
    raise exception 'Customer account required.';
  end if;
  if p_rating is null or p_rating not between 1 and 5 or p_body is null
     or p_body !~ '[^[:space:]]' or length(p_body) > 1000 then
    raise exception 'Enter a rating from 1 to 5 and a review of up to 1000 characters.';
  end if;
  -- A rejected return leaves the delivered purchase with the reader.
  perform 1 from public.orders o
    join public.order_items i using (order_id)
    join public.books b using (book_id)
    where o.user_id = reader and o.order_status in ('delivered','rejected')
      and b.book_id = p_book and not b.archived
    limit 1 for share of o, b;
  if not found then
    raise exception 'A delivered purchase is required to review this book.';
  end if;
  insert into public.reviews(user_id, book_id, rating, body)
    values (reader, p_book, p_rating, trim(p_body)) on conflict do nothing;
  if not found then
    raise exception 'You already reviewed this book.';
  end if;
end $$;

revoke execute on function public.store_reader(text,jsonb), public.store_cart(int,int),
  public.store_review(int,int,text) from public, anon;
grant execute on function public.store_reader(text,jsonb), public.store_cart(int,int),
  public.store_review(int,int,text) to authenticated;
