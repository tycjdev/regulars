/**
 * Demo mode for filming: `npm run demo`. Same app, but lib/api and lib/auth are swapped for demo/ versions
 * that keep The Corner Café's sample data in the browser. Never built or deployed.
 */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const demo = (f: string) => fileURLToPath(new URL(`./demo/${f}`, import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^(\.\.\/)+lib\/api$/, replacement: demo('api.ts') },
      { find: /^(\.\.\/)+lib\/auth$/, replacement: demo('auth.tsx') },
    ],
  },
  server: { port: 5175, strictPort: true },
})
