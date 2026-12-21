/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Stamps the service worker with the build time, so every deploy gets a fresh cache (see public/sw.js). */
function stampServiceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'stamp-service-worker',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const file = resolve(outDir, 'sw.js')
      writeFileSync(file, readFileSync(file, 'utf8').replace('__BUILD__', Date.now().toString(36)))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: './', // relative paths so the build works on any host or sub-folder
  plugins: [react(), stampServiceWorker()],
  test: { include: ['src/**/*.test.ts'] },
})
