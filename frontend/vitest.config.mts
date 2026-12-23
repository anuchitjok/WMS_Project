import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

// Next's own guide (node_modules/next/dist/docs/01-app/02-guides/testing/vitest.md)
// also lists @vitejs/plugin-react. It is left out on purpose: its current major
// pulls @rolldown/plugin-babel, which demands @babel/core 8, while this project
// is on 7 through shadcn — npm cannot resolve the two. The plugin exists for
// Fast Refresh, which tests never use; Vitest's own esbuild reads `jsx:
// react-jsx` from tsconfig and compiles TSX without it.
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // The browser-only checks (target sizes, overflow, contrast) are NOT here:
    // jsdom has no layout engine, so every measurement would read 0 and the
    // tests would pass while the page was broken. Those stay with
    // check-design-system.mjs and the browser pass.
    restoreMocks: true,
  },
});
