const esbuild = require('esbuild');
const path = require('path');

async function buildServer() {
  await esbuild.build({
    entryPoints: [path.resolve(__dirname, '..', 'src', 'server', 'index.ts')],
    outfile: path.resolve(__dirname, '..', 'dist', 'server', 'index.cjs'),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    sourcemap: false,
    // The bundle is the production server. Hosts such as Hostinger don't always set NODE_ENV, and running in
    // development mode would start the Vite dev server, whose WebSocket then answers every request with
    // "Upgrade Required". Force production unless the test runner says otherwise.
    banner: {
      js: "if (process.env.NODE_ENV !== 'test') process.env.NODE_ENV = 'production';",
    },
    loader: {
      '.css': 'empty',
    },
    external: [
      '@prisma/client',
      '.prisma/client',
      'sharp',
      'vite',
      'esbuild',
      'fsevents',
    ],
    alias: {
      '@shared': path.resolve(__dirname, '..', 'src', 'shared'),
      '@client': path.resolve(__dirname, '..', 'src', 'client'),
      '@admin': path.resolve(__dirname, '..', 'src', 'admin'),
      '@server': path.resolve(__dirname, '..', 'src', 'server'),
    },
  });
  console.log('[build-server] Bundled dist/server/index.cjs successfully.');
}

buildServer().catch((err) => {
  console.error('[build-server] Failed:', err);
  process.exit(1);
});
