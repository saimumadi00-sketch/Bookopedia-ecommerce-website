-- Catalogue writes go only through store_save_books / store_archive_book.
-- The views are read-only, and the old direct-write policies on books are removed
-- so a future grant cannot silently re-open them.
revoke insert, update, delete, truncate on public.book_list, public.genre_list from public, anon, authenticated;
drop policy if exists "Admins can insert books" on public.books;
drop policy if exists "Admins can update books" on public.books;
drop policy if exists "Admins can delete books" on public.books;
