import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { recordShareScopes, species, vaccineCatalog } from "./schema";

config({ path: ".env.local" });

const connectionString = process.env.DATABASE_URL_UNPOOLED;
if (!connectionString) {
  throw new Error("DATABASE_URL_UNPOOLED is required to seed the development database.");
}

const pool = new Pool({ connectionString, max: 1 });
const db = drizzle(pool);

async function main() {
  try {
    await db
      .insert(species)
      .values([
        { code: "dog", name: "Perro" },
        { code: "cat", name: "Gato" },
        { code: "other", name: "Otra especie" },
      ])
      .onConflictDoNothing();

    await db
      .insert(vaccineCatalog)
      .values([
        { code: "rabies", name: "Antirrábica", speciesCode: null },
        { code: "core_dog", name: "Vacuna múltiple canina", speciesCode: "dog" },
        { code: "core_cat", name: "Vacuna múltiple felina", speciesCode: "cat" },
      ])
      .onConflictDoNothing();

    await db
      .insert(recordShareScopes)
      .values([
        { code: "profile", label: "Datos básicos" },
        { code: "vaccinations", label: "Vacunas" },
      ])
      .onConflictDoNothing();
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error("Failed to seed the development database.", error);
  process.exitCode = 1;
});
