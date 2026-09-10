import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    port: 5173,
    // `0.0.0.0` is required for the dev server to be reachable from Docker.
    host: true,
    proxy: {
      // Keeps the browser on a single origin in development, so cookies and
      // Socket.IO work without any CORS configuration.
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Vendor code changes far less often than app code, so splitting it
        // keeps the cached chunks stable between deploys.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          query: ['@tanstack/react-query'],
          forms: ['react-hook-form', '@hookform/resolvers', 'zod'],
          realtime: ['socket.io-client'],
        },
      },
    },
  },
});
