import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      server: {
        deps: {
          inline: ['zustand'],
        },
      },
      coverage: {
        provider: 'v8',
        reporter: ['text', 'json-summary', 'lcov'],
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/main.tsx', 'src/types/**', 'src/**/*.css', 'src/**/*.d.ts'],
        thresholds: {
          lines: 70,
          statements: 70,
          functions: 70,
        },
      },
    },
  })
);
