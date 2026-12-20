import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

const PWA_MANIFEST = {
  id: '/',
  name: 'Javed Electronics',
  short_name: 'JavedElect',
  description:
    'Shop smartphones, audio, smart TVs, chargers, accessories, and home appliances with fast local delivery and official GST invoices.',
  dir: 'ltr' as const,
  lang: 'en-IN',
  theme_color: '#1e3a8a',
  background_color: '#0f172a',
  display: 'standalone' as const,
  display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'] as const,
  orientation: 'any' as const,
  start_url: '/',
  scope: '/',
  prefer_related_applications: false,
  categories: ['shopping', 'business', 'productivity'],
  launch_handler: {
    client_mode: ['navigate-existing', 'auto'],
  },
  shortcuts: [
    {
      name: 'Shop Electronics',
      short_name: 'Shop',
      description: 'Browse smartphones, audio, smart TVs and daily deals',
      url: '/',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Track My Order',
      short_name: 'Track',
      description: 'Check live delivery status and courier updates',
      url: '/?action=track',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Maha Sale Deals',
      short_name: 'Deals',
      description: 'Explore active festive offers and discounts',
      url: '/?action=deals',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
  ],
  icons: [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};

function devPwaStubPlugin(): Plugin {
  const virtualId = 'virtual:pwa-register';
  const resolvedId = '\0' + virtualId;
  const manifestJson = JSON.stringify(PWA_MANIFEST, null, 2);
  return {
    name: 'dev-pwa-stub',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return null;
    },
    load(id) {
      if (id === resolvedId) {
        return 'export function registerSW() { return () => Promise.resolve(); }\n';
      }
      return null;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/manifest.webmanifest' || req.url?.startsWith('/manifest.webmanifest?')) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.end(manifestJson);
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig(async ({ command }) => {
  const plugins: any[] = [react(), tailwindcss()];

  if (command === 'build') {
    const { VitePWA } = await import('vite-plugin-pwa');
    plugins.push(
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'icon.svg',
          'icon-maskable.svg',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          '.well-known/assetlinks.json',
        ],
        manifest: PWA_MANIFEST as any,
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: [
            '**/AdminDashboard-*.js',
            '**/WmsStation-*.js',
            '**/POSTerminal-*.js',
            '**/MotherHubSupplyChainManager-*.js',
            '**/excelHelper-*.js',
            '**/exceljs*.js',
            '**/RbacSecurityManager-*.js',
            '**/GstTaxationManager-*.js',
          ],
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/assets\//,
            /^\/\.well-known\//,
            /^\/robots\.txt$/,
            /^\/sitemap\.xml$/,
          ],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/images\.unsplash\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'unsplash-images-cache',
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      })
    );
  } else {
    plugins.push(devPwaStubPlugin());
  }

  return {
    plugins,
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), '.'),
      },
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
    },
    optimizeDeps: {
      entries: ['index.html'],
      holdUntilCrawlEnd: true,
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        '@supabase/supabase-js',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'leaflet',
        '@vis.gl/react-google-maps',
        'qrcode',
        'exceljs',
      ],
    },
    build: {
      chunkSizeWarningLimit: 1800,
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
      // HMR is disabled in AI Studio to prevent WebSocket closed without opened errors in iframe
      hmr: false as const,
      ws: false as const,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
