import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const userProfiles = pgTable(
  "user_profiles",
  {
    userId: text("user_id").primaryKey(),
    givenNames: varchar("given_names", { length: 120 }).notNull(),
    surnames: varchar("surnames", { length: 120 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("user_profiles_given_names_not_empty", sql`char_length(btrim(${table.givenNames})) > 0`),
    check("user_profiles_surnames_not_empty", sql`char_length(btrim(${table.surnames})) > 0`),
  ],
);

export const species = pgTable("species", {
  code: varchar("code", { length: 24 }).primaryKey(),
  name: varchar("name", { length: 80 }).notNull().unique(),
});

export const vaccineCatalog = pgTable("vaccine_catalog", {
  code: varchar("code", { length: 48 }).primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  speciesCode: varchar("species_code", { length: 24 }).references(() => species.code),
  isActive: boolean("is_active").notNull().default(true),
});

export const pets = pgTable(
  "pets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id").notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    speciesCode: varchar("species_code", { length: 24 })
      .notNull()
      .references(() => species.code),
    birthDate: date("birth_date", { mode: "string" }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("pets_owner_created_idx").on(table.ownerId, table.createdAt)],
);

export const vaccinationRecords = pgTable(
  "vaccination_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "restrict" }),
    vaccineCode: varchar("vaccine_code", { length: 48 })
      .notNull()
      .references(() => vaccineCatalog.code, { onDelete: "restrict" }),
    administeredOn: date("administered_on", { mode: "string" }).notNull(),
    nextDueOn: date("next_due_on", { mode: "string" }),
    recordedByUserId: text("recorded_by_user_id").notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    notes: varchar("notes", { length: 500 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("vaccination_records_pet_date_idx").on(table.petId, table.administeredOn),
    check(
      "vaccination_next_due_after_administered",
      sql`${table.nextDueOn} IS NULL OR ${table.nextDueOn} >= ${table.administeredOn}`,
    ),
  ],
);

export const recordShareScopes = pgTable("record_share_scopes", {
  code: varchar("code", { length: 40 }).primaryKey(),
  label: varchar("label", { length: 80 }).notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
});

export const recordShareGrants = pgTable(
  "record_share_grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "restrict" }),
    createdByUserId: text("created_by_user_id").notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    recipientLabel: varchar("recipient_label", { length: 120 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    index("record_share_grants_pet_idx").on(table.petId, table.expiresAt),
    check("record_share_expires_after_created", sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);

export const recordShareGrantScopes = pgTable(
  "record_share_grant_scopes",
  {
    grantId: uuid("grant_id")
      .notNull()
      .references(() => recordShareGrants.id, { onDelete: "cascade" }),
    scopeCode: varchar("scope_code", { length: 40 })
      .notNull()
      .references(() => recordShareScopes.code, { onDelete: "restrict" }),
  },
  (table) => [primaryKey({ columns: [table.grantId, table.scopeCode] })],
);

export const recordShareAccessEvents = pgTable(
  "record_share_access_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    grantId: uuid("grant_id")
      .notNull()
      .references(() => recordShareGrants.id, { onDelete: "cascade" }),
    accessedAt: timestamp("accessed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("record_share_access_events_grant_date_idx").on(table.grantId, table.accessedAt)],
);

export const petPhotos = pgTable(
  "pet_photos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "restrict" }),
    ownerId: text("owner_id").notNull(),
    objectKey: varchar("object_key", { length: 300 }).notNull().unique(),
    contentType: varchar("content_type", { length: 40 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("pet_photos_pet_idx").on(table.petId, table.createdAt)],
);
