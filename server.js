// Entry file for hosts that expect `server.js` in the project root (e.g. Hostinger Node.js apps).
// `npm run build` bundles the real server to dist/server/index.cjs; this file prepares the database and starts it.
//
// On every start it:
//   1. switches to this folder, so dist/, public/ and storage/ are found whatever folder the host starts in;
//   2. regenerates the Prisma client if it was built for a different database type than DATABASE_URL,
//      or from an older prisma/schema.prisma;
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

function readGeneratedSchema() {
  try {
    return fs.readFileSync(path.join(__dirname, 'node_modules', '.prisma', 'client', 'schema.prisma'), 'utf8');
  } catch {
    return '';
  }
}

function clientProvider() {
  const m = readGeneratedSchema().match(/provider\s*=\s*"(mysql|sqlite)"/);
  return m ? m[1] : null;
}

// Models and fields only: comments, blank lines and spacing don't matter.
function schemaShape(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/\/\/.*$/, '').replace(/\s+/g, ' ').trim())
    .filter((l) => l && !/^(output|binaryTargets|previewFeatures)\b/.test(l))
    .join('\n');
}

// True when the installed client was generated from an older prisma/schema.prisma (e.g. new tables or columns).
function clientIsStale() {
  try {
    const current = fs.readFileSync(path.join(__dirname, 'prisma', 'schema.prisma'), 'utf8');
    return schemaShape(readGeneratedSchema()) !== schemaShape(current);
  } catch {
    return false;
  }
}

// ADMIN_RESET_PASSWORD (hPanel → Environment variables) sets the Super Admin login on the next start:
// the account SEED_ADMIN_EMAIL (default admin@terraahotels.com) is created or updated with this password and
// re-activated. Remove the variable after logging in, so a later restart can't reset a changed password.
async function resetAdminFromEnv() {
  const password = process.env.ADMIN_RESET_PASSWORD || '';
  if (!password) return;
  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@terraahotels.com').trim().toLowerCase();
  if (password.length < 10) {
    console.error('[server.js] ADMIN_RESET_PASSWORD must be at least 10 characters. Admin login not changed.');
    return;
  }
  try {
    const bcrypt = require('bcryptjs');
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    const role = await prisma.role.findFirst({ where: { name: 'Super Admin' } });
    if (!role) {
      console.error('[server.js] Super Admin role not found yet (database not seeded). Admin login not changed.');
      await prisma.$disconnect();
      return;
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.upsert({
      where: { email },
      update: { passwordHash, roleId: role.id, status: 'ACTIVE' },
      create: { name: 'Terraa Admin', email, phone: '', passwordHash, roleId: role.id, status: 'ACTIVE' },
    });
    await prisma.$disconnect();
    console.log(`[server.js] Admin login set for ${email} from ADMIN_RESET_PASSWORD. Remove that variable after logging in.`);
  } catch (err) {
    console.error('[server.js] Admin reset failed:', err && err.message);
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
  } else if (clientIsStale()) {
    run('Regenerating the database client for the updated schema', [path.join(__dirname, 'scripts', 'run-prisma-generate.cjs')], 180000);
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
  let dbSeedVersion = '';
  try {
    // Loaded only now, after a possible regeneration above.
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    hotels = await prisma.hotel.count();
    const v = await prisma.websiteSetting.findUnique({ where: { settingKey: 'system.seedVersion' } });
    dbSeedVersion = v ? String(v.settingValue || '') : '';
    await prisma.$disconnect();
  } catch (err) {
    console.error('[server.js] Could not check the database content:', err && err.message);
    return;
  }

  // Seed on the first start, and once more whenever prisma/seed-version.txt changes (new content or settings).
  // The seed never overwrites admin edits; see prisma/seed.ts.
  let codeSeedVersion = '';
  try {
    codeSeedVersion = fs.readFileSync(path.join(__dirname, 'prisma', 'seed-version.txt'), 'utf8').trim();
  } catch {}
  if (hotels === 0 || (codeSeedVersion && codeSeedVersion !== dbSeedVersion)) {
    const tsxCli = path.join(__dirname, 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const label = hotels === 0 ? 'Seeding the database (first start)' : `Updating content (seed ${dbSeedVersion || 'none'} → ${codeSeedVersion})`;
    if (fs.existsSync(tsxCli)) run(label, [tsxCli, 'prisma/seed.ts'], 300000);
    else console.error('[server.js] tsx not installed; run `npm run db:seed` manually.');
  }

  await resetAdminFromEnv();
}

prepareDatabase()
  .catch((err) => console.error('[server.js] Database setup error:', err))
  .finally(() => {
    require(bundle);
  });
