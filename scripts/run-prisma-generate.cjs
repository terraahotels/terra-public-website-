const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

require('./select-prisma-schema.cjs');

const env = { ...process.env, PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING: '1' };

// Use locally installed Prisma engines when present (avoids redundant network downloads)
const enginesDir = path.resolve(__dirname, '..', 'node_modules', '@prisma', 'engines');
if (fs.existsSync(enginesDir)) {
  const files = fs.readdirSync(enginesDir);
  const queryLib = files.find((f) => f.startsWith('query_engine-') || f.startsWith('libquery_engine-'));
  const schemaBin = files.find((f) => f.startsWith('schema-engine-'));
  if (queryLib && !env.PRISMA_QUERY_ENGINE_LIBRARY) {
    env.PRISMA_QUERY_ENGINE_LIBRARY = path.join(enginesDir, queryLib);
  }
  if (schemaBin && !env.PRISMA_SCHEMA_ENGINE_BINARY) {
    env.PRISMA_SCHEMA_ENGINE_BINARY = path.join(enginesDir, schemaBin);
  }
}

const prismaCli = path.resolve(__dirname, '..', 'node_modules', 'prisma', 'build', 'index.js');
const result = spawnSync(process.execPath, [prismaCli, 'generate', '--schema=prisma/schema.active.prisma'], {
  stdio: 'inherit',
  env,
});

if (result.status !== 0) {
  process.exit(result.status || 1);
}
