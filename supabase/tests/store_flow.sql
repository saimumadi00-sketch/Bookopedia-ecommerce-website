-- FILE: supabase/tests/store_flow.sql — an end-to-end database scenario: a staff user and a reader are created, then the
--   store_* functions are exercised in order (cart, checkout, admin transitions, notifications). Rolled back at the end.
-- Design pattern: scenario test with fixed UUIDs and the reserved .invalid email domain (never real addresses).
-- Start a transaction (nothing is kept).
begin;
-- Make ASSERT statements active.
set local plpgsql.check_asserts = on;
-- Two test accounts.
insert into auth.users (id,email) values ('00000000-0000-4000-8000-000000000411','staff@example.invalid'),('00000000-0000-4000-8000-000000000412','reader@example.invalid');
update public.profiles set role='admin' where id='00000000-0000-4000-8000-000000000411';
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000411';
do $test$
declare b int; s jsonb; o uuid;
begin
perform public.store_save_books('[{"title":"Test","author":"Author","isbn":"111ASDF","genre":"Novel","year":2026,"price":500,"stock":2,"threshold":1}]');
select book_id into strict b from public.books where isbn='111ASDF';
perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000412',true);
perform public.store_reader('wishlist',jsonb_build_array(b));
perform public.store_cart(b,1);
s:=public.store_snapshot();
assert jsonb_array_length(s->'users')=1 and s->'audit'='[]'::jsonb;
assert (s#>>'{users,0,cart,0,bookId}')::int=b;
o:=(public.store_checkout('{"address":"Test","phone":"01700000000","region":"inside","payment":"cash","code":"BOOKFAIR20","total":460}')->>'order_id')::uuid;
perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000411',true);
perform public.store_transition(o,'processing');
perform public.store_transition(o,'shipped');
perform public.store_transition(o,'delivered');
perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000412',true);
perform public.store_review(b,5,'Good book');
assert jsonb_array_length(public.store_snapshot()->'notifications')>=4;
perform public.store_read();
end $test$;
set local role anon;
set local request.jwt.claim.sub='';
do $$ begin
assert public.store_snapshot()->'users'='[]'::jsonb and public.store_snapshot()->'orders'='[]'::jsonb;
end $$;
rollback;
