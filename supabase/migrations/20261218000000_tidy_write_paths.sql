-- Catalogue writes go only through store_save_books / store_archive_book.
-- The views are read-only, and the old direct-write policies on books are removed
-- so a future grant cannot silently re-open them.
-- FILE: migration 20261218000000_tidy_write_paths.sql — security clean-up (defence in depth / least privilege).
-- Connected to: 20261202000000_profiles_and_roles.sql (created the policies dropped here), 20261217030000_admin.sql
--   (store_save_books / store_archive_book, the only remaining write path for books).

-- Nobody may write through the read-only views.
revoke insert, update, delete, truncate on public.book_list, public.genre_list from public, anon, authenticated;
-- Remove the old admin insert policy on books.
drop policy if exists "Admins can insert books" on public.books;
-- Remove the old admin update policy on books.
drop policy if exists "Admins can update books" on public.books;
-- Remove the old admin delete policy on books.
drop policy if exists "Admins can delete books" on public.books;
