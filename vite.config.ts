import { defineConfig } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // GitHub Pages serves project sites under /<repo>/; the workflow passes that prefix.
  base: `${process.env.BASE_PATH ?? ''}/`,
  server: { host: true },
  build: { chunkSizeWarningLimit: 1600 }, // A-Frame and three.js are most of the bundle
  plugins: [
    basicSsl(), // phones only expose motion sensors to secure pages
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'VR Demos',
        short_name: 'VR Demos',
        description: 'Toy-sized VR demos for an iPhone in a cardboard viewer',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        background_color: '#2a1436',
        theme_color: '#2a1436',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Nothing is downloaded in advance. Network first, so a reload always gets the latest
        // deploy; the cache only answers when the network fails or takes over 3 seconds.
        globPatterns: [],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && !url.pathname.endsWith('/sw.js'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'app',
              networkTimeoutSeconds: 3,
              matchOptions: { ignoreSearch: true }, // so ?demo= links open offline too
              fetchOptions: { cache: 'no-cache' }, // revalidate past GitHub Pages' max-age
            },
          },
        ],
      },
    }),
  ],
})
