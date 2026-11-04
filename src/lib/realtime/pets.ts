import "server-only";

import { createRealtime, rawSql } from "@neon/realtime/server";

import { pool } from "@/db/client";

export type LivePet = {
  id: string;
  name: string;
  species_code: string;
  species_name: string;
  breed_name: string | null;
  birth_date: string | null;
  birth_year: number | null;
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
  SELECT pets.id::text AS id, pets.name, pets.species_code,
         species.name AS species_name,
         pet_breeds.name AS breed_name, pets.birth_date::text AS birth_date,
         pets.birth_year, pets.created_at::text AS created_at
  FROM pets
  INNER JOIN species ON species.code = pets.species_code
  LEFT JOIN pet_breeds ON pet_breeds.code = pets.breed_code
  WHERE pets.owner_id = $1 AND pets.archived_at IS NULL
  ORDER BY pets.created_at DESC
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
