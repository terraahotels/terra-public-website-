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
