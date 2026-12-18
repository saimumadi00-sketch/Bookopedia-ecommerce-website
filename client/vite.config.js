// FILE: client/vite.config.js — build-tool settings for Vite (dev server on port 5173, production bundle in dist/).
// Design pattern: declarative configuration; manual chunks split big libraries (react, motion, supabase) into separate
//   cacheable files so the first page load is smaller.
// Vite's typed config helper.
import { defineConfig } from 'vite';
// React support (JSX, fast refresh).
import react from '@vitejs/plugin-react';

// The client talks to Supabase directly (see .env.example); no local API to proxy.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: {
    rolldownOptions: {
      output: {
        // Libraries change far less often than app code: separate chunks stay cached across deploys.
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/, priority: 30 },
            { name: 'vendor-supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 20 },
            { name: 'vendor-motion', test: /node_modules[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
});
