// Entry file for hosts that expect `server.js` in the project root (e.g. Hostinger Node.js apps).
// `npm run build` bundles the real server to dist/server/index.cjs; this file just starts it.
// Always production here: development mode would start the Vite dev server (see scripts/build-server.cjs).
process.env.NODE_ENV = 'production';

const fs = require('fs');
const path = require('path');

const bundle = path.join(__dirname, 'dist', 'server', 'index.cjs');
if (!fs.existsSync(bundle)) {
  console.error('[server.js] dist/server/index.cjs not found. Run `npm run build` before starting the app.');
  process.exit(1);
}

require(bundle);
