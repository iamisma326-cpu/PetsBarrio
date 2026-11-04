import "server-only";

import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

const globalForDatabase = globalThis as typeof globalThis & {
  vetBarrioPool?: Pool;
};

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to connect VetBarrio to Neon Postgres.");
}

const pool =
  globalForDatabase.vetBarrioPool ??
  new Pool({
    connectionString,
    max: 5,
  });

if (!globalForDatabase.vetBarrioPool) {
  attachDatabasePool(pool);
  globalForDatabase.vetBarrioPool = pool;
}

export const db = drizzle(pool, { schema });
export { pool };
