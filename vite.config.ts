/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Stamps the service worker with the build time, so every deploy gets a fresh cache, and with the files to keep from
 *  the first visit on: everything but the 3D workshop and the camera's runtime, which come when they are used. */
function stampServiceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'stamp-service-worker',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const file = resolve(outDir, 'sw.js')
      const page = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      const all = readdirSync(resolve(outDir, 'assets')).map((f) => `./assets/${f}`)
      const need = all.filter((f) => page.includes(f)) // the page is blank without these
      const more = all.filter((f) => !need.includes(f) && !/\.pack$|shopPack|shop3d|cover3d|vision_bundle/.test(f))
      writeFileSync(file, readFileSync(file, 'utf8').replace('__BUILD__', Date.now().toString(36))
        .replace("'__NEED__'", need.map((f) => `'${f}'`).join(', ')).replace("'__MORE__'", more.map((f) => `'${f}'`).join(', ')))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: './', // relative paths so the build works on any host or sub-folder
  plugins: [react(), stampServiceWorker()],
  test: { include: ['src/**/*.test.ts'] },
})
