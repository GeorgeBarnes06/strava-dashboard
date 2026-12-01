import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiPort = process.env.PORT || 5000;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Same-origin API in dev: the session cookie just works, no CORS needed.
    proxy: { '/api': `http://localhost:${apiPort}` },
  },
  test: {
    include: ['src/**/*.test.{js,jsx}', 'backend/**/*.test.js'],
  },
});
