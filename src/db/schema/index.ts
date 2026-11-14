import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  integer,
  index,
  jsonb,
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

export const people = pgTable(
  "people",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    givenNames: varchar("given_names", { length: 120 }).notNull(),
    paternalSurname: varchar("paternal_surname", { length: 60 }).notNull(),
    maternalSurname: varchar("maternal_surname", { length: 60 }).notNull(),
    title: varchar("title", { length: 12 }),
    documentType: varchar("document_type", { length: 12 }),
    documentNumber: varchar("document_number", { length: 16 }),
    birthDate: date("birth_date", { mode: "string" }),
    // Columna GENERATED en Postgres: se calcula en la base, no se escribe.
    // Se declara aquí solo para poder leerla y consultarla desde Drizzle.
    fullNameNormalized: varchar("full_name_normalized", { length: 260 })
      .generatedAlwaysAs(
        sql`lower(public.immutable_unaccent(btrim("given_names" || ' ' || "paternal_surname" || ' ' || "maternal_surname")))`,
      )
      .notNull(),
    needsReview: boolean("needs_review").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("people_given_names_not_blank", sql`char_length(btrim(${table.givenNames})) > 0`),
    check(
      "people_paternal_surname_not_blank",
      sql`char_length(btrim(${table.paternalSurname})) > 0`,
    ),
    check(
      "people_maternal_surname_not_blank",
      sql`char_length(btrim(${table.maternalSurname})) > 0`,
    ),
    check(
      "people_document_type_valid",
      sql`${table.documentType} IS NULL OR ${table.documentType} IN ('dni', 'ce', 'pasaporte', 'ruc')`,
    ),
    check(
      "people_document_number_format",
      sql`${table.documentNumber} IS NULL OR ${table.documentNumber} ~ '^[0-9A-Za-z]{6,16}$'`,
    ),
    check(
      "people_document_pair_consistent",
      sql`(${table.documentType} IS NULL) = (${table.documentNumber} IS NULL)`,
    ),
    check(
      "people_dni_length",
      sql`${table.documentType} IS DISTINCT FROM 'dni' OR ${table.documentNumber} ~ '^[0-9]{8}$'`,
    ),
    check(
      "people_ruc_length",
      sql`${table.documentType} IS DISTINCT FROM 'ruc' OR ${table.documentNumber} ~ '^[0-9]{11}$'`,
    ),
    index("people_surnames_idx").on(
      table.paternalSurname,
      table.maternalSurname,
      table.givenNames,
    ),
  ],
);

