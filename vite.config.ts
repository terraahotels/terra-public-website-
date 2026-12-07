import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
      '@client': path.resolve(__dirname, 'src/client'),
      '@admin': path.resolve(__dirname, 'src/admin'),
      '@server': path.resolve(__dirname, 'src/server'),
    },
  },
  build: {
    manifest: true,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'index.html'),
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router')) {
            return 'vendor-react';
          }
          if (id.includes('/src/admin/')) {
            return 'admin-crm';
          }
        },
      },
    },
  },
  ssr: {
    noExternal: ['lucide-react'],
  },
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 30000,
    // Server suites share one database and toggle settings, so run files one at a time.
    fileParallelism: false,
  },
});
