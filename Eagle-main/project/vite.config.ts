
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { viteSingleFile } from 'vite-plugin-singlefile';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'default-route-replace',
      transformIndexHtml(html) {
        const route = process.env.VITE_DEFAULT_ROUTE || '';
        return html.replace('%VITE_DEFAULT_ROUTE%', route);
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  preview: {
    allowedHosts: [
      'eagle-k5z9.onrender.com',
      'eaglelfcu.online',
      'www.eaglelfcu.online',
    ],
  },
});
