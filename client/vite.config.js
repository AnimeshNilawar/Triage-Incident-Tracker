import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    // The markdown packages import their own CSS; let Vite process them
    // instead of loading them as plain Node modules.
    server: {
      deps: {
        inline: [/@uiw\//],
      },
    },
  },
});
