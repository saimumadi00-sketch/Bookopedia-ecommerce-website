-- Starter catalogue: 6 genres, 13 books (same data as server/src/db/seed.js). Safe to re-run.
-- FILE: supabase/seed.sql — sample data loaded by `supabase db reset` (local development).
-- Design pattern: idempotent seed (ON CONFLICT clauses make running it twice harmless).
-- Connected to: 20261130120000_catalogue.sql (the tables), data/catalogue.js (colours for these genre slugs).

-- The six genres: name, blurb, slug. Re-running only refreshes the description.
insert into public.categories (category_name, description, slug) values
  ('Novel', 'Literary and popular fiction', 'novel'),
  ('Science Fiction', 'Futures, space and speculative worlds', 'science-fiction'),
  ('Documentary', 'True stories and reportage', 'documentary'),
  ('History', 'World, regional and Bangladeshi history', 'history'),
  ('Academic', 'Textbooks and reference for students', 'academic'),
  ('Biography', 'Lives of remarkable people', 'biography')
-- Genre already exists (same slug) → update its description.
on conflict (slug) do update set description = excluded.description;

-- Thirteen books. Each row lists its genre slug, which is turned into category_id by the join below.
insert into public.books (category_id, title, author, isbn, price, stock_qty, published_year, description)
-- Pick the values from the inline table plus the matching genre id.
select c.category_id, b.title, b.author, b.isbn, b.price, b.stock, b.year, b.description
-- Inline table: (title, author, isbn, price, stock, genre slug, year, description).
from (values
  ('Pather Panchali', 'Bibhutibhushan Bandyopadhyay', '9780253201157', 450, 14, 'novel', 1929, 'The childhood of Apu in rural Bengal.'),
  ('Pride and Prejudice', 'Jane Austen', '9780141439518', 380, 20, 'novel', 1813, 'Elizabeth Bennet and Mr Darcy.'),
  ('To Kill a Mockingbird', 'Harper Lee', '9780061120084', 520, 3, 'novel', 1960, 'Justice and childhood in the American South.'),
  ('Dune', 'Frank Herbert', '9780441172719', 690, 12, 'science-fiction', 1965, 'Politics, ecology and prophecy on Arrakis.'),
  ('Foundation', 'Isaac Asimov', '9780553293357', 540, 8, 'science-fiction', 1951, 'Psychohistory and the fall of an empire.'),
  ('The Left Hand of Darkness', 'Ursula K. Le Guin', '9780441478125', 560, 2, 'science-fiction', 1969, 'An envoy on the ice world of Gethen.'),
  ('In Cold Blood', 'Truman Capote', '9780679745587', 610, 6, 'documentary', 1966, 'A landmark of non-fiction reporting.'),
  ('Sapiens', 'Yuval Noah Harari', '9780062316097', 850, 18, 'history', 2011, 'A brief history of humankind.'),
  ('A History of Bangladesh', 'Willem van Schendel', '9781107670983', 990, 4, 'history', 2009, 'From the Bengal delta to the modern state.'),
  ('Introduction to Algorithms', 'Thomas H. Cormen', '9780262046305', 2950, 7, 'academic', 2022, 'The standard reference on algorithms (4th ed.).'),
  ('Software Engineering', 'Ian Sommerville', '9780133943030', 2400, 5, 'academic', 2015, 'Processes, modelling and testing (10th ed.).'),
  ('The Unfinished Memoirs', 'Sheikh Mujibur Rahman', '9780670086962', 750, 10, 'biography', 2012, 'Autobiography written in prison, 1967–69.'),
  ('Steve Jobs', 'Walter Isaacson', '9781451648539', 980, 9, 'biography', 2011, 'The authorised biography.')
-- Column names for the inline table.
) as b(title, author, isbn, price, stock, slug, year, description)
-- Look up each book's genre id by slug.
join public.categories c on c.slug = b.slug
-- Book already exists (same ISBN) → skip it.
on conflict (isbn) do nothing;
