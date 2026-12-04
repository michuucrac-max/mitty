import pg from "pg";

const { Pool } = pg;
const sourceUrl = process.env.RENDER_DATABASE_URL;
const targetUrl = process.env.NEON_DATABASE_URL;

if (!sourceUrl || !targetUrl) {
  console.error("Faltan RENDER_DATABASE_URL y/o NEON_DATABASE_URL.");
  process.exit(1);
}
if (sourceUrl === targetUrl) {
  console.error("La URL de origen y destino son iguales. Migración cancelada.");
  process.exit(1);
}

const source = new Pool({ connectionString: sourceUrl, max: 1, connectionTimeoutMillis: 15000 });
const target = new Pool({ connectionString: targetUrl, max: 1, connectionTimeoutMillis: 15000 });

async function tableExists(db, table) {
  const result = await db.query("SELECT to_regclass($1) AS name", [table]);
  return Boolean(result.rows[0]?.name);
}

async function migrateTable(table, columns, insertSql) {
  if (!await tableExists(source, table)) {
    console.log(`[MIGRATION] La tabla de origen ${table} no existe; se omite.`);
    return { copied: 0, skipped: 0 };
  }
  const result = await source.query(`SELECT ${columns} FROM ${table}`);
  let copied = 0;
  let skipped = 0;
  for (const row of result.rows) {
    const inserted = await target.query(insertSql, Object.values(row));
    if (inserted.rowCount) copied++;
    else skipped++;
  }
  return { copied, skipped };
}

try {
  await Promise.all([source.query("SELECT 1"), target.query("SELECT 1")]);
  await target.query(`
    CREATE TABLE IF NOT EXISTS molly_json_store (
      store_key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await target.query(`
    CREATE TABLE IF NOT EXISTS molly_migrations (
      migration_key TEXT PRIMARY KEY,
      completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      details JSONB NOT NULL DEFAULT '{}'::jsonb
    )
  `);

  await target.query("BEGIN");
  try {
    const documents = await migrateTable(
      "molly_json_store",
      "store_key, value, updated_at",
      "INSERT INTO molly_json_store (store_key, value, updated_at) VALUES ($1, $2, $3) ON CONFLICT (store_key) DO NOTHING"
    );
    const migrations = await migrateTable(
      "molly_migrations",
      "migration_key, completed_at, details",
      "INSERT INTO molly_migrations (migration_key, completed_at, details) VALUES ($1, $2, $3) ON CONFLICT (migration_key) DO NOTHING"
    );
    await target.query("COMMIT");

    const [sourceDocs, targetDocs, sourceMigrations, targetMigrations] = await Promise.all([
      source.query("SELECT COUNT(*)::int AS count FROM molly_json_store").catch(() => ({ rows: [{ count: 0 }] })),
      target.query("SELECT COUNT(*)::int AS count FROM molly_json_store"),
      source.query("SELECT COUNT(*)::int AS count FROM molly_migrations").catch(() => ({ rows: [{ count: 0 }] })),
      target.query("SELECT COUNT(*)::int AS count FROM molly_migrations")
    ]);
    console.log("[MIGRATION] Migración finalizada sin borrar ni sobrescribir datos existentes.");
    console.log(JSON.stringify({
      documents,
      migrations,
      sourceDocuments: sourceDocs.rows[0].count,
      targetDocuments: targetDocs.rows[0].count,
      sourceMigrationRecords: sourceMigrations.rows[0].count,
      targetMigrationRecords: targetMigrations.rows[0].count
    }, null, 2));
  } catch (error) {
    await target.query("ROLLBACK");
    throw error;
  }
} catch (error) {
  console.error("[MIGRATION] Error:", error.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([source.end(), target.end()]);
}
