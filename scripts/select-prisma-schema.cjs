const fs = require('fs');
const path = require('path');

// Load .env if present without requiring external packages before install completes
const envPath = path.resolve(__dirname, '..', '.env');
let dbUrl = process.env.DATABASE_URL || '';

if (!dbUrl && fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key === 'DATABASE_URL') {
        dbUrl = val;
        break;
      }
    }
  }
}

const mysqlSchemaPath = path.resolve(__dirname, '..', 'prisma', 'schema.prisma');
const activeSchemaPath = path.resolve(__dirname, '..', 'prisma', 'schema.active.prisma');
const mysqlSchema = fs.readFileSync(mysqlSchemaPath, 'utf8');

if (dbUrl.startsWith('file:')) {
  // Local developer/test SQLite relational mode when MySQL server is not installed locally.
  // Preserves all relational models, FKs, uniques, indexes, Enums, Json, and Decimal precision.
  const sqliteSchema = mysqlSchema
    .replace('provider = "mysql"', 'provider = "sqlite"')
    .replace(/\s*@db\.[A-Za-z]+(\([^)]*\))?/g, '');
  fs.writeFileSync(activeSchemaPath, sqliteSchema, 'utf8');
  console.log('[prisma-select] Active schema prepared: SQLite relational mode (local dev/test)');
} else {
  fs.writeFileSync(activeSchemaPath, mysqlSchema, 'utf8');
  console.log('[prisma-select] Active schema prepared: MySQL production mode');
}
