-- FILE: migration 20261202000000_profiles_and_roles.sql — one profile row per user holding their role (customer/admin),
--   created automatically at sign-up, plus admin write policies for books.
-- Design patterns / concepts:
--   - Role-Based Access Control (RBAC): the `role` column decides what a user may do.
--   - Database trigger (Observer at the database level): inserting into auth.users automatically creates the profile.
--   - Row Level Security: users can only see and edit their own profile.
-- Connected to: client/src/lib/AuthService.js (reads profiles.role, updates full_name), later migrations (store_role(),
--   launch_hardening tightens the update policy, store.sql adds suspended/reader columns).

-- 1. Create profiles table for user roles (customer vs admin)
create table if not exists public.profiles (
  -- Same id as the Supabase Auth user; deleting the user deletes the profile.
  id uuid primary key references auth.users(id) on delete cascade,
  -- Display name.
  full_name text,
  -- Copy of the sign-in email.
  email text,
  -- Only these two roles are allowed; new users are customers.
  role text not null default 'customer' check (role in ('customer', 'admin')),
  -- When the profile was created.
  created_at timestamptz not null default now()
);

-- 2. Enable Row-Level Security (RLS)
alter table public.profiles enable row level security;

-- A user may read only their own profile row (auth.uid() = the signed-in user's id).
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

-- A user may update only their own row (a later migration stops them changing their own role).
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- 3. Trigger: auto-create profile row on Email or Google signup
create or replace function public.handle_new_user()
-- Trigger functions return the row.
returns trigger
-- Procedural SQL.
language plpgsql
-- Runs with the owner's rights (it must insert into profiles regardless of RLS); fixed search path for safety.
security definer set search_path = public
as $$
begin
  -- Create the profile for the new user.
  insert into public.profiles (id, full_name, email, role)
  values (
    -- The new user's id.
    new.id,
    -- Name from email sign-up (full_name) or Google (name), else empty.
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    -- Email.
    new.email,
    -- Everyone starts as a customer (admins are promoted manually).
    'customer'
  )
  -- If it already exists, do nothing.
  on conflict (id) do nothing;
  -- Let the auth.users insert continue.
  return new;
end;
$$;

-- Remove an old trigger with the same name (makes the migration re-runnable).
drop trigger if exists on_auth_user_created on auth.users;
-- Run handle_new_user() after every new auth user.
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 4. Allow admins to insert, update, and delete books (for Admin Dashboard)
-- Insert allowed only if the caller's profile has role 'admin'.
create policy "Admins can insert books"
  on public.books for insert
  with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Update allowed only for admins.
create policy "Admins can update books"
  on public.books for update
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Delete allowed only for admins.
create policy "Admins can delete books"
  on public.books for delete
  using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );