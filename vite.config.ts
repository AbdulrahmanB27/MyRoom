/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import path from 'node:path'

export default defineConfig(({ mode }) => ({
  // Relative base + hash routing let the build run from file:// —
  // required for Wallpaper Engine web wallpapers. The wallpaper mode
  // additionally inlines JS/CSS into index.html, because browsers block
  // external module scripts on file:// (CORS, origin "null").
  base: './',
  plugins: [react(), tailwindcss(), ...(mode === 'wallpaper' ? [viteSingleFile()] : [])],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}))
