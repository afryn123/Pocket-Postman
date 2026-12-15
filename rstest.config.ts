import { defineConfig } from '@rstest/core';

// Tests cover pure logic and the SQLite data layer, so they run in plain Node.
// The data-layer tests use Node's built-in `node:sqlite` as a stand-in driver
// for the native PocketDatabase module.
export default defineConfig({
  testEnvironment: 'node',
  include: ['tests/**/*.test.ts'],
});
