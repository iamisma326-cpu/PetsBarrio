import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  integer,
  index,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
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

export const lostFoundReports = pgTable(
  "lost_found_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reporterUserId: text("reporter_user_id").notNull(),
    reportType: varchar("report_type", { length: 8 }).notNull(),
    speciesCode: varchar("species_code", { length: 24 })
      .notNull()
      .references(() => species.code, { onDelete: "restrict" }),
    petName: varchar("pet_name", { length: 80 }),
    description: varchar("description", { length: 1000 }).notNull(),
    region: varchar("region", { length: 100 }).notNull(),
    district: varchar("district", { length: 100 }).notNull(),
    lastSeenOn: date("last_seen_on", { mode: "string" }).notNull(),
    status: varchar("status", { length: 12 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("lost_found_reports_active_created_idx").on(table.status, table.createdAt),
    index("lost_found_reports_type_species_idx").on(table.reportType, table.speciesCode, table.status),
    check("lost_found_report_type_valid", sql`${table.reportType} IN ('lost', 'found')`),
    check("lost_found_report_status_valid", sql`${table.status} IN ('active', 'resolved')`),
    check("lost_found_report_description_not_empty", sql`char_length(btrim(${table.description})) > 0`),
    check("lost_found_report_region_not_empty", sql`char_length(btrim(${table.region})) > 0`),
    check("lost_found_report_district_not_empty", sql`char_length(btrim(${table.district})) > 0`),
  ],
);

export const lostFoundReportPhotos = pgTable(
  "lost_found_report_photos",
  {
    reportId: uuid("report_id")
      .primaryKey()
      .references(() => lostFoundReports.id, { onDelete: "cascade" }),
    objectKey: varchar("object_key", { length: 300 }).notNull().unique(),
    contentType: varchar("content_type", { length: 40 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

export const lostFoundConversations = pgTable(
  "lost_found_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reportId: uuid("report_id")
      .notNull()
      .references(() => lostFoundReports.id, { onDelete: "cascade" }),
    requesterUserId: text("requester_user_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("lost_found_conversations_owner_updated_idx").on(table.ownerUserId, table.updatedAt),
    index("lost_found_conversations_requester_updated_idx").on(table.requesterUserId, table.updatedAt),
    check("lost_found_conversation_distinct_users", sql`${table.requesterUserId} <> ${table.ownerUserId}`),
    unique("lost_found_conversation_report_requester_unique").on(table.reportId, table.requesterUserId),
  ],
);

export const lostFoundMessages = pgTable(
  "lost_found_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => lostFoundConversations.id, { onDelete: "cascade" }),
    senderUserId: text("sender_user_id").notNull(),
    body: varchar("body", { length: 1000 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true }),
  },
  (table) => [
    index("lost_found_messages_conversation_created_idx").on(table.conversationId, table.createdAt),
    check("lost_found_message_body_not_empty", sql`char_length(btrim(${table.body})) > 0`),
  ],
);

export const species = pgTable("species", {
  code: varchar("code", { length: 24 }).primaryKey(),
  name: varchar("name", { length: 80 }).notNull().unique(),
});

export const petBreeds = pgTable(
  "pet_breeds",
  {
    code: varchar("code", { length: 48 }).primaryKey(),
    speciesCode: varchar("species_code", { length: 24 })
      .notNull()
      .references(() => species.code, { onDelete: "restrict" }),
    name: varchar("name", { length: 100 }).notNull(),
  },
  (table) => [
    unique("pet_breeds_code_species_unique").on(table.code, table.speciesCode),
    unique("pet_breeds_species_name_unique").on(table.speciesCode, table.name),
  ],
);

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
    breedCode: varchar("breed_code", { length: 48 }),
    birthDate: date("birth_date", { mode: "string" }),
    birthYear: integer("birth_year"),
    weightKg: numeric("weight_kg", { precision: 5, scale: 2 }),
    allergies: varchar("allergies", { length: 500 }),
    medicalConditions: varchar("medical_conditions", { length: 500 }),
    notes: varchar("notes", { length: 500 }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("pets_owner_created_idx").on(table.ownerId, table.createdAt),
    foreignKey({
      name: "pets_breed_species_fk",
      columns: [table.breedCode, table.speciesCode],
      foreignColumns: [petBreeds.code, petBreeds.speciesCode],
    }),
    check("pets_birth_details_exclusive", sql`${table.birthDate} IS NULL OR ${table.birthYear} IS NULL`),
    check("pets_birth_year_valid", sql`${table.birthYear} IS NULL OR ${table.birthYear} BETWEEN 1900 AND 2100`),
    check("pets_weight_kg_valid", sql`${table.weightKg} IS NULL OR (${table.weightKg} > 0 AND ${table.weightKg} <= 200)`),
    check("pets_allergies_not_blank", sql`${table.allergies} IS NULL OR char_length(btrim(${table.allergies})) > 0`),
    check(
      "pets_medical_conditions_not_blank",
      sql`${table.medicalConditions} IS NULL OR char_length(btrim(${table.medicalConditions})) > 0`,
    ),
    check("pets_notes_not_blank", sql`${table.notes} IS NULL OR char_length(btrim(${table.notes})) > 0`),
  ],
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
    isPrimary: boolean("is_primary").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("pet_photos_pet_idx").on(table.petId, table.createdAt),
    uniqueIndex("pet_photos_primary_per_pet_unique")
      .on(table.petId)
      .where(sql`${table.isPrimary} = true`),
  ],
);
