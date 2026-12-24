import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig({ mode: 'test', command: 'serve' }),
  defineConfig({
    test: {
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'e2e/**', '.claude/worktrees/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
      coverage: {
        // Also lists files no test imports
        include: ['src/**/*.{ts,vue}', 'build/**/*.ts'],
        exclude: ['**/__tests__/**', '**/*.spec.ts'],
        reporter: [['text', { skipFull: true }], 'html', 'json'],
        // 100% for lines, branches, functions and statements
        thresholds: { 100: true },
      },
    },
  }),
)
