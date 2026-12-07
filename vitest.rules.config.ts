import { defineConfig } from 'vitest/config';

// Security-rules tests need the Firestore emulator: run with `npm run test:rules`.
export default defineConfig({
  test: { environment: 'node', include: ['tests/rules.test.ts'], testTimeout: 15000, hookTimeout: 30000 },
});
