import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['playtest/main.test.ts'],
    testTimeout: 120_000,
  },
});
