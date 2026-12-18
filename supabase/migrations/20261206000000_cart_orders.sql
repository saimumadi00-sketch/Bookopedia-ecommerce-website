-- The dashboard originally supplied these tables before checkout_contact.
-- Keep existing tables and data intact. API access is granted in the forward migration.
-- FILE: migration 20261206000000_cart_orders.sql — the cart, orders and order-items tables.
-- Design patterns / concepts:
--   - Order header + order lines (master–detail): orders (one per checkout) → order_items (one per book).
--   - Snapshot of price and title in order_items, so later catalogue changes never alter past orders.
--   - CHECK constraints guard data integrity (quantity > 0, subtotal = unit_price × quantity).
-- Connected to: later migrations add columns (store.sql) and the store_checkout / store_cart / store_transition functions.

-- Cart lines.
create table if not exists public.cart_items (
  -- Random UUID id.
  cart_item_id uuid primary key default gen_random_uuid(),
  -- Owner; deleted with the user.
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Book; deleted with the book.
  book_id int not null references public.books(book_id) on delete cascade,
  -- At least one copy.
  quantity int not null default 1 check (quantity > 0),
  -- When added.
  created_at timestamptz not null default now(),
  -- When last changed.
  updated_at timestamptz not null default now(),
  -- One line per book per user.
  unique (user_id, book_id)
);

-- Orders (one row per checkout).
create table if not exists public.orders (
  -- Random UUID id.
  order_id uuid primary key default gen_random_uuid(),
  -- Human receipt code, e.g. BKP-20261218-1A2B3C4D (unique).
  purchase_code text not null unique,
  -- Buyer.
  user_id uuid not null references auth.users(id),
  -- Buyer's name at the time of the order.
  customer_name text not null,
  -- Buyer's email (the invoice goes here).
  customer_email text,
  -- Delivery address.
  shipping_address text not null,
  -- How they pay.
  payment_method text not null check (payment_method in ('cash', 'online')),
  -- Paid yet? (store.sql later adds 'refunded').
  payment_status text not null check (payment_status in ('pending', 'paid')),
  -- Gateway reference (simulated "SIM-…").
  transaction_id text,
  -- Amount charged.
  total_amount numeric(10,2) not null check (total_amount >= 0),
  -- Lifecycle status (store.sql later adds cancel/return states).
  order_status text not null default 'confirmed'
    check (order_status in ('confirmed', 'processing', 'shipped', 'delivered')),
  -- When placed.
  created_at timestamptz not null default now()
);

-- Order lines (one per book in an order).
create table if not exists public.order_items (
  -- Random UUID id.
  order_item_id uuid primary key default gen_random_uuid(),
  -- Parent order; lines are deleted with the order.
  order_id uuid not null references public.orders(order_id) on delete cascade,
  -- Book (kept as null if the book is later deleted).
  book_id int references public.books(book_id) on delete set null,
  -- Title copied at checkout.
  book_title text not null,
  -- Price copied at checkout.
  unit_price numeric(10,2) not null check (unit_price >= 0),
  -- Copies.
  quantity int not null check (quantity > 0),
  -- Must equal price × quantity.
  subtotal numeric(10,2) not null check (subtotal = unit_price * quantity)
);

-- Fast "my orders, newest first".
create index if not exists orders_user_created_idx on public.orders(user_id, created_at desc);
-- Fast "lines of this order".
create index if not exists order_items_order_idx on public.order_items(order_id);

-- RLS on all three tables (policies come in later migrations).
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
