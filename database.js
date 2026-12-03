// =========================================================
// 🐾 MOLLY • POSTGRESQL STORAGE
// Persistent JSON document storage and safe legacy import.
// Legacy files are retained until each feature is fully migrated.
// =========================================================

import pg from "pg";
import fs from "node:fs";
import path from "node:path";

const { Pool } = pg;
let pool = null;
let ready = false;

const LEGACY_JSON_FILES = [
    "profile.json",
    "interactions.json",
    "external-interactions.json",
    "utility.json",
    "social-profiles.json",
    "updates-state.json",
    "release-notes.json",
    "economy-state.json",
    "economy-items.json",
    "economy-config.json",
    "multi-server-community.json",
    "server-tools-config.json",
    "community-config.json",
    "community-state.json",
    "tickets-state.json",
    "community-engagement.json",
    "saved-embeds.json",
    "prefix-config.json",
    "status.json",
    "embed-templates.json"
];

export function isDatabaseReady() {
    return ready;
}

export async function initializeDatabase() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        console.warn("[MOLLY][DB] DATABASE_URL no está configurada. Se mantiene el almacenamiento local.");
        return false;
    }

    if (!pool) {
        pool = new Pool({
            connectionString,
            max: 5,
            idleTimeoutMillis: 30_000,
            connectionTimeoutMillis: 10_000,
            keepAlive: true
        });

        pool.on("error", error => {
            console.error("[MOLLY][DB] Error inesperado en el pool:", error.message);
            ready = false;
        });
    }

    try {
        await pool.query("SELECT 1");
        await pool.query(`
            CREATE TABLE IF NOT EXISTS molly_json_store (
                store_key TEXT PRIMARY KEY,
                value JSONB NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `);
        await pool.query(`
            CREATE TABLE IF NOT EXISTS molly_migrations (
                migration_key TEXT PRIMARY KEY,
                completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                details JSONB NOT NULL DEFAULT '{}'::jsonb
            )
        `);
        ready = true;
        console.log("[MOLLY][DB] PostgreSQL conectado y tablas verificadas.");

        await importLegacyJsonFiles();
        return true;
    } catch (error) {
        ready = false;
        console.error("[MOLLY][DB] No se pudo inicializar PostgreSQL:", error.message);
        return false;
    }
}

// One-time, non-destructive import: never overwrites a document already in PostgreSQL.
// Local JSON files remain untouched as a rollback copy while feature modules are migrated.
export async function importLegacyJsonFiles() {
    if (!ready || !pool) return { imported: 0, skipped: 0, errors: 0 };

    const migrationKey = "legacy-json-import-v3";
    const prior = await pool.query(
        "SELECT migration_key FROM molly_migrations WHERE migration_key = $1",
        [migrationKey]
    );
    if (prior.rowCount) {
        console.log("[MOLLY][DB] Importación inicial ya completada; no se repite.");
        return { imported: 0, skipped: LEGACY_JSON_FILES.length, errors: 0, alreadyCompleted: true };
    }

    let imported = 0;
    let skipped = 0;
    let errors = 0;

    for (const filename of LEGACY_JSON_FILES) {
        const filePath = path.resolve(process.cwd(), filename);
        if (!fs.existsSync(filePath)) {
            skipped++;
            continue;
        }

        try {
            const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
            const result = await pool.query(
                `INSERT INTO molly_json_store (store_key, value, updated_at)
                 VALUES ($1, $2::jsonb, NOW())
                 ON CONFLICT (store_key) DO NOTHING`,
                [filename, JSON.stringify(parsed)]
            );
            if (result.rowCount) imported++;
            else skipped++;
        } catch (error) {
            errors++;
            console.error(`[MOLLY][DB] No se pudo importar ${filename}:`, error.message);
        }
    }

    // Do not mark this migration complete while any file failed. A later
    // restart can retry the missing documents; ON CONFLICT keeps prior data safe.
    if (errors === 0) {
        await pool.query(
            "INSERT INTO molly_migrations (migration_key, details) VALUES ($1, $2::jsonb) ON CONFLICT (migration_key) DO NOTHING",
            [migrationKey, JSON.stringify({ imported, skipped, errors, files: LEGACY_JSON_FILES })]
        );
    } else {
        console.error("[MOLLY][DB] La importación queda pendiente para reintentar los archivos fallidos.");
    }

    console.log(`[MOLLY][DB] Importación inicial: ${imported} importados, ${skipped} omitidos, ${errors} errores.`);
    return { imported, skipped, errors, completed: errors === 0 };
}

export async function getStoredJson(key, fallback = null) {
    if (!ready || !pool) return fallback;
    const result = await pool.query(
        "SELECT value FROM molly_json_store WHERE store_key = $1",
        [String(key)]
    );
    return result.rows[0]?.value ?? fallback;
}

export async function setStoredJson(key, value) {
    if (!ready || !pool) {
        throw new Error("PostgreSQL no está disponible; no se guardó el documento.");
    }
    await pool.query(
        `INSERT INTO molly_json_store (store_key, value, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (store_key)
         DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [String(key), JSON.stringify(value)]
    );
    return true;
}

export async function deleteStoredJson(key) {
    if (!ready || !pool) return false;
    const result = await pool.query(
        "DELETE FROM molly_json_store WHERE store_key = $1",
        [String(key)]
    );
    return result.rowCount > 0;
}

export async function closeDatabase() {
    if (!pool) return;
    await pool.end();
    pool = null;
    ready = false;
}

// Initialize PostgreSQL during module evaluation so feature modules that
// load their stores at startup see the database as ready before reading data.
// index.js may call initializeDatabase() again safely; the operation is idempotent.
try {
    await initializeDatabase();
} catch (error) {
    console.error("[MOLLY][DB] Inicialización temprana fallida:", error.message);
}
