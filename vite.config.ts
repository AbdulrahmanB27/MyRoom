/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { moduleAppsPlugin } from './tools/pwa/plugin'

export default defineConfig(({ mode }) => ({
  // Relative base + hash routing let the same build run wherever it is
  // served from: the companion's server and the new-tab extension
  // (chrome-extension://, with no server to fall back to index.html).
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    // The web app's manifest (a shortcut per module) and each standalone
    // module as an installable app of its own, from the module registry.
    // The extension is not a web app: it gets the plain manifest only.
    moduleAppsPlugin({ apps: mode !== 'extension' }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'tools/pwa/**/*.test.ts'],
  },
}))
