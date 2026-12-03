import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Read PORT from .env too, so the proxy always matches the API's port.
  const env = loadEnv(mode, process.cwd(), '');
  const apiPort = env.PORT || 5050; // not 5000: macOS AirPlay Receiver listens there

  return {
    plugins: [react()],
    server: {
      port: 5173,
      // Same-origin API in dev: the session cookie just works, no CORS needed.
      proxy: { '/api': `http://localhost:${apiPort}` },
    },
    test: {
      include: ['src/**/*.test.{js,jsx}', 'backend/**/*.test.js'],
    },
  };
});
