// FILE: lib/supabase.js — creates the one Supabase client the whole browser app uses.
// Design pattern: Singleton (module-level) — ES modules run once, so every importer shares this same `supabase` object
//   (one auth session, one realtime connection).
// Connected to: lib/auth.jsx, lib/AuthService.js, lib/CartService.js, showcase/store.jsx (they all import `supabase` from here).
// Backend: the Supabase project (PostgreSQL database, Auth, Realtime, Edge Functions).

// The official Supabase JavaScript SDK factory.
import { createClient } from '@supabase/supabase-js';

// Project URL, read at build time by Vite from client/.env (VITE_ prefix = safe to expose to the browser).
const url = import.meta.env.VITE_SUPABASE_URL;
// Publishable (anon) key: public by design; Row Level Security and database functions decide what it can actually do.
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
// Fail fast with a clear message if the .env file is missing, rather than failing later with confusing network errors.
if (!url || !key) {
  // Thrown at import time, so the developer sees it immediately in the console.
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy client/.env.example to client/.env.');
}

// The shared client: .auth (sign-in/session), .rpc (call database functions), .from (tables), .channel (realtime), .functions (edge functions).
export const supabase = createClient(url, key);
