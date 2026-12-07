// Entry file for hosts that expect `server.js` in the project root (e.g. Hostinger Node.js apps).
// `npm run build` bundles the real server to dist/server/index.cjs; this file prepares the database and starts it.
//
// On every start it:
//   1. switches to this folder, so dist/, public/ and storage/ are found whatever folder the host starts in;
//   2. regenerates the Prisma client if it was built for a different database type than DATABASE_URL;
//   3. applies pending database migrations (creates the tables on the first start);
//   4. seeds the content if the database has no hotels yet (first start only);
//   5. starts the server.
// Set AUTO_DB_SETUP=false to skip steps 2–4 (e.g. if migrations are run separately).

// Always production here: development mode would start the Vite dev server (see scripts/build-server.cjs).
process.env.NODE_ENV = 'production';
process.chdir(__dirname);

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const bundle = path.join(__dirname, 'dist', 'server', 'index.cjs');
if (!fs.existsSync(bundle)) {
  console.error('[server.js] dist/server/index.cjs not found. Run `npm run build` before starting the app.');
  process.exit(1);
}

function run(label, args, timeoutMs) {
  console.log(`[server.js] ${label}…`);
  const r = spawnSync(process.execPath, args, { cwd: __dirname, env: process.env, stdio: 'inherit', timeout: timeoutMs });
  if (r.status !== 0) {
    console.error(`[server.js] ${label} failed (exit ${r.status}${r.error ? `, ${r.error.message}` : ''}).`);
    return false;
  }
  return true;
}

function clientProvider() {
  try {
    const schema = fs.readFileSync(path.join(__dirname, 'node_modules', '.prisma', 'client', 'schema.prisma'), 'utf8');
    const m = schema.match(/provider\s*=\s*"(mysql|sqlite)"/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

async function prepareDatabase() {
  if (process.env.AUTO_DB_SETUP === 'false') return;
  const url = process.env.DATABASE_URL || '';
  if (!url.startsWith('mysql://')) {
    console.error('[server.js] DATABASE_URL must be a mysql:// URL in production. Skipping database setup; /api/health shows the details.');
    return;
  }

  const prismaCli = path.join(__dirname, 'node_modules', 'prisma', 'build', 'index.js');
  if (!fs.existsSync(prismaCli)) {
    console.error('[server.js] Prisma CLI not installed (devDependencies pruned?). Skipping migrations.');
    return;
  }

  if (clientProvider() !== 'mysql') {
    run('Regenerating the database client for MySQL', [path.join(__dirname, 'scripts', 'run-prisma-generate.cjs')], 180000);
  }

  const migrate = () => run('Applying database migrations', [prismaCli, 'migrate', 'deploy', '--schema=prisma/schema.prisma'], 180000);
  if (!migrate()) {
    // Builds before 2026-12-07 shipped the first migration with a UTF-8 BOM. MySQL rejected its first statement,
    // so nothing was created, but Prisma recorded the migration as failed and blocks all further migrations.
    // Mark that failed attempt as rolled back and try once more. (Harmless if this migration did not fail.)
    run('Clearing a failed first migration', [prismaCli, 'migrate', 'resolve', '--rolled-back', '20261205000000_init', '--schema=prisma/schema.prisma'], 60000);
    if (!migrate()) return;
  }

  let hotels = -1;
  try {
    // Loaded only now, after a possible regeneration above.
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    hotels = await prisma.hotel.count();
    await prisma.$disconnect();
  } catch (err) {
    console.error('[server.js] Could not check the database content:', err && err.message);
    return;
  }

  if (hotels === 0) {
    const tsxCli = path.join(__dirname, 'node_modules', 'tsx', 'dist', 'cli.mjs');
    if (fs.existsSync(tsxCli)) run('Seeding the database (first start)', [tsxCli, 'prisma/seed.ts'], 300000);
    else console.error('[server.js] tsx not installed; run `npm run db:seed` manually.');
  }
}

prepareDatabase()
  .catch((err) => console.error('[server.js] Database setup error:', err))
  .finally(() => {
    require(bundle);
  });
