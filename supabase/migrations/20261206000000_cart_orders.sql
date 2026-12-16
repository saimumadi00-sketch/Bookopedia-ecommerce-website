-- The dashboard originally supplied these tables before checkout_contact.
-- Keep existing tables and data intact. API access is granted in the forward migration.
create table if not exists public.cart_items (
  cart_item_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id int not null references public.books(book_id) on delete cascade,
  quantity int not null default 1 check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, book_id)
);

create table if not exists public.orders (
  order_id uuid primary key default gen_random_uuid(),
  purchase_code text not null unique,
  user_id uuid not null references auth.users(id),
  customer_name text not null,
  customer_email text,
  shipping_address text not null,
  payment_method text not null check (payment_method in ('cash', 'online')),
  payment_status text not null check (payment_status in ('pending', 'paid')),
  transaction_id text,
  total_amount numeric(10,2) not null check (total_amount >= 0),
  order_status text not null default 'confirmed'
    check (order_status in ('confirmed', 'processing', 'shipped', 'delivered')),
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  order_item_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(order_id) on delete cascade,
  book_id int references public.books(book_id) on delete set null,
  book_title text not null,
  unit_price numeric(10,2) not null check (unit_price >= 0),
  quantity int not null check (quantity > 0),
  subtotal numeric(10,2) not null check (subtotal = unit_price * quantity)
);

create index if not exists orders_user_created_idx on public.orders(user_id, created_at desc);
create index if not exists order_items_order_idx on public.order_items(order_id);

alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
