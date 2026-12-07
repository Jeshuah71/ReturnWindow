import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const policy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
const header = policy + "; frame-ancestors 'none'";
const securityHeaders = {
  'Content-Security-Policy': header,
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(), microphone=()',
};
const revalidate = 'public, max-age=0, must-revalidate';
const cacheRules = [
  ['/', revalidate],
  ['/index.html', revalidate],
  ['/sw.js', revalidate],
  ['/update-coordination.js', revalidate],
  ['/manifest.webmanifest', revalidate],
  ['/assets/*', 'public, max-age=31536000, immutable'],
];
const netlifyHeaders = [
  '/*',
  ...Object.entries(securityHeaders).map(([name, value]) => `  ${name}: ${value}`),
  ...cacheRules.flatMap(([path, value]) => [path, `  Cache-Control: ${value}`]),
].join('\n') + '\n';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'production-csp',
      apply: 'build',
      transformIndexHtml: {
        order: 'pre',
        handler: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }],
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: '_headers', source: netlifyHeaders });
      },
    },
    VitePWA({
      injectRegister: false,
      includeManifestIcons: false,
      registerType: 'prompt',
      manifest: {
        name: 'ReturnWindow',
        short_name: 'ReturnWindow',
        start_url: './',
        display: 'standalone',
        theme_color: '#f4f7f4',
        background_color: '#f4f7f4',
        icons: [192, 512].map(size => ({
          src: `icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any',
        })),
      },
      workbox: {
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        importScripts: ['update-coordination.js'],
        globPatterns: ['index.html', 'assets/**/*.{js,css,wasm}', 'icon-*.png'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  preview: { headers: securityHeaders },
  test: { include: ['src/**/*.test.ts'] },
});
