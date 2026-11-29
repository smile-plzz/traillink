import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['../../tests/unit/**/*.test.ts', '../../tests/integration/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, '.'),
      '@design': resolve(__dirname, '../../design'),
      '@db': resolve(__dirname, '../../db'),
    },
  },
});
