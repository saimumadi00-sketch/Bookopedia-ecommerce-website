-- The unique index also protects concurrent imports with differently formatted ISBNs.
create unique index books_normalized_isbn on public.books
  (upper(regexp_replace(isbn, '[-\s]', '', 'g')));

create function public.store_save_books(
  p_books jsonb, p_id int default null, p_stock int default null,
  p_archived boolean default null, p_reason text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare
  b record;
  previous public.books%rowtype;
  genre_id int;
  genre_slug text;
  detail text;
begin
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  if jsonb_typeof(p_books) is distinct from 'array' or jsonb_array_length(p_books) = 0
     or (p_id is not null and jsonb_array_length(p_books) <> 1) then
    raise exception 'Supply new books or edit one book';
  end if;

  if p_id is not null then
    select * into previous from public.books where book_id = p_id for update;
    if not found or previous.stock_qty is distinct from p_stock or previous.archived is distinct from p_archived then
      raise exception 'Stock or availability changed. Cancel and reopen this book.';
    end if;
  end if;

  for b in select * from jsonb_to_recordset(p_books) as r(
    title text, author text, isbn text, genre text, year int, price numeric,
    stock int, threshold int, description text, sample text, cover text
  ) loop
    b.title := btrim(b.title);
    b.author := btrim(b.author);
    b.isbn := btrim(b.isbn);
    b.genre := btrim(b.genre);
    if (b.title ~ '\S' and b.author ~ '\S' and b.genre ~ '\S'
        and b.isbn ~ '[[:alnum:]]' and b.isbn !~ '[/?#%\\]'
        and b.year between 1 and 9999 and b.stock >= 0 and b.threshold >= 0
        and b.price between 0.01 and 99999999.99 and b.price = round(b.price, 2)) is not true then
      raise exception 'Invalid book fields for ISBN %', b.isbn;
    end if;
    if coalesce(b.cover, '') <> '' and (length(b.cover) > 1500000 or
        b.cover !~ '^(data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*|https://\S+|/[^/]\S*)$') then
      raise exception 'Invalid cover image';
    end if;

    select category_id into genre_id from public.categories
      where lower(category_name) = lower(b.genre) or slug = lower(b.genre)
      order by (category_name = b.genre) desc, category_id limit 1;
    if genre_id is null then
      genre_slug := trim(both '-' from regexp_replace(lower(b.genre), '[^a-z0-9ঀ-৿]+', '-', 'g'));
      if genre_slug = '' then raise exception 'Invalid genre'; end if;
      insert into public.categories(category_name, slug) values (b.genre, genre_slug)
        returning category_id into genre_id;
    end if;

    if p_id is null then
      insert into public.books(category_id, title, author, isbn, price, stock_qty,
        low_stock_threshold, published_year, description, sample, cover)
      values (genre_id, b.title, b.author, b.isbn, b.price, b.stock, b.threshold,
        b.year, coalesce(b.description,''), coalesce(b.sample,''), coalesce(b.cover,''));
      perform public.store_log(format('Added %s (%s), opening stock %s', b.title, b.isbn, b.stock));
    else
      detail := format('Updated %s (%s)', b.title, b.isbn);
      if b.stock <> previous.stock_qty then
        if coalesce(p_reason,'') !~ '\S' then raise exception 'Enter a reason for the stock change'; end if;
        detail := detail || format(' · stock %s → %s · %s', previous.stock_qty, b.stock, btrim(p_reason));
      end if;
      if b.price <> previous.price then
        detail := detail || format(' · price ৳%s → ৳%s', previous.price, b.price);
      end if;
      update public.books set category_id = genre_id, title = b.title, author = b.author,
        isbn = b.isbn, price = b.price, stock_qty = b.stock, low_stock_threshold = b.threshold,
        published_year = b.year, description = coalesce(b.description,''), sample = coalesce(b.sample,''),
        cover = coalesce(b.cover,'') where book_id = p_id;
      perform public.store_log(detail);
    end if;
  end loop;
end;
$$;

create function public.store_archive_book(p_id int, p_archived boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  label text;
begin
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  update public.books set archived = p_archived where book_id = p_id and p_archived is not null
    returning format('%s (%s)', title, isbn) into label;
  if not found then raise exception 'Invalid book or availability'; end if;
  perform public.store_log((case when p_archived then 'Archived ' else 'Restored ' end) || label);
end;
$$;

create function public.store_suspend_customer(p_id uuid, p_suspended boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  update public.profiles set suspended = p_suspended
    where id = p_id and role = 'customer' and p_suspended is not null;
  if not found then raise exception 'Invalid customer or suspension status'; end if;
  perform public.store_log((case when p_suspended then 'Suspended ' else 'Reactivated ' end) || p_id);
end;
$$;

create function public.store_save_delivery(p_inside int, p_outside int, p_free int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  if (p_inside >= 0 and p_outside >= 0 and p_free >= 0) is not true then
    raise exception 'Invalid delivery settings';
  end if;
  insert into public.store_settings(id, inside, outside, free) values (1, p_inside, p_outside, p_free)
    on conflict (id) do update set inside = p_inside, outside = p_outside, free = p_free;
  perform public.store_log(format('Delivery inside ৳%s, outside ৳%s, free from ৳%s', p_inside, p_outside, p_free));
end;
$$;

create function public.store_save_coupon(p_config jsonb, p_edit boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c record;
begin
  if public.store_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
  select * into c from jsonb_to_record(p_config) as r(
    code text, type text, value int, min int, "limit" int, cap int,
    genre text, expires text, first boolean, active boolean
  );
  c.code := upper(btrim(c.code));
  if (p_edit is not null and c.code ~ '^\S+$' and c.min >= 0 and c."limit" >= 0 and c.cap >= 0
      and ((c.type = 'shipping' and c.value = 0) or (c.type = 'fixed' and c.value > 0)
        or (c.type = 'percent' and c.value between 1 and 100))
      and c.active is not null and c.first is not null
      and (c.genre = '' or exists (select 1 from public.categories where category_name = c.genre or slug = c.genre))
      and (c.expires = '' or c.expires ~ '^\d{4}-\d{2}-\d{2}$')) is not true then
    raise exception 'Invalid coupon settings';
  end if;
  perform nullif(c.expires, '')::date;
  if p_edit then
    update public.coupons set config = to_jsonb(c) where code = c.code;
    if not found then raise exception 'Coupon no longer exists'; end if;
  else
    insert into public.coupons(code, config) values (c.code, to_jsonb(c));
  end if;
  perform public.store_log(format('%s coupon %s · active %s · per customer %s',
    case when p_edit then 'Updated' else 'Created' end, c.code, c.active, c."limit"));
end;
$$;

revoke execute on function
  public.store_save_books(jsonb,int,int,boolean,text),
  public.store_archive_book(int,boolean),
  public.store_suspend_customer(uuid,boolean),
  public.store_save_delivery(int,int,int),
  public.store_save_coupon(jsonb,boolean)
from public, anon;

grant execute on function
  public.store_save_books(jsonb,int,int,boolean,text),
  public.store_archive_book(int,boolean),
  public.store_suspend_customer(uuid,boolean),
  public.store_save_delivery(int,int,int),
  public.store_save_coupon(jsonb,boolean)
to authenticated;
