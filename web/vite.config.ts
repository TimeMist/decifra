/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

// `vite preview` serves the same security headers as Firebase Hosting, so the CSP is tested locally.
const hosting = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8')).hosting
const headers = Object.fromEntries(hosting.headers[0].headers.map((h: { key: string; value: string }) => [h.key, h.value]))

export default defineConfig({
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  preview: { headers },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
  },
})
