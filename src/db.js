// The database. Both kinds offer query(sql, params), which returns the rows, and close().
import { mkdir } from "node:fs/promises";
import pg from "pg";
import { schema } from "./schema.js";

// With a URL, connects to PostgreSQL. Without one, runs PostgreSQL inside this process (PGlite) and keeps the data in
// `directory`, or only in memory if there is no directory either.
export function connect({ url, directory } = {}) {
  return url ? connectPostgres(url) : connectPglite(directory);
}

async function connectPostgres(url) {
  // Hosts such as Neon write sslmode=require. Ask for the full certificate check by name.
  const connectionString = url.replace(/([?&]sslmode=)(require|prefer|verify-ca)(?=&|$)/, "$1verify-full");
  const pool = new pg.Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000 });
  pool.on("error", (error) => console.error("Database connection lost:", error.message));
  await pool.query(schema);
  return {
    query: async (sql, params) => (await pool.query(sql, params)).rows,
    close: () => pool.end(),
  };
}

async function connectPglite(directory) {
  const { PGlite } = await import("@electric-sql/pglite");
  if (directory) await mkdir(directory, { recursive: true });
  const database = await PGlite.create(directory);
  await database.exec(schema);
  return {
    query: async (sql, params) => (await database.query(sql, params)).rows,
    close: () => database.close(),
  };
}
