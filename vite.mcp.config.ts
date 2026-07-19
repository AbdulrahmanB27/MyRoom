import path from 'node:path'
import { defineConfig } from 'vite'

/**
 * Builds the MCP server (tools/mcp/server.ts) into one dependency-free
 * Node ESM file. It bundles the REAL module services + the companion
 * storage adapter, so agent tools share the app's business logic.
 */
export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  build: {
    ssr: 'tools/mcp/server.ts',
    outDir: 'dist-mcp',
    emptyOutDir: true,
    target: 'node18',
    minify: false,
    rollupOptions: {
      output: { format: 'es', entryFileNames: 'myroom-mcp.mjs' },
    },
  },
})
