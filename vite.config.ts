import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages project sites live under /<repo>/; the workflow passes that prefix as BASE_PATH.
const base = `${process.env.BASE_PATH ?? ''}/`

export default defineConfig({
  base,
  server: { host: true },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        'spinning-cube': resolve(import.meta.dirname, 'demos/spinning-cube/index.html'),
        maze: resolve(import.meta.dirname, 'demos/maze/index.html'),
        // Throwaway: tests whether the iOS gyro permission survives a page load. Remove with probe/.
        probe: resolve(import.meta.dirname, 'probe/index.html'),
      },
    },
  },
  plugins: [
    basicSsl(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'VR Demos',
        short_name: 'VR Demos',
        description: 'Stereoscopic VR demos for Cardboard',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // The manifest cannot control caching; the service worker does. Network first, so a
      // reload always gets the latest deploy; the cache is only the offline fallback.
      workbox: {
        globPatterns: [],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && !url.pathname.endsWith('/sw.js'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'app',
              networkTimeoutSeconds: 3,
              fetchOptions: { cache: 'no-cache' }, // revalidate past GitHub Pages' max-age
            },
          },
        ],
      },
    }),
  ],
})
