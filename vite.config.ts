import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

function isSafePublicSupabaseKey(value: string): boolean {
  if (!value) return false;
  // Never allow secret/service keys to be bundled into frontend assets.
  if (value.startsWith('sb_secret_')) return false;
  return true;
}

export default defineConfig(({mode}) => {
  const fileEnv = loadEnv(mode, process.cwd(), '');
  const getEnv = (key: string): string => (process.env[key] ?? fileEnv[key] ?? '').trim();

  // Explicit allowlist of strictly public browser-safe Supabase settings only.
  // Never expose SUPABASE_SERVICE_ROLE_KEY, SUPABASE_SECRET_KEY, SUPABASE_JWT_SECRET, or POSTGRES_*.
  const publicSupabaseUrl =
    getEnv('VITE_SUPABASE_URL') ||
    getEnv('NEXT_PUBLIC_SUPABASE_URL') ||
    getEnv('SUPABASE_URL');

  const rawPublicKey =
    getEnv('VITE_SUPABASE_PUBLISHABLE_KEY') ||
    getEnv('VITE_SUPABASE_ANON_KEY') ||
    getEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
    getEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
    getEnv('SUPABASE_PUBLISHABLE_KEY') ||
    getEnv('SUPABASE_ANON_KEY');

  const publicSupabaseKey = isSafePublicSupabaseKey(rawPublicKey) ? rawPublicKey : '';

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(publicSupabaseUrl),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(publicSupabaseKey),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          muffinsCafeGrill: path.resolve(__dirname, 'muffins-cafe-grill.html'),
          muffinsSweetsBakers: path.resolve(__dirname, 'muffins-sweets-bakers.html'),
          papasKitchen: path.resolve(__dirname, 'papas-kitchen.html'),
          admin: path.resolve(__dirname, 'admin.html'),
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
