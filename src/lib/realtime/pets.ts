import "server-only";

import { createRealtime, rawSql } from "@neon/realtime/server";

import { pool } from "@/db/client";

export type LivePet = {
  id: string;
  name: string;
  species_code: string;
  created_at: string;
};

const databaseUrl = process.env.DATABASE_URL;
const realtimeSecret = process.env.NEON_REALTIME_SECRET;

if (!databaseUrl || !realtimeSecret) {
  throw new Error("DATABASE_URL and NEON_REALTIME_SECRET are required for Neon Realtime.");
}

const databaseName = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
const realtime = createRealtime({ secret: realtimeSecret, db: databaseName });

const petsSql = `
  SELECT id::text AS id, name, species_code, created_at::text AS created_at
  FROM pets
  WHERE owner_id = $1 AND archived_at IS NULL
  ORDER BY created_at DESC
  LIMIT 100
`;

export function createPetsLiveQuery(ownerId: string) {
  return rawSql<LivePet>(petsSql, [ownerId]);
}

export async function loadLivePets(ownerId: string) {
  const query = createPetsLiveQuery(ownerId);
  const [rows, sealedQuery] = await Promise.all([
    pool.query<LivePet>(petsSql, [ownerId]),
    realtime.seal({ query }),
  ]);

  return { initialData: rows.rows, sealedQuery };
}

export async function sealPetsLiveQuery(ownerId: string) {
  return realtime.seal({ query: createPetsLiveQuery(ownerId) });
}
