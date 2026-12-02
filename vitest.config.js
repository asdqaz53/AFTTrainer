import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/{unit,store,data,safety}/**/*.test.js'],
    environment: 'node',
    coverage: { provider: 'v8', include: ['src/core/**', 'src/store/**', 'src/anim/**'] },
  },
});