export const userProfiles = pgTable(
  "user_profiles",
  {
    userId: text("user_id").primaryKey(),
    // Legacy: se conservan durante la migracion a `people`. La fuente de
    // verdad de nombres y apellidos es `people` via `personId`.
    givenNames: varchar("given_names", { length: 120 }).notNull(),
    surnames: varchar("surnames", { length: 120 }).notNull(),
    personId: uuid("person_id"),
    /**
     * Administrador de la plataforma (dueño del SaaS).
     *
     * Se materializa aquí al guardar el perfil, leyendo `platform_admins` por
     * email: así se puede pre-autorizar un correo antes de que la persona se
     * registre, que es lo que hace falta cuando el admin todavía no tiene
     * cuenta.
     */
    isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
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
    /**
     * Tutor con cuenta en VetBarrio. Nullable desde que una clínica puede
     * registrar una mascota para un tutor que aún no se ha registrado.
     * En ese caso el responsable está en `clinicOwnerId`.
     */
    ownerId: text("owner_id"),
    clinicOwnerId: uuid("clinic_owner_id"),
    name: varchar("name", { length: 80 }).notNull(),
    speciesCode: varchar("species_code", { length: 24 })
      .notNull()
      .references(() => species.code),
    breedCode: varchar("breed_code", { length: 48 }),
    birthDate: date("birth_date", { mode: "string" }),
    birthYear: integer("birth_year"),
    weightKg: numeric("weight_kg", { precision: 5, scale: 2 }),
    // Sexo y esterilización se piden en cualquier historia clínica; en texto
    // libre no se pueden filtrar ni contar.
    sexCode: varchar("sex_code", { length: 10 }),
    neutered: boolean("neutered"),
    microchip: varchar("microchip", { length: 40 }),
    color: varchar("color", { length: 60 }),
    /**
     * active / inactive / deceased.
     *
     * `archivedAt` no distingue "se mudó" de "murió": son dos cosas con
     * consecuencias distintas y meterlas en el mismo campo obliga a leer las
     * notas para saber qué pasó.
     */
    lifeStatus: varchar("life_status", { length: 12 }).notNull().default("active"),
    /** Código legible que se dicta en el mostrador: HC-000123. */
    recordCode: varchar("record_code", { length: 20 }),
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
    // El microchip es único cuando existe: dos mascotas con el mismo número es
    // siempre un error de tecleo, y detectarlo después cuesta una búsqueda.
    uniqueIndex("pets_microchip_unique")
      .on(table.microchip)
      .where(sql`${table.microchip} IS NOT NULL`),
    check(
      "pets_sex_valid",
      sql`${table.sexCode} IS NULL OR ${table.sexCode} IN ('male', 'female', 'unknown')`,
    ),
    check(
      "pets_life_status_valid",
      sql`${table.lifeStatus} IN ('active', 'inactive', 'deceased')`,
    ),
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
    /**
     * Clínica que aplicó la vacuna.
     *
     * Nula cuando el registro lo creó el propio tutor desde su pasaporte:
     * ahí no hay clínica de por medio. Una vacuna puesta en la consulta sí
     * lleva clínica, para que el historial de la ficha distinga lo que hizo
     * este establecimiento de lo que el dueño reportó por su cuenta.
     */
    clinicId: uuid("clinic_id").references(() => clinics.id, { onDelete: "set null" }),
    /** Miembro del personal que la registró, si vino de una clínica. */
    recordedByMemberId: uuid("recorded_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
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
    index("vaccination_records_clinic_idx").on(table.clinicId, table.administeredOn),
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

/* ------------------------------------------------------------------ */
/* Módulo Clínica                                                      */
/* ------------------------------------------------------------------ */

export const clinics = pgTable(
  "clinics",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 80 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    legalName: varchar("legal_name", { length: 160 }),
    ruc: varchar("ruc", { length: 11 }),
    phone: varchar("phone", { length: 30 }),
    email: varchar("email", { length: 160 }),
    address: varchar("address", { length: 240 }),
    district: varchar("district", { length: 100 }),
    // Provincia y departamento completan el ubigeo que piden los comprobantes;
    // `city` solo no basta para emitirlos.
    province: varchar("province", { length: 80 }),
    department: varchar("department", { length: 80 }),
    openingHours: varchar("opening_hours", { length: 200 }),
    city: varchar("city", { length: 100 }).notNull().default("Lima"),
    description: varchar("description", { length: 600 }),
    logoObjectKey: varchar("logo_object_key", { length: 300 }),
    isPublished: boolean("is_published").notNull().default(false),
    acceptedWalkIns: boolean("accepted_walk_ins").notNull().default(true),
    /**
     * Jaulas disponibles para el hotel.
     *
     * 0 significa "no configurado" y no se avisa de excesos: una clínica que
     * no dijo cuántas jaulas tiene no debe ver un error inventado. Se guarda
     * en la clínica y no en una tabla de jaulas porque aquí no se asigna una
     * jaula concreta a cada perro, solo se cuenta cuántos caben a la vez.
     */
    hotelCages: integer("hotel_cages").notNull().default(0),
    /**
     * Estado comercial de la clínica en el SaaS.
     *
     * `pending`  — solicitó acceso y espera aprobación: no puede operar.
     * `active`   — cliente con acceso.
     * `suspended`— dejó de pagar o se cerró: conserva datos, no opera.
     *
     * El default es `active` para que la demo y cualquier fila previa a la
     * migración sigan funcionando; las altas nuevas nacen en `pending`.
     */
    status: varchar("status", { length: 16 }).notNull().default("active"),
    /** Plan contratado, si lo tiene. Texto libre: los planes cambian de nombre. */
    plan: varchar("plan", { length: 32 }),
    /** Cuándo se aprobó la solicitud que la originó. */
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("clinics_published_city_idx").on(table.isPublished, table.city),
    check("clinics_slug_not_blank", sql`char_length(btrim(${table.slug})) > 0`),
    check("clinics_name_not_blank", sql`char_length(btrim(${table.name})) > 0`),
    check("clinics_hotel_cages_valid", sql`${table.hotelCages} >= 0`),
    check(
      "clinics_status_valid",
      sql`${table.status} IN ('pending', 'active', 'suspended')`,
    ),
    index("clinics_status_idx").on(table.status, table.createdAt),
  ],
);

export const clinicMembers = pgTable(
  "clinic_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    role: varchar("role", { length: 16 }).notNull(),
    displayName: varchar("display_name", { length: 120 }).notNull(),
    // Fuente de verdad del nombre. `displayName` queda como legacy hasta que
    // todas las pantallas lean de `people` (paso 2 de la normalizacion).
    personId: uuid("person_id"),
    licenseNumber: varchar("license_number", { length: 40 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("clinic_members_clinic_user_unique").on(table.clinicId, table.userId),
    index("clinic_members_user_idx").on(table.userId, table.isActive),
    check("clinic_members_role_valid", sql`${table.role} IN ('owner', 'vet', 'assistant', 'reception')`),
    check("clinic_members_display_name_not_blank", sql`char_length(btrim(${table.displayName})) > 0`),
  ],
);

export const clinicOwners = pgTable(
  "clinic_owners",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    // Identidad normalizada del tutor: nombres y apellidos separados.
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "restrict" }),
    // Cuenta de VetBarrio cuando el tutor ya se registró.
    linkedUserId: text("linked_user_id"),
    phoneCountryCode: varchar("phone_country_code", { length: 4 }).notNull().default("51"),
    phoneNational: varchar("phone_national", { length: 15 }),
    phoneKind: varchar("phone_kind", { length: 10 }),
    email: varchar("email", { length: 160 }),
    address: varchar("address", { length: 240 }),
    district: varchar("district", { length: 100 }),
    city: varchar("city", { length: 100 }),
    notes: varchar("notes", { length: 600 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "clinic_owners_phone_national_format",
      sql`${table.phoneNational} IS NULL OR ${table.phoneNational} ~ '^[0-9]{6,15}$'`,
    ),
    check(
      "clinic_owners_phone_kind_valid",
      sql`${table.phoneKind} IS NULL OR ${table.phoneKind} IN ('mobile', 'landline', 'whatsapp')`,
    ),
    uniqueIndex("clinic_owners_phone_unique")
      .on(table.clinicId, table.phoneNational)
      .where(sql`${table.phoneNational} IS NOT NULL`),
    index("clinic_owners_person_idx").on(table.clinicId, table.personId),
  ],
);

export const clinicPatients = pgTable(
  "clinic_patients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "restrict" }),
    primaryVetMemberId: uuid("primary_vet_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    /** Tutor de clínica cuando la mascota no tiene cuenta de VetBarrio. */
    clinicOwnerId: uuid("clinic_owner_id"),
    fileNumber: varchar("file_number", { length: 24 }),
    chronicNotes: varchar("chronic_notes", { length: 1000 }),
    status: varchar("status", { length: 16 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("clinic_patients_clinic_pet_unique").on(table.clinicId, table.petId),
    index("clinic_patients_clinic_status_idx").on(table.clinicId, table.status),
    check("clinic_patients_status_valid", sql`${table.status} IN ('active', 'inactive')`),
  ],
);

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id").references(() => pets.id, { onDelete: "set null" }),
    clientUserId: text("client_user_id"),
    assignedMemberId: uuid("assigned_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    serviceType: varchar("service_type", { length: 40 }).notNull(),
    reason: varchar("reason", { length: 400 }),
    ownerNotes: varchar("owner_notes", { length: 600 }),
    clinicNotes: varchar("clinic_notes", { length: 600 }),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    durationMinutes: integer("duration_minutes").notNull().default(30),
    status: varchar("status", { length: 20 }).notNull().default("requested"),
    /**
     * Momento en que el paciente llegó a la clínica.
     *
     * No es un `status` nuevo a propósito: `status` describe el ciclo de la
     * cita (pedida, confirmada, atendida), y "está en la sala" es otra cosa
     * que ocurre dentro de ese ciclo. Mezclarlos obligaría a reescribir
     * todas las transiciones existentes.
     */
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    /** Cuando el veterinario empezó la atención. */
    startedAt: timestamp("started_at", { withTimezone: true }),
    requestedByUserId: text("requested_by_user_id").notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: varchar("cancel_reason", { length: 300 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("appointments_clinic_scheduled_idx").on(table.clinicId, table.scheduledFor),
    index("appointments_clinic_waiting_idx").on(table.clinicId, table.checkedInAt),
    index("appointments_client_scheduled_idx").on(table.clientUserId, table.scheduledFor),
    check(
      "appointments_status_valid",
      sql`${table.status} IN ('requested', 'confirmed', 'completed', 'cancelled', 'no_show')`,
    ),
    check(
      "appointments_service_type_valid",
      sql`${table.serviceType} IN ('consulta', 'vacunacion', 'desparasitacion', 'cirugia', 'estetica', 'control', 'otro')`,
    ),
    check("appointments_duration_valid", sql`${table.durationMinutes} BETWEEN 10 AND 240`),
    check("appointments_has_party", sql`${table.petId} IS NOT NULL OR ${table.clientUserId} IS NOT NULL`),
  ],
);

export const clinicalAttachments = pgTable(
  "clinical_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    // Opcional: el PDF del laboratorio puede llegar sin una consulta detrás.
    // Los adjuntos que sí nacen de una atención la siguen guardando, y el
    // borrado en cascada de la atención se mantiene.
    clinicalEntryId: uuid("clinical_entry_id").references(() => clinicalEntries.id, {
      onDelete: "cascade",
    }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    // Llave en Neon Object Storage; el archivo no vive en la base.
    objectKey: varchar("object_key", { length: 400 }).notNull(),
    fileName: varchar("file_name", { length: 200 }).notNull(),
    mimeType: varchar("mime_type", { length: 120 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    kind: varchar("kind", { length: 24 }).notNull().default("otro"),
    caption: varchar("caption", { length: 400 }),
    uploadedByMemberId: uuid("uploaded_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    // Borrado lógico: un adjunto clínico se conserva para trazabilidad.
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedByMemberId: uuid("deleted_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("clinical_attachments_kind_valid", sql`${table.kind} IN ('radiografia', 'analisis', 'foto', 'otro')`),
    check("clinical_attachments_size_positive", sql`${table.sizeBytes} > 0`),
    check("clinical_attachments_size_limit", sql`${table.sizeBytes} <= 10485760`),
    uniqueIndex("clinical_attachments_object_key_unique").on(table.objectKey),
    index("clinical_attachments_entry_idx").on(table.clinicalEntryId, table.createdAt),
    index("clinical_attachments_pet_idx").on(table.clinicId, table.petId),
  ],
);

export const prescriptions = pgTable(
  "prescriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    // Una receta siempre cuelga de una atención: no existe receta sin consulta.
    clinicalEntryId: uuid("clinical_entry_id")
      .notNull()
      .references(() => clinicalEntries.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "restrict" }),
    prescribedByMemberId: uuid("prescribed_by_member_id")
      .notNull()
      .references(() => clinicMembers.id, { onDelete: "restrict" }),
    instructions: varchar("instructions", { length: 1000 }),
    validUntil: date("valid_until", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("prescriptions_pet_idx").on(table.clinicId, table.petId, table.createdAt),
    index("prescriptions_entry_idx").on(table.clinicalEntryId),
  ],
);

/**
 * Internamiento hospitalario.
 *
 * Un paciente internado no se atiende en una sola consulta: se le toman
 * constantes varias veces al día, se le ponen fluidos que duran horas y cada
 * día evoluciona. Guardar eso en el texto libre de una atención perdería la
 * serie temporal, que es justo lo que permite ver si mejora.
 */
export const internamientos = pgTable(
  "internamientos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    clinicalEntryId: uuid("clinical_entry_id").references(() => clinicalEntries.id, {
      onDelete: "set null",
    }),
    responsableMemberId: uuid("responsable_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    motivoIngreso: varchar("motivo_ingreso", { length: 400 }).notNull(),
    diagnosticoIngreso: varchar("diagnostico_ingreso", { length: 600 }),
    // Jaula, corral o número de box. Sirve para saber dónde está el paciente
    // sin tener que preguntar en el turno.
    ubicacion: varchar("ubicacion", { length: 120 }),
    estado: varchar("estado", { length: 20 }).notNull().default("activo"),
    ingresadoAt: timestamp("ingresado_at", { withTimezone: true }).notNull(),
    altaAt: timestamp("alta_at", { withTimezone: true }),
    notas: varchar("notas", { length: 2000 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("internamientos_clinic_estado_idx").on(table.clinicId, table.estado, table.ingresadoAt),
    index("internamientos_pet_idx").on(table.clinicId, table.petId, table.ingresadoAt),
    check(
      "internamientos_estado_valid",
      sql`${table.estado} IN ('activo', 'alta', 'fallecido', 'cancelado')`,
    ),
    // Un internamiento sin alta no puede tener fecha de alta y viceversa: si
    // no coinciden, el estado quedó sin actualizar.
    check(
      "internamientos_alta_coherente",
      sql`(${table.altaAt} IS NOT NULL) = (${table.estado} IN ('alta', 'fallecido'))`,
    ),
  ],
);

/** Constantes vitales tomadas durante el internamiento, en serie temporal. */
export const internamientoEvoluciones = pgTable(
  "internamiento_evoluciones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    internamientoId: uuid("internamiento_id")
      .notNull()
      .references(() => internamientos.id, { onDelete: "cascade" }),
    registradoAt: timestamp("registrado_at", { withTimezone: true }).notNull().defaultNow(),
    pesoKg: numeric("peso_kg", { precision: 5, scale: 2 }),
    temperaturaC: numeric("temperatura_c", { precision: 4, scale: 1 }),
    fcLpm: integer("fc_lpm"),
    frRpm: integer("fr_rpm"),
    // Presión arterial sistólica y diastólica. La media se calcula, no se
    // guarda, para que no pueda contradecir a las otras dos.
    pas: integer("pas"),
    pad: integer("pad"),
    // Tiempo de llenado capilar: el signo más rápido de shock o
    // deshidratación.
    tllcSegundos: numeric("tllc_segundos", { precision: 4, scale: 1 }),
    deshidratacionPct: numeric("deshidratacion_pct", { precision: 4, scale: 1 }),
    evolucion: varchar("evolucion", { length: 2000 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("internamiento_evoluciones_idx").on(table.internamientoId, table.registradoAt),
  ],
);

/** Fluidoterapia aplicada al paciente internado. */
export const internamientoFluidos = pgTable(
  "internamiento_fluidos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    internamientoId: uuid("internamiento_id")
      .notNull()
      .references(() => internamientos.id, { onDelete: "cascade" }),
    registradoAt: timestamp("registrado_at", { withTimezone: true }).notNull().defaultNow(),
    solucion: varchar("solucion", { length: 160 }).notNull(),
    // Cristaloide o coloide: cambia cuánto volumen se puede pasar y cuánto
    // tarda en salir del vaso.
    tipo: varchar("tipo", { length: 20 }).notNull().default("cristaloide"),
    via: varchar("via", { length: 20 }).notNull().default("iv_periferica"),
    volumenMl: integer("volumen_ml"),
    goteoGttMin: integer("goteo_gtt_min"),
    duracionHoras: numeric("duracion_horas", { precision: 5, scale: 1 }),
    aditivos: varchar("aditivos", { length: 400 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("internamiento_fluidos_idx").on(table.internamientoId, table.registradoAt),
    check(
      "internamiento_fluidos_tipo_valid",
      sql`${table.tipo} IN ('cristaloide', 'coloide', 'mantenimiento', 'otro')`,
    ),
    check(
      "internamiento_fluidos_via_valid",
      sql`${table.via} IN ('iv_periferica', 'iv_central', 'intraosea', 'oral')`,
    ),
  ],
);

/** Signos clínicos observados: heces, orina, vómito, mucosas, consumo. */
export const internamientoSignos = pgTable(
  "internamiento_signos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    internamientoId: uuid("internamiento_id")
      .notNull()
      .references(() => internamientos.id, { onDelete: "cascade" }),
    registradoAt: timestamp("registrado_at", { withTimezone: true }).notNull().defaultNow(),
    mucosas: varchar("mucosas", { length: 20 }),
    heces: varchar("heces", { length: 20 }),
    // Escala de Bristol (1-7): describe la consistencia de las heces sin
    // depender de adjetivos que cada uno interpreta distinto.
    bristol: integer("bristol"),
    vomito: integer("vomito"),
    diarrea: integer("diarrea"),
    orinaMl: integer("orina_ml"),
    agua: varchar("agua", { length: 12 }),
    alimento: varchar("alimento", { length: 12 }),
    glucemiaMgDl: integer("glucemia_mg_dl"),
    notas: varchar("notas", { length: 600 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("internamiento_signos_idx").on(table.internamientoId, table.registradoAt),
    check(
      "internamiento_signos_mucosas_valid",
      sql`${table.mucosas} IS NULL OR ${table.mucosas} IN ('rosadas', 'rosadas_palidas', 'palidas', 'cianoticas', 'ictericas', 'congestionadas', 'hemorragicas')`,
    ),
    check(
      "internamiento_signos_heces_valid",
      sql`${table.heces} IS NULL OR ${table.heces} IN ('normal', 'pastosa', 'diarrea', 'hemorragica', 'melena', 'ausente')`,
    ),
    check(
      "internamiento_signos_bristol_valid",
      sql`${table.bristol} IS NULL OR ${table.bristol} BETWEEN 1 AND 7`,
    ),
    check(
      "internamiento_signos_consumo_valid",
      sql`(${table.agua} IS NULL OR ${table.agua} IN ('ausente', 'poco', 'normal', 'abundante')) AND (${table.alimento} IS NULL OR ${table.alimento} IN ('ausente', 'poco', 'normal', 'abundante'))`,
    ),
  ],
);

/**
 * Pedido de laboratorio.
 *
 * Un pedido agrupa varios exámenes que salen juntos: en la práctica el
 * veterinario pide "hemograma + bioquímica" en el mismo envío y espera un solo
 * resultado.
 */
// ── Proveedores y compras ────────────────────────────────────────────────

/**
 * Proveedor de insumos.
 *
 * El inventario no cuadra sin esto: hoy el stock entra sin saber a quién se le
 * compró ni a qué costo, así que no se puede calcular margen ni reclamar una
 * factura.
 */
export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    ruc: varchar("ruc", { length: 11 }),
    phone: varchar("phone", { length: 30 }),
    email: varchar("email", { length: 160 }),
    address: varchar("address", { length: 300 }),
    notes: varchar("notes", { length: 500 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("suppliers_clinic_idx").on(table.clinicId, table.name),
    check("suppliers_name_valid", sql`length(btrim(${table.name})) >= 2`),
  ],
);

/** Compra a proveedor: el documento que respalda el ingreso de stock. */
export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    documentType: varchar("document_type", { length: 16 }).notNull().default("boleta"),
    documentNumber: varchar("document_number", { length: 40 }),
    purchasedOn: date("purchased_on", { mode: "string" }).notNull(),
    totalCents: integer("total_cents").notNull().default(0),
    notes: varchar("notes", { length: 500 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("purchases_clinic_day_idx").on(table.clinicId, table.purchasedOn),
    check(
      "purchases_document_type_valid",
      sql`${table.documentType} IN ('boleta', 'factura', 'nota_venta', 'otro')`,
    ),
    check("purchases_total_valid", sql`${table.totalCents} >= 0`),
  ],
);

export const purchaseLines = pgTable(
  "purchase_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => clinicProducts.id, { onDelete: "set null" }),
    description: varchar("description", { length: 200 }).notNull(),
    quantity: numeric("quantity", { precision: 10, scale: 2 }).notNull(),
    unitCostCents: integer("unit_cost_cents").notNull(),
    batchCode: varchar("batch_code", { length: 60 }),
    expiresOn: date("expires_on", { mode: "string" }),
  },
  (table) => [
    index("purchase_lines_purchase_idx").on(table.purchaseId),
    check("purchase_lines_quantity_valid", sql`${table.quantity} > 0`),
    check("purchase_lines_cost_valid", sql`${table.unitCostCents} >= 0`),
  ],
);

// ── Cotizaciones ─────────────────────────────────────────────────────────

/**
 * Cotización (precuenta).
 *
 * No es una boleta sin pagar: no descuenta stock, no tiene número de
 * comprobante y caduca. Meterla en `invoices` obligaría a filtrar cada
 * consulta de caja y a limpiar restos que nunca se cobraron.
 */
export const quotes = pgTable(
  "quotes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id").references(() => pets.id, { onDelete: "set null" }),
    ownerName: varchar("owner_name", { length: 160 }),
    ownerPhone: varchar("owner_phone", { length: 30 }),
    title: varchar("title", { length: 200 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("borrador"),
    validUntil: date("valid_until", { mode: "string" }),
    notes: varchar("notes", { length: 1000 }),
    convertedInvoiceId: uuid("converted_invoice_id"),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("quotes_clinic_idx").on(table.clinicId, table.status, table.createdAt),
    check(
      "quotes_status_valid",
      sql`${table.status} IN ('borrador', 'enviada', 'aceptada', 'rechazada', 'vencida', 'convertida')`,
    ),
    check("quotes_title_valid", sql`length(btrim(${table.title})) >= 2`),
  ],
);

export const quoteLines = pgTable(
  "quote_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    quoteId: uuid("quote_id")
      .notNull()
      .references(() => quotes.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    description: varchar("description", { length: 200 }).notNull(),
    quantity: numeric("quantity", { precision: 10, scale: 2 }).notNull().default("1"),
    unitPriceCents: integer("unit_price_cents").notNull().default(0),
    serviceId: uuid("service_id").references(() => clinicServices.id, { onDelete: "set null" }),
    productId: uuid("product_id").references(() => clinicProducts.id, { onDelete: "set null" }),
  },
  (table) => [
    index("quote_lines_quote_idx").on(table.quoteId, table.position),
    check("quote_lines_quantity_valid", sql`${table.quantity} > 0`),
    check("quote_lines_price_valid", sql`${table.unitPriceCents} >= 0`),
  ],
);

// ── Grooming y hotel ─────────────────────────────────────────────────────

/**
 * Estancia de grooming o hotel.
 *
 * Comparten tabla porque el flujo es el mismo (entra, se atiende, se cobra) y
 * lo único que cambia es la duración y qué se registra durante la estancia.
 */
export const stays = pgTable(
  "stays",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 16 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("pendiente"),
    serviceId: uuid("service_id").references(() => clinicServices.id, { onDelete: "set null" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    priceCents: integer("price_cents").notNull().default(0),
    assignedMemberId: uuid("assigned_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    // Texto libre porque el catálogo real es enorme y cada clínica lo escribe a
    // su manera.
    specifications: varchar("specifications", { length: 1000 }),
    notes: varchar("notes", { length: 1000 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("stays_clinic_day_idx").on(table.clinicId, table.kind, table.startsAt),
    check("stays_kind_valid", sql`${table.kind} IN ('grooming', 'hotel')`),
    check(
      "stays_status_valid",
      sql`${table.status} IN ('pendiente', 'en_proceso', 'completado', 'cancelado')`,
    ),
    check("stays_price_valid", sql`${table.priceCents} >= 0`),
    // Un servicio terminado sin hora de fin no permite saber cuánto duró ni
    // cuándo se puede entregar al paciente.
    check(
      "stays_finish_coherent",
      sql`${table.status} <> 'completado' OR ${table.endsAt} IS NOT NULL`,
    ),
  ],
);

/** Diario de la estancia: notas y fotos del avance. */
export const stayEntries = pgTable(
  "stay_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    stayId: uuid("stay_id")
      .notNull()
      .references(() => stays.id, { onDelete: "cascade" }),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
    body: varchar("body", { length: 1000 }).notNull(),
    photoUrl: varchar("photo_url", { length: 600 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("stay_entries_stay_idx").on(table.stayId, table.registeredAt),
    check("stay_entries_body_valid", sql`length(btrim(${table.body})) >= 2`),
  ],
);

// ── Descuentos ───────────────────────────────────────────────────────────

/**
 * Descuento con código y vigencia.
 *
 * Sin código y vigencia no se pueden aplicar descuentos sin que alguien los
 * invente en caja. El tope de usos evita que una promo se agote en un día.
 */
export const discounts = pgTable(
  "discounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 40 }).notNull(),
    label: varchar("label", { length: 160 }).notNull(),
    kind: varchar("kind", { length: 12 }).notNull(),
    // Porcentaje en puntos base (1000 = 10%) o monto fijo en céntimos. Se
    // guardan en la misma columna porque nunca se usan las dos a la vez.
    value: integer("value").notNull(),
    scope: varchar("scope", { length: 16 }).notNull().default("todo"),
    validFrom: date("valid_from", { mode: "string" }),
    validUntil: date("valid_until", { mode: "string" }),
    maxUses: integer("max_uses"),
    usedCount: integer("used_count").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("discounts_code_unique").on(table.clinicId, table.code),
    check("discounts_kind_valid", sql`${table.kind} IN ('porcentaje', 'monto')`),
    check("discounts_value_valid", sql`${table.value} > 0`),
    // Un porcentaje mayor a 100% devolvería dinero en vez de cobrar menos.
    check("discounts_percent_valid", sql`${table.kind} <> 'porcentaje' OR ${table.value} <= 10000`),
    check("discounts_scope_valid", sql`${table.scope} IN ('todo', 'servicios', 'productos')`),
    check(
      "discounts_uses_valid",
      sql`${table.maxUses} IS NULL OR (${table.maxUses} > 0 AND ${table.usedCount} <= ${table.maxUses})`,
    ),
    check(
      "discounts_dates_valid",
      sql`${table.validFrom} IS NULL OR ${table.validUntil} IS NULL OR ${table.validFrom} <= ${table.validUntil}`,
    ),
  ],
);

// ── Campañas de WhatsApp ─────────────────────────────────────────────────

/**
 * Campaña de mensajes.
 *
 * Enviar a 400 tutores de golpe no se hace en una petición HTTP: se encola y se
 * procesa por tandas. El estado por destinatario es lo que permite saber a
 * quién le llegó y reintentar solo lo que falló.
 */
export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    message: varchar("message", { length: 1000 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("borrador"),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("campaigns_clinic_idx").on(table.clinicId, table.createdAt),
    check(
      "campaigns_status_valid",
      sql`${table.status} IN ('borrador', 'en_curso', 'pausada', 'terminada', 'cancelada')`,
    ),
    check("campaigns_message_valid", sql`length(btrim(${table.message})) >= 5`),
  ],
);

export const campaignRecipients = pgTable(
  "campaign_recipients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    petName: varchar("pet_name", { length: 80 }),
    recipientName: varchar("recipient_name", { length: 160 }),
    phone: varchar("phone", { length: 30 }),
    status: varchar("status", { length: 16 }).notNull().default("pendiente"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    error: varchar("error", { length: 300 }),
  },
  (table) => [
    index("campaign_recipients_idx").on(table.campaignId, table.status),
    check(
      "campaign_recipients_status_valid",
      sql`${table.status} IN ('pendiente', 'enviado', 'fallido', 'omitido')`,
    ),
  ],
);


// ── Portal del tutor ─────────────────────────────────────────────────────

/**
 * Enlace al historial clínico de una mascota.
 *
 * Se guarda el hash del token y nunca el token: quien lea la tabla no puede
 * reconstruir los enlaces que ya circulan por WhatsApp.
 */
export const recordPortalLinks = pgTable(
  "record_portal_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /**
     * El veterinario decide qué se comparte. Por defecto solo lo clínico: el
     * tutor es dueño de la mascota, no de las cifras del negocio.
     */
    includeBilling: boolean("include_billing").notNull().default(false),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    accessCount: integer("access_count").notNull().default(0),
    lastAccessAt: timestamp("last_access_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("record_portal_links_active_unique")
      .on(table.clinicId, table.petId)
      .where(sql`${table.revokedAt} IS NULL`),
    index("record_portal_links_token_idx").on(table.tokenHash),
    check("record_portal_links_hash_valid", sql`length(${table.tokenHash}) >= 32`),
  ],
);

/**
 * Defunción de una mascota.
 *
 * `pets.lifeStatus` dice que está fallecida; esta tabla dice cuándo, dónde,
 * por qué y quién lo autorizó. Un estado sin ese respaldo no sirve para
 * emitir una constancia ni para responder a un reclamo.
 */
export const petDeaths = pgTable(
  "pet_deaths",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    place: varchar("place", { length: 20 }).notNull(),
    placeDetail: varchar("place_detail", { length: 200 }),
    cause: varchar("cause", { length: 300 }),
    veterinarianMemberId: uuid("veterinarian_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    witnessName: varchar("witness_name", { length: 160 }),
    // Se guarda la URL del documento firmado, no el binario, para no cargar la
    // base con imágenes.
    authorizationStatus: varchar("authorization_status", { length: 16 })
      .notNull()
      .default("pendiente"),
    authorizationUrl: varchar("authorization_url", { length: 600 }),
    authorizationAt: timestamp("authorization_at", { withTimezone: true }),
    comments: varchar("comments", { length: 1000 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("pet_deaths_pet_idx").on(table.clinicId, table.petId, table.occurredAt),
    // Una mascota muere una vez; dos registros contaminan los reportes.
    uniqueIndex("pet_deaths_unique_per_pet").on(table.petId),
    check(
      "pet_deaths_place_valid",
      sql`${table.place} IN ('clinica', 'domicilio', 'calle', 'otro')`,
    ),
    check(
      "pet_deaths_authorization_valid",
      sql`${table.authorizationStatus} IN ('pendiente', 'firmada', 'rechazada')`,
    ),
    // Una autorización firmada sin fecha no permite reconstruir cuándo se
    // firmó, que es justo lo que se pide cuando hay un reclamo.
    check(
      "pet_deaths_authorization_coherent",
      sql`${table.authorizationStatus} <> 'firmada' OR ${table.authorizationAt} IS NOT NULL`,
    ),
  ],
);

/**
 * Triaje: cómo llegó el paciente, antes de que lo vea el veterinario.
 *
 * Va aparte de `clinicalEntries` porque un triaje existe aunque no llegue a
 * haber consulta: si el paciente se va sin ser atendido, el registro de cómo
 * llegó sigue siendo información clínica válida.
 */
export const triages = pgTable(
  "triages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    clinicalEntryId: uuid("clinical_entry_id").references(() => clinicalEntries.id, {
      onDelete: "set null",
    }),
    appointmentId: uuid("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
    attendedByMemberId: uuid("attended_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    attendedAt: timestamp("attended_at", { withTimezone: true }).notNull().defaultNow(),
    status: varchar("status", { length: 16 }).notNull().default("pendiente"),
    weightKg: numeric("weight_kg", { precision: 5, scale: 2 }),
    temperatureC: numeric("temperature_c", { precision: 4, scale: 1 }),
    fcLpm: integer("fc_lpm"),
    frRpm: integer("fr_rpm"),
    tllcSegundos: integer("tllc_segundos"),
    hydration: varchar("hydration", { length: 20 }),
    painScore: integer("pain_score"),
    // Listas de hallazgos por sistema. Un mismo sistema puede tener varios a
    // la vez (alopecia Y costras Y pulgas) y un campo de texto libre no se
    // puede contar.
    eyes: jsonb("eyes"),
    ears: jsonb("ears"),
    skin: jsonb("skin"),
    mouth: jsonb("mouth"),
    coat: jsonb("coat"),
    // Recomendaciones del técnico: trabajo pendiente, no diagnóstico.
    recommendations: jsonb("recommendations"),
    notes: varchar("notes", { length: 1000 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("triages_clinic_day_idx").on(table.clinicId, table.attendedAt),
    index("triages_pet_idx").on(table.clinicId, table.petId, table.attendedAt),
    check(
      "triages_status_valid",
      sql`${table.status} IN ('pendiente', 'atendido', 'descartado')`,
    ),
    check(
      "triages_hydration_valid",
      sql`${table.hydration} IS NULL OR ${table.hydration} IN ('normal', 'leve', 'moderada', 'severa')`,
    ),
    // La escala de dolor va de 0 a 10; fuera de ahí es un error de tecleo y no
    // un dolor extremo.
    check(
      "triages_pain_valid",
      sql`${table.painScore} IS NULL OR (${table.painScore} BETWEEN 0 AND 10)`,
    ),
    // Rango amplio a propósito: marcar como alarma 39.2 en un gato entrenaría
    // al personal a ignorar las alarmas.
    check(
      "triages_temperature_valid",
      sql`${table.temperatureC} IS NULL OR (${table.temperatureC} BETWEEN 30 AND 45)`,
    ),
    check(
      "triages_weight_valid",
      sql`${table.weightKg} IS NULL OR (${table.weightKg} > 0 AND ${table.weightKg} <= 200)`,
    ),
    check(
      "triages_fc_valid",
      sql`${table.fcLpm} IS NULL OR (${table.fcLpm} BETWEEN 20 AND 400)`,
    ),
    check(
      "triages_fr_valid",
      sql`${table.frRpm} IS NULL OR (${table.frRpm} BETWEEN 4 AND 200)`,
    ),
    check(
      "triages_tllc_valid",
      sql`${table.tllcSegundos} IS NULL OR (${table.tllcSegundos} BETWEEN 1 AND 10)`,
    ),
  ],
);

/**
 * Planes preventivos: antipulgas y desparasitación.
 *
 * No son solo un registro clínico: son una venta recurrente. Cada aplicación
 * lleva su producto, su cadencia y su próxima fecha, y de ahí sale el aviso.
 * Una sola tabla para los dos tipos porque el flujo es idéntico; separarlas
 * obligaría a duplicar formulario, validaciones y aviso.
 */
export const preventiveTreatments = pgTable(
  "preventive_treatments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 20 }).notNull(),
    // En la práctica se aplican dos productos a la vez: pipeta + collar, o
    // desparasitante interno + externo.
    productId: uuid("product_id").references(() => clinicProducts.id, { onDelete: "set null" }),
    productName: varchar("product_name", { length: 160 }).notNull(),
    complementaryProductId: uuid("complementary_product_id").references(() => clinicProducts.id, {
      onDelete: "set null",
    }),
    complementaryName: varchar("complementary_name", { length: 160 }),
    frequencyDays: integer("frequency_days"),
    appliedAt: timestamp("applied_at", { withTimezone: true }).notNull(),
    nextDueAt: timestamp("next_due_at", { withTimezone: true }),
    nextProductName: varchar("next_product_name", { length: 160 }),
    weightKg: numeric("weight_kg", { precision: 5, scale: 2 }),
    // Observaciones del día. Los cuatro campos de texto del competidor
    // (anamnesis, heces, apetito, color) caben aquí sin crear columnas que
    // use una sola clínica.
    anamnesis: varchar("anamnesis", { length: 1000 }),
    feces: varchar("feces", { length: 40 }),
    appetite: varchar("appetite", { length: 20 }),
    notes: varchar("notes", { length: 1000 }),
    memberId: uuid("member_id").references(() => clinicMembers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("preventive_treatments_clinic_due_idx").on(table.clinicId, table.nextDueAt),
    index("preventive_treatments_pet_idx").on(table.clinicId, table.petId, table.appliedAt),
    check(
      "preventive_treatments_kind_valid",
      sql`${table.kind} IN ('antipulgas', 'desparasitacion')`,
    ),
    check(
      "preventive_treatments_product_name_valid",
      sql`length(btrim(${table.productName})) >= 2`,
    ),
    check(
      "preventive_treatments_frequency_valid",
      sql`${table.frequencyDays} IS NULL OR (${table.frequencyDays} BETWEEN 1 AND 1095)`,
    ),
    check(
      "preventive_treatments_appetite_valid",
      sql`${table.appetite} IS NULL OR ${table.appetite} IN ('ausente', 'disminuido', 'normal', 'aumentado')`,
    ),
  ],
);

/** Tratamientos administrados durante el internamiento. */
export const internamientoTratamientos = pgTable(
  "internamiento_tratamientos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    internamientoId: uuid("internamiento_id")
      .notNull()
      .references(() => internamientos.id, { onDelete: "cascade" }),
    registradoAt: timestamp("registrado_at", { withTimezone: true }).notNull().defaultNow(),
    // Vínculo al catálogo cuando el tratamiento es un servicio de la clínica.
    // Opcional: muchas veces se anota un fármaco suelto que no está tarifado.
    serviceId: uuid("service_id").references(() => clinicServices.id, { onDelete: "set null" }),
    detalle: varchar("detalle", { length: 600 }).notNull(),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("internamiento_tratamientos_idx").on(table.internamientoId, table.registradoAt),
    // Un tratamiento sin detalle no dice nada: el servicio solo no basta,
    // porque "Antibiótico" sin la dosis no se puede administrar.
    check(
      "internamiento_tratamientos_detalle_valid",
      sql`length(btrim(${table.detalle})) >= 2`,
    ),
  ],
);

/** Notas de evolución por turno. */
export const internamientoNotas = pgTable(
  "internamiento_notas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    internamientoId: uuid("internamiento_id")
      .notNull()
      .references(() => internamientos.id, { onDelete: "cascade" }),
    registradoAt: timestamp("registrado_at", { withTimezone: true }).notNull().defaultNow(),
    titulo: varchar("titulo", { length: 160 }),
    cuerpo: varchar("cuerpo", { length: 2000 }).notNull(),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("internamiento_notas_idx").on(table.internamientoId, table.registradoAt),
    check("internamiento_notas_cuerpo_valid", sql`length(btrim(${table.cuerpo})) >= 2`),
  ],
);

/**
 * Cirugía programada.
 *
 * No es una cita: tiene preparación previa, tipo de anestesia, hora de
 * quirófano y postoperatorio. Metida en `appointments` obligaría a que una
 * cita cargara con anestesia y estado quirúrgico que el calendario de
 * consultas no usa.
 */
export const surgeries = pgTable(
  "surgeries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    clinicalEntryId: uuid("clinical_entry_id").references(() => clinicalEntries.id, {
      onDelete: "set null",
    }),
    surgeonMemberId: uuid("surgeon_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    procedureName: varchar("procedure_name", { length: 200 }).notNull(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    anesthesiaType: varchar("anesthesia_type", { length: 30 }).notNull().default("general"),
    status: varchar("status", { length: 20 }).notNull().default("programada"),
    // Ayuno y preparación: se anotan antes y se consultan el día de la cirugía.
    preparation: varchar("preparation", { length: 600 }),
    // Lo que se encontró y se hizo durante el acto quirúrgico.
    findings: varchar("findings", { length: 2000 }),
    observations: varchar("observations", { length: 2000 }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("surgeries_clinic_status_idx").on(table.clinicId, table.status, table.scheduledAt),
    index("surgeries_pet_idx").on(table.clinicId, table.petId, table.scheduledAt),
    check(
      "surgeries_status_valid",
      sql`${table.status} IN ('programada', 'en_curso', 'completada', 'cancelada', 'suspendida')`,
    ),
    check(
      "surgeries_anesthesia_valid",
      sql`${table.anesthesiaType} IN ('general', 'local', 'sedacion', 'epidural', 'regional')`,
    ),
    // Una cirugía terminada tiene que tener hora de fin; si no, quedó abierta
    // y ocupa quirófano para siempre en la agenda.
    check(
      "surgeries_finish_coherente",
      sql`(${table.status} <> 'completada') OR (${table.finishedAt} IS NOT NULL)`,
    ),
  ],
);

export const labOrders = pgTable(
  "lab_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    // Consulta que originó el pedido. Opcional: un control puede pedirse sin
    // que haya una atención de por medio.
    clinicalEntryId: uuid("clinical_entry_id").references(() => clinicalEntries.id, {
      onDelete: "set null",
    }),
    requestedByMemberId: uuid("requested_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    labName: varchar("lab_name", { length: 160 }),
    status: varchar("status", { length: 20 }).notNull().default("pendiente"),
    requestedOn: date("requested_on").notNull(),
    notes: varchar("notes", { length: 1000 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("lab_orders_clinic_status_idx").on(table.clinicId, table.status, table.requestedOn),
    index("lab_orders_pet_idx").on(table.clinicId, table.petId, table.requestedOn),
    // 'entregado' y no 'completado': lo que importa operativamente es si el
    // tutor ya recibió el resultado, no solo si el laboratorio terminó.
    check(
      "lab_orders_status_valid",
      sql`${table.status} IN ('pendiente', 'en_proceso', 'listo', 'entregado', 'cancelado')`,
    ),
  ],
);

/** Un examen dentro de un pedido, con su resultado cuando llega. */
export const labOrderLines = pgTable(
  "lab_order_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => labOrders.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    examName: varchar("exam_name", { length: 160 }).notNull(),
    instructions: varchar("instructions", { length: 400 }),
    resultText: varchar("result_text", { length: 2000 }),
    // PDF del laboratorio o foto de una tira reactiva tomada con el celular.
    attachmentId: uuid("attachment_id").references(() => clinicalAttachments.id, {
      onDelete: "set null",
    }),
    resultedOn: date("resulted_on"),
  },
  (table) => [
    index("lab_order_lines_order_idx").on(table.orderId, table.position),
    check("lab_order_lines_exam_not_blank", sql`char_length(btrim(${table.examName})) > 0`),
  ],
);

export const prescriptionItems = pgTable(
  "prescription_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    prescriptionId: uuid("prescription_id")
      .notNull()
      .references(() => prescriptions.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    medicationName: varchar("medication_name", { length: 160 }).notNull(),
    presentation: varchar("presentation", { length: 120 }),
    dose: varchar("dose", { length: 80 }).notNull(),
    frequency: varchar("frequency", { length: 80 }).notNull(),
    durationDays: integer("duration_days"),
    quantity: varchar("quantity", { length: 40 }),
    notes: varchar("notes", { length: 400 }),
  },
  (table) => [
    check(
      "prescription_items_duration_valid",
      sql`${table.durationDays} IS NULL OR ${table.durationDays} BETWEEN 1 AND 365`,
    ),
    index("prescription_items_prescription_idx").on(table.prescriptionId, table.position),
  ],
);

export const clinicalEntries = pgTable(
  "clinical_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "restrict" }),
    appointmentId: uuid("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
    authorMemberId: uuid("author_member_id")
      .notNull()
      .references(() => clinicMembers.id, { onDelete: "restrict" }),
    entryType: varchar("entry_type", { length: 24 }).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    // Campos propios de un control: son los que distinguen una revisión
    // posterior de una consulta nueva.
    controlReason: varchar("control_reason", { length: 300 }),
    detailedAnamnesis: varchar("detailed_anamnesis", { length: 2000 }),
    examsRequested: varchar("exams_requested", { length: 1000 }),
    /** Atención previa que este control revisa. */
    previousEntryId: uuid("previous_entry_id"),
    /**
     * Nota libre de la atención.
     *
     * Sigue existiendo para las entradas que no son una consulta (notas,
     * estética, vacunación) y para el texto que no encaja en ningún apartado
     * del SOAP. En una consulta lo normal es que los cuatro apartados lo
     * cubran y esto quede vacío o como resumen.
     */
    body: varchar("body", { length: 4000 }).notNull(),
    /**
     * SOAP: los cuatro apartados de una consulta veterinaria.
     *
     * Antes todo esto vivía en `body` y en dos campos sueltos (`diagnosis`,
     * `treatment`). Como texto libre no se podía contar ni comparar: no había
     * forma de responder "cuántas dermatitis diagnosticamos este mes" ni de
     * auditar la calidad de la historia de un veterinario frente a otro.
     *
     * S = subjetivo (lo que cuenta el tutor), O = objetivo (hallazgos del
     * examen y constantes), A = análisis (diagnósticos diferenciales y
     * diagnóstico), P = plan (tratamiento y seguimiento).
     */
    subjective: varchar("subjective", { length: 2000 }),
    objective: varchar("objective", { length: 2000 }),
    assessment: varchar("assessment", { length: 2000 }),
    /**
     * Apartado P del SOAP, en texto libre.
     *
     * La columna se llama `plan_notes` y no `plan` porque `clinical_plan_lines`
     * ya es el plan estructurado (fármaco, dosis, frecuencia por línea). Este
     * campo es el razonamiento escrito; aquel es lo que se imprime.
     */
    planNotes: varchar("plan_notes", { length: 2000 }),
    weightKg: numeric("weight_kg", { precision: 5, scale: 2 }),
    temperatureC: numeric("temperature_c", { precision: 4, scale: 1 }),
    heartRateBpm: integer("heart_rate_bpm"),
    /**
     * Frecuencia respiratoria por minuto.
     *
     * Faltaba de las constantes: sin ella no se puede valorar un paciente
     * con dificultad respiratoria, que es una de las urgencias más comunes.
     */
    respiratoryRateRpm: integer("respiratory_rate_rpm"),
    /**
     * Campos anteriores al SOAP.
     *
     * Se conservan porque hay fichas antiguas que solo tienen esto y porque
     * la migración los copió a `assessment`/`plan` sin borrarlos: si alguien
     * escribió algo aquí, perderlo sería perder historia clínica. La UI nueva
     * escribe en el SOAP; quedan como respaldo de lectura.
     */
    diagnosis: varchar("diagnosis", { length: 1000 }),
    treatment: varchar("treatment", { length: 1000 }),
    followUpOn: date("follow_up_on", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("clinical_entries_pet_created_idx").on(table.petId, table.createdAt),
    index("clinical_entries_clinic_created_idx").on(table.clinicId, table.createdAt),
    check(
      "clinical_entries_type_valid",
      sql`${table.entryType} IN ('consulta', 'control', 'vacunacion', 'desparasitacion', 'cirugia', 'estetica', 'nota', 'laboratorio')`,
    ),
    check("clinical_entries_title_not_blank", sql`char_length(btrim(${table.title})) > 0`),
    check("clinical_entries_body_not_blank", sql`char_length(btrim(${table.body})) > 0`),
    check(
      "clinical_entries_weight_valid",
      sql`${table.weightKg} IS NULL OR (${table.weightKg} > 0 AND ${table.weightKg} <= 200)`,
    ),
    check(
      "clinical_entries_respiratory_valid",
      sql`${table.respiratoryRateRpm} IS NULL OR ${table.respiratoryRateRpm} BETWEEN 4 AND 240`,
    ),
  ],
);

/**
 * Líneas del plan de tratamiento de una atención.
 *
 * Hasta ahora el tratamiento era un solo campo de texto donde el veterinario
 * escribía "Meloxicam 0.1 mg/kg cada 24 h por 5 días" y de ahí no se podía
 * sacar nada: ni el medicamento, ni la duración, ni qué cobrar.
 *
 * Con líneas separadas el plan se puede imprimir, revisar y —sobre todo—
 * cruzar con la receta y con el inventario sin volver a teclearlo.
 */
export const clinicalPlanLines = pgTable(
  "clinical_plan_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => clinicalEntries.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    /** Qué se administra: un medicamento, un alimento o un cuidado. */
    item: varchar("item", { length: 160 }).notNull(),
    dose: varchar("dose", { length: 80 }),
    frequency: varchar("frequency", { length: 80 }),
    durationDays: integer("duration_days"),
    instructions: varchar("instructions", { length: 400 }),
  },
  (table) => [
    index("clinical_plan_lines_entry_idx").on(table.entryId, table.position),
    check("clinical_plan_lines_item_not_blank", sql`char_length(btrim(${table.item})) > 0`),
    check(
      "clinical_plan_lines_duration_valid",
      sql`${table.durationDays} IS NULL OR ${table.durationDays} BETWEEN 1 AND 365`,
    ),
  ],
);

export const clinicServices = pgTable(
  "clinic_services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    category: varchar("category", { length: 40 }).notNull(),
    priceCents: integer("price_cents").notNull(),
    durationMinutes: integer("duration_minutes").notNull().default(30),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("clinic_services_clinic_name_unique").on(table.clinicId, table.name),
    check(
      "clinic_services_category_valid",
      sql`${table.category} IN ('consulta', 'vacunacion', 'desparasitacion', 'cirugia', 'estetica', 'laboratorio', 'otro')`,
    ),
    check("clinic_services_price_not_negative", sql`${table.priceCents} >= 0`),
  ],
);

export const clinicProducts = pgTable(
  "clinic_products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    sku: varchar("sku", { length: 40 }),
    name: varchar("name", { length: 160 }).notNull(),
    category: varchar("category", { length: 20 }).notNull().default("medicamento"),
    unit: varchar("unit", { length: 20 }).notNull().default("unidad"),
    priceCents: integer("price_cents").notNull().default(0),
    costCents: integer("cost_cents").notNull().default(0),
    // Caché derivada de stock_movements; la mantiene un trigger en la base.
    stockCurrent: integer("stock_current").notNull().default(0),
    stockMin: integer("stock_min").notNull().default(0),
    expiresOn: date("expires_on"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("clinic_products_name_not_blank", sql`char_length(btrim(${table.name})) > 0`),
    check(
      "clinic_products_category_valid",
      sql`${table.category} IN ('vacuna', 'medicamento', 'alimento', 'insumo')`,
    ),
    index("clinic_products_clinic_idx").on(table.clinicId, table.isActive),
  ],
);

export const productBatches = pgTable(
  "product_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => clinicProducts.id, { onDelete: "cascade" }),
    // Código del fabricante. Único dentro del producto: dos lotes distintos
    // con el mismo nombre harían ambiguo el reporte de trazabilidad.
    lotCode: varchar("lot_code", { length: 60 }).notNull(),
    expiresOn: date("expires_on"),
    notes: varchar("notes", { length: 240 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("product_batches_lot_code_not_blank", sql`char_length(btrim(${table.lotCode})) > 0`),
    unique("product_batches_product_lot_unique").on(table.productId, table.lotCode),
    index("product_batches_expires_idx").on(table.clinicId, table.expiresOn),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => clinicProducts.id, { onDelete: "cascade" }),
    // Positivo suma, negativo resta.
    delta: integer("delta").notNull(),
    reason: varchar("reason", { length: 20 }).notNull(),
    // Lote del que salió o al que entró. No es otra fuente de stock: es una
    // etiqueta del movimiento, para poder rastrear vencimientos.
    batchId: uuid("batch_id").references(() => productBatches.id, { onDelete: "set null" }),
    invoiceLineId: uuid("invoice_line_id"),
    note: varchar("note", { length: 400 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("stock_movements_delta_not_zero", sql`${table.delta} <> 0`),
    check(
      "stock_movements_reason_valid",
      sql`${table.reason} IN ('venta', 'compra', 'ajuste', 'vencimiento', 'devolucion')`,
    ),
    check("stock_movements_sale_negative", sql`${table.reason} <> 'venta' OR ${table.delta} < 0`),
    check(
      "stock_movements_purchase_positive",
      sql`${table.reason} <> 'compra' OR ${table.delta} > 0`,
    ),
    index("stock_movements_product_idx").on(table.productId, table.createdAt),
    index("stock_movements_batch_idx").on(table.batchId),
  ],
);

export const cashSessions = pgTable(
  "cash_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    openedByMemberId: uuid("opened_by_member_id")
      .notNull()
      .references(() => clinicMembers.id, { onDelete: "restrict" }),
    closedByMemberId: uuid("closed_by_member_id").references(() => clinicMembers.id, {
      onDelete: "restrict",
    }),
    openingCents: integer("opening_cents").notNull().default(0),
    // Arqueo: lo contado, lo esperado y la diferencia entre ambos.
    countedCents: integer("counted_cents"),
    expectedCents: integer("expected_cents"),
    differenceCents: integer("difference_cents"),
    notes: varchar("notes", { length: 600 }),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    check("cash_sessions_opening_not_negative", sql`${table.openingCents} >= 0`),
    // La diferencia debe ser exactamente contado - esperado.
    check(
      "cash_sessions_difference_coherent",
      sql`${table.differenceCents} IS NULL OR ${table.differenceCents} = ${table.countedCents} - ${table.expectedCents}`,
    ),
    index("cash_sessions_clinic_opened_idx").on(table.clinicId, table.openedAt),
  ],
);

export const cashExpenses = pgTable(
  "cash_expenses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    cashSessionId: uuid("cash_session_id")
      .notNull()
      .references(() => cashSessions.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    paymentMethod: varchar("payment_method", { length: 24 }).notNull().default("efectivo"),
    // Motivo acotado: el reporte agrupa, no adivina.
    reason: varchar("reason", { length: 40 }).notNull(),
    description: varchar("description", { length: 240 }).notNull(),
    notes: varchar("notes", { length: 600 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    // Borrado lógico: un egreso no desaparece, se anula.
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedByMemberId: uuid("voided_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("cash_expenses_amount_positive", sql`${table.amountCents} > 0`),
    check("cash_expenses_reason_valid", sql`${table.reason} IN ('proveedor', 'insumo', 'servicio', 'planilla', 'deposito', 'otro')`),
    // Un egreso anulado debe decir quién lo anuló.
    check(
      "cash_expenses_void_needs_author",
      sql`${table.voidedAt} IS NULL OR ${table.voidedByMemberId} IS NOT NULL`,
    ),
    index("cash_expenses_session_idx").on(table.cashSessionId),
    index("cash_expenses_clinic_created_idx").on(table.clinicId, table.createdAt),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    series: varchar("series", { length: 8 }).notNull().default("B001"),
    // Correlativo por clínica; el índice único impide que se repita.
    number: integer("number").notNull(),
    petId: uuid("pet_id").references(() => pets.id, { onDelete: "set null" }),
    clinicOwnerId: uuid("clinic_owner_id").references(() => clinicOwners.id, {
      onDelete: "set null",
    }),
    clientUserId: text("client_user_id"),
    appointmentId: uuid("appointment_id").references(() => appointments.id, {
      onDelete: "set null",
    }),
    cashSessionId: uuid("cash_session_id").references(() => cashSessions.id, {
      onDelete: "set null",
    }),
    subtotalCents: integer("subtotal_cents").notNull().default(0),
    discountCents: integer("discount_cents").notNull().default(0),
    taxCents: integer("tax_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull().default(0),
    paymentMethod: varchar("payment_method", { length: 24 }),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidReason: varchar("void_reason", { length: 240 }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("invoices_number_positive", sql`${table.number} >= 1`),
    // El total nunca se acepta del cliente: debe cuadrar con sus componentes.
    check(
      "invoices_total_coherent",
      sql`${table.totalCents} = ${table.subtotalCents} - ${table.discountCents} + ${table.taxCents}`,
    ),
    check("invoices_status_valid", sql`${table.status} IN ('draft', 'paid', 'void')`),
    uniqueIndex("invoices_clinic_series_number_unique").on(
      table.clinicId,
      table.series,
      table.number,
    ),
    index("invoices_clinic_issued_idx").on(table.clinicId, table.issuedAt),
    index("invoices_status_idx").on(table.clinicId, table.status),
  ],
);

export const invoiceLines = pgTable(
  "invoice_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    appointmentId: uuid("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
    petId: uuid("pet_id").references(() => pets.id, { onDelete: "set null" }),
    clientUserId: text("client_user_id"),
    serviceId: uuid("service_id").references(() => clinicServices.id, { onDelete: "set null" }),
    // Un producto del inventario o un servicio, nunca ambos.
    productId: uuid("product_id").references(() => clinicProducts.id, { onDelete: "set null" }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "cascade" }),
    description: varchar("description", { length: 200 }).notNull(),
    quantity: integer("quantity").notNull().default(1),
    unitPriceCents: integer("unit_price_cents").notNull(),
    /**
     * Origen de la línea: servicio, producto o manual. Se guarda en vez de
     * deducirlo al leer porque el catálogo puede cambiar después y una boleta
     * ya emitida no debe cambiar de significado. Es lo que permite que un
     * descuento de "solo servicios" no toque los productos.
     */
    lineKind: varchar("line_kind", { length: 12 }).notNull().default("otro"),
    // 'draft' y no 'pending': la cabecera del comprobante usa 'draft' para el
    // pendiente, y tener dos nombres para lo mismo hacía fallar la emisión.
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    issuedOn: date("issued_on", { mode: "string" }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("invoice_lines_clinic_issued_idx").on(table.clinicId, table.issuedOn),
    index("invoice_lines_invoice_idx").on(table.invoiceId),
    check("invoice_lines_status_valid", sql`${table.status} IN ('draft', 'paid', 'void')`),
    check("invoice_lines_quantity_valid", sql`${table.quantity} > 0`),
    check("invoice_lines_price_not_negative", sql`${table.unitPriceCents} >= 0`),
  ],
);

/**
 * Enlaces públicos de boleta.
 *
 * El tutor abre el link desde WhatsApp sin cuenta, así que el token es un
 * secreto: por eso se guarda su hash y no el token en claro.
 */
export const invoiceShareLinks = pgTable(
  "invoice_share_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    accessCount: integer("access_count").notNull().default(0),
    lastAccessAt: timestamp("last_access_at", { withTimezone: true }),
  },
  (table) => [
    unique("invoice_share_links_token_unique").on(table.tokenHash),
    index("invoice_share_links_token_idx").on(table.tokenHash),
    index("invoice_share_links_invoice_idx").on(table.invoiceId),
    check("invoice_share_links_access_count_valid", sql`${table.accessCount} >= 0`),
  ],
);

/**
 * Enlaces públicos de recetas.
 *
 * Misma mecánica que la boleta (token hasheado, caducidad, contador de
 * aperturas) pero en su propia tabla: una receta no es un documento
 * contable, no lleva importes y no debe compartir permisos con la caja.
 * Mezclarlas obligaría a que la tabla de facturación cargara con datos
 * clínicos, que se rigen por otras reglas de acceso.
 */
export const prescriptionShareLinks = pgTable(
  "prescription_share_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id, { onDelete: "cascade" }),
    prescriptionId: uuid("prescription_id")
      .notNull()
      .references(() => prescriptions.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdByMemberId: uuid("created_by_member_id").references(() => clinicMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    accessCount: integer("access_count").notNull().default(0),
    lastAccessAt: timestamp("last_access_at", { withTimezone: true }),
  },
  (table) => [
    unique("prescription_share_links_token_unique").on(table.tokenHash),
    index("prescription_share_links_token_idx").on(table.tokenHash),
    index("prescription_share_links_prescription_idx").on(table.prescriptionId),
    check("prescription_share_links_access_count_valid", sql`${table.accessCount} >= 0`),
  ],
);

/* ------------------------------------------------------------------ */
/* Plataforma SaaS: administradores y solicitudes de clínicas           */
/* ------------------------------------------------------------------ */

/**
 * Administradores de la plataforma, identificados por email.
 *
 * Se guarda el email y no el `user_id` porque hay que poder pre-autorizar a
 * alguien que todavía no se ha registrado. Cuando esa persona crea su cuenta
 * y guarda el perfil, se reclama la fila (`claimedUserId`) y se marca su
 * `user_profiles.is_platform_admin`.
 */
export const platformAdmins = pgTable(
  "platform_admins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Siempre en minúsculas: se compara contra el email de la sesión. */
    email: varchar("email", { length: 200 }).notNull().unique(),
    note: varchar("note", { length: 200 }),
    /** Se rellena cuando la persona ya tiene cuenta. */
    claimedUserId: text("claimed_user_id"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "platform_admins_email_lowercase",
      sql`${table.email} = lower(${table.email})`,
    ),
  ],
);

/**
 * Solicitud de acceso de una clínica desde la landing.
 *
 * Es la puerta de entrada al SaaS: nadie crea una clínica por su cuenta, la
 * pide aquí y el administrador la aprueba. Se guarda aunque el formulario
 * además abra WhatsApp, porque el mensaje del chat se pierde entre otras
 * conversaciones y esta tabla es la que permite no olvidar a nadie.
 */
export const clinicRequests = pgTable(
  "clinic_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clinicName: varchar("clinic_name", { length: 160 }).notNull(),
    contactName: varchar("contact_name", { length: 160 }).notNull(),
    email: varchar("email", { length: 200 }).notNull(),
    phone: varchar("phone", { length: 30 }).notNull(),
    ruc: varchar("ruc", { length: 11 }),
    city: varchar("city", { length: 100 }),
    /** Cuántos veterinarios atienden: sirve para sugerir un plan. */
    staffCount: integer("staff_count"),
    planInterest: varchar("plan_interest", { length: 32 }),
    message: varchar("message", { length: 1000 }),
    status: varchar("status", { length: 16 }).notNull().default("nueva"),
    /** Clínica creada al aprobar la solicitud. */
    createdClinicId: uuid("created_clinic_id").references(() => clinics.id, {
      onDelete: "set null",
    }),
    /** Quién la revisó y cuándo, para poder responder "¿quién aprobó esto?". */
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNotes: varchar("review_notes", { length: 600 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "clinic_requests_status_valid",
      sql`${table.status} IN ('nueva', 'aprobada', 'rechazada')`,
    ),
    index("clinic_requests_status_idx").on(table.status, table.createdAt),
    check(
      "clinic_requests_staff_valid",
      sql`${table.staffCount} IS NULL OR ${table.staffCount} >= 0`,
    ),
  ],
);
