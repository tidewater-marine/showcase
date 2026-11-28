import { defineConfig } from 'vite';
import { SHOWCASE_ORIGIN } from './site-config.js';

// BASE controls where the site is hosted:
//   (unset)  -> '/'            site at the domain root (tidewaterhq.com/)
//   BASE=/3d/ -> absolute subfolder (tidewaterhq.com/3d/)
//   BASE=./   -> relative, works from ANY folder (zip hand-off, staging, CMS uploads)
export default defineConfig({
  plugins: [
    {
      name: 'showcase-origin',
      transformIndexHtml(html) {
        // Single source: site-config.js SHOWCASE_ORIGIN.
        return html.replaceAll('__SHOWCASE_ORIGIN__', SHOWCASE_ORIGIN);
      },
    },
  ],
  base: process.env.BASE || '/',
  publicDir: 'public',               // only Tidewater's own assets ship (not the 330 MB of demo models)
  server: { host: '127.0.0.1', port: 5195, strictPort: true },
  preview: { host: '127.0.0.1', port: 5196 },
  build: {
    outDir: 'dist',                  // rebuildable; never keep source here
    target: 'es2022',
    assetsInlineLimit: 0,
    sourcemap: false,
    chunkSizeWarningLimit: 1000,      // three.js core is ~600 kB raw; everything 3D loads lazily after first paint
    rolldownOptions: {
      output: {
        // three.js core (all tiers), post stack (high tier only, lazy), motion libs: separate long-cacheable chunks.
        codeSplitting: {
          includeDependenciesRecursively: false, // otherwise three.js is pulled into vendor-post
          groups: [
            { name: 'vendor-post', test: /node_modules[\\/](postprocessing|n8ao)[\\/]/, priority: 3 },
            { name: 'vendor-three', test: /node_modules[\\/]three[\\/]/, priority: 2 },
            { name: 'vendor-motion', test: /node_modules[\\/](gsap|lenis)[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
});
