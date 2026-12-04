import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, the Vite server proxies API calls so cookies stay same-origin.
export default defineConfig({
  plugins: [react()],
  envDir: '..', // read VITE_* values from the single root .env
  server: {
    port: 5173,
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY || 'http://localhost:5000', changeOrigin: false },
      '/sitemap.xml': { target: process.env.VITE_API_PROXY || 'http://localhost:5000' },
    },
  },
  build: { sourcemap: false, chunkSizeWarningLimit: 600 },
});
