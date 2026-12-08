import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { readSupabasePublicConfig } from './backend/src/shared/supabasePublicConfig';
// VitePWA intentionally disabled — re-enable once auth/cache issues are resolved
// import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'STRIVA_DEV_API_ORIGIN', 'PORT']);
  const publicConfig = readSupabasePublicConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  const localApiOrigin = env.STRIVA_DEV_API_ORIGIN || `http://127.0.0.1:${env.PORT || '8080'}`;
  return {
    envPrefix: [],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(publicConfig?.supabaseUrl ?? ''),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(publicConfig?.supabasePublishableKey ?? ''),
    },
    plugins: [
      react(),
      tailwindcss(),
      // VitePWA disabled — no service worker generated
    ],
    base: '/',
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      proxy: {
        '/api': localApiOrigin,
        '/health': localApiOrigin,
      },
      hmr: process.env.DISABLE_HMR !== 'true',
    },
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 1500,
    },
    esbuild: {
      target: 'es2022',
    },
    optimizeDeps: {
      esbuildOptions: {
        target: 'es2022',
      },
    },
  };
});
