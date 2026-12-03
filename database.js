// =========================================================
// 🐾 MOLLY • POSTGRESQL STORAGE
// Persistent JSON document storage for Render PostgreSQL.
// Existing feature modules will be migrated to this adapter in stages.
// =========================================================

import pg from "pg";

const { Pool } = pg;
let pool = null;
let ready = false;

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
        ready = true;
        console.log("[MOLLY][DB] PostgreSQL conectado y tabla molly_json_store verificada.");
        return true;
    } catch (error) {
        ready = false;
        console.error("[MOLLY][DB] No se pudo conectar a PostgreSQL:", error.message);
        return false;
    }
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
