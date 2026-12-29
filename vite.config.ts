import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [react(), {
    name: 'linkflow-runtime-assets',
    apply: 'build',
    generateBundle() {
      const root = resolve('public')
      for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
        if (!file.isFile()) continue
        const path = resolve(file.parentPath, file.name)
        const fileName = path.slice(root.length + 1).replaceAll('\\', '/')
        if (fileName.startsWith('assets/raw/') || [
          'assets/scene/scene-hero.png', 'assets/scene/scene-poster.jpg', 'assets/video/scene-loop.mp4',
        ].includes(fileName)) continue
        this.emitFile({ type: 'asset', fileName, source: readFileSync(path) })
      }
    },
  }],
  build: {
    copyPublicDir: false,
    rollupOptions: {
      output: {
        // Cache Three.js across the live warehouse and the historical replay.
        manualChunks(id) {
          if (id.endsWith('/transit/routes.generated.ts')) return 'road-network'
          if (id.endsWith('/three/build/three.core.js')) return 'three-core'
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    headers: {
      'Cache-Control': 'no-store',
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    headers: {
      'Cache-Control': 'no-store',
    },
  },
})
