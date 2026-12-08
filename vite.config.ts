import { defineConfig, configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'

type PerformanceSample = {
  route: string
  resource: string
  method: string
  status: number
  durationMs: number
  finishedAt: number
}

function localPerformanceProbe(): Plugin {
  const samples: PerformanceSample[] = []
  return {
    name: 'fullchina-local-performance-probe',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/performance', (req, res, next) => {
        res.setHeader('Cache-Control', 'no-store')
        const request = req as unknown as {
          method?: string
          on: (event: 'data' | 'end', listener: (chunk?: Uint8Array) => void) => void
        }
        if (request.method === 'GET') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(samples))
          return
        }
        if (request.method !== 'POST') {
          next()
          return
        }

        const chunks: Uint8Array[] = []
        let bytes = 0
        request.on('data', (chunk) => {
          if (!chunk) return
          bytes += chunk.length
          if (bytes <= 2048) chunks.push(chunk)
        })
        request.on('end', () => {
          if (bytes > 2048) {
            res.statusCode = 413
            res.end()
            return
          }
          try {
            const body = new Uint8Array(bytes)
            let offset = 0
            for (const chunk of chunks) {
              body.set(chunk, offset)
              offset += chunk.length
            }
            const value = JSON.parse(Array.from(body, byte => String.fromCharCode(byte)).join('')) as Partial<PerformanceSample>
            const durationMs = Number(value.durationMs)
            if (typeof value.route !== 'string' || !/^\/[\w/-]{1,120}$/.test(value.route) ||
                typeof value.resource !== 'string' || !/^[\w/:-]{1,100}$/.test(value.resource) ||
                !Number.isFinite(durationMs) || durationMs < 0) {
              res.statusCode = 400
              res.end()
              return
            }
            samples.push({
              route: value.route,
              resource: value.resource,
              method: typeof value.method === 'string' && /^[A-Z]{1,8}$/.test(value.method) ? value.method : 'OTHER',
              status: Number.isInteger(value.status) ? Number(value.status) : 0,
              durationMs: Math.round(durationMs * 10) / 10,
              finishedAt: Date.now(),
            })
            if (samples.length > 500) samples.splice(0, samples.length - 500)
            res.statusCode = 204
            res.end()
          } catch {
            res.statusCode = 400
            res.end()
          }
        })
      })
    },
  }
}

// Identificador de esta versión: la app lo compara con /version.json para actualizarse sola.
const appVersion = process.env.VERCEL_GIT_COMMIT_SHA && !process.env.VERCEL_DEPLOYMENT_ID
  ? process.env.VERCEL_GIT_COMMIT_SHA
  : process.env.VERCEL_DEPLOYMENT_ID ?? String(Date.now())

function versionFile(): Plugin {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: appVersion }) })
    },
  }
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  plugins: [
    react(),
    localPerformanceProbe(),
    versionFile(),
    VitePWA({
      // No activar una versión nueva a mitad de una sesión: autoUpdate hace
      // que el cliente recargue la página en cuanto el SW nuevo toma control.
      // La app mostrará una acción explícita para aplicar la actualización.
      registerType: 'prompt',
      injectRegister: null,
      // Usamos manifests propios. La ruta de pedidos tiene un HTML de entrada
      // independiente con el manifiesto cliente fijado antes de ejecutar JS;
      // el panel conserva el manifiesto de administración.
      manifest: false,
      includeAssets: ['favicon.ico', 'icons/*.png', 'manifest-cliente.webmanifest', 'manifest-admin.webmanifest'],
      workbox: {
        // Un SW nuevo reemplaza al viejo apenas se instala. Si un teléfono tiene
        // una copia vieja cuyos JS ya no existen, la página no puede ejecutar
        // el aviso de actualización; esperar dejaría la pantalla en negro.
        skipWaiting: true,
        clientsClaim: true,
        // La ruta pública tiene un HTML de entrada y manifiesto propios. Si
        // una navegación a /pedir usa el fallback index.html del SW, podría
        // instalar el manifiesto administrativo en vez del de clientes.
        navigateFallbackDenylist: [/^\/pedir(?:\/.*)?(?:\?.*)?$/],
        // Push events must be handled by the same generated worker that owns
        // the PWA scope; this small script only renders notifications/clicks.
        importScripts: ['/push-service-worker.js'],
        // Las fotos de productos y los bundles de JS/CSS no se guardan en cachés
        // runtime largos: los bundles deben venir de la versión publicada y las
        // fotos se descargan cuando se necesitan. El shell pequeño conserva su
        // precache versionado para que Workbox lo reemplace con cada deploy.
        globIgnores: [
          // Los módulos se guardan cuando realmente se usan. Precargar aquí
          // todo el panel administrativo hacía que el service worker bajara
          // varios MB y compitiera con el menú en conexiones móviles lentas.
          '**/assets/**',
          '**/productos/**',
          '**/menu-icons/**',
          '**/fondos/**',
          '**/login-carousel/**',
          '**/onboarding-slides/**',
          '**/cargando-pedido/**',
          '**/optimized/**',
          // La entrada del cliente debe revalidarse desde /pedir; no conservar
          // una copia HTML de bienvenida que apunte a hashes de otro deploy.
          '**/pedir.html',
        ],
      },
    })
  ],
  build: {
    rollupOptions: {
      input: {
        app: 'index.html',
        pedir: 'pedir.html',
      },
      output: {
        manualChunks(id) {
          // Mantén el helper de imports dinámicos en un chunk diminuto. Si
          // Rollup lo agrupa con jsPDF, hasta la ruta pública termina
          // descargando toda la librería de reportes antes de necesitarla.
          if (id.includes('vite/preload-helper')) return 'vite-runtime'
          if (!id.includes('node_modules')) return undefined
          if (id.includes('jspdf')) return 'jspdf-vendor'
          if (id.includes('html2canvas')) return 'canvas-vendor'
          if (id.includes('dompurify')) return 'sanitize-vendor'
          if (id.includes('chart.js') || id.includes('react-chartjs-2')) return 'charts-vendor'
          if (id.includes('@supabase')) return 'supabase-vendor'
          if (id.includes('react-router') || id.includes('react-dom') || id.includes('scheduler') || /node_modules[\\/]react[\\/]/.test(id)) return 'react-vendor'
          return undefined
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: true,
    // Las pruebas de pantallas completas pueden pasar de 5 s cuando la máquina corre todo a la vez.
    testTimeout: 20000,
    hookTimeout: 20000,
    exclude: [...configDefaults.exclude, 'whatsapp-bot/**']
  }
})
