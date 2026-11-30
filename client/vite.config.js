import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The client talks to Supabase directly (see .env.example); no local API to proxy.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
