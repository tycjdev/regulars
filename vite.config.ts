/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import pkg from './package.json' with { type: 'json' }

// The build's environment variables (typed here without pulling in all of Node's types).
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The version people see (account menu, Help, the changelog) and that error reports carry. Bump it in package.json.
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Cloudflare Pages tells the build which commit it is building; local builds say "local".
    __APP_COMMIT__: JSON.stringify((env.CF_PAGES_COMMIT_SHA ?? 'local').slice(0, 7)),
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
