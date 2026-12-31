import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // three.js is its own chunk, loaded only when the 3D view opens
  build: { chunkSizeWarningLimit: 650 },
  test: { environment: 'node', include: ['src/**/*.test.js'] },
});
