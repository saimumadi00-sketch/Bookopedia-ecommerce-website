# Database setup

For a fresh Supabase project apply all migrations in filename order and then supabase/seed.sql. Deploy send-invoice separately with the Resend secret. Set SITE_URL to the public site and configure an authorized sender before testing delivery.

The shared project has the December 16 and 17 changes applied together under bookopedia_integrated_store. Do not replay those files there. Reconcile migration history before using the CLI for future deployments.

The website uses store_snapshot plus role-checked store_* RPCs. The former process_checkout and admin_set_order_status functions are no longer available to clients. On a disposable migrated database run supabase/tests/store_checkout.sql, store_transitions.sql and store_flow.sql. Each test rolls back. The older checkout.sql tests the previous migration stage only.
