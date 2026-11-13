import { boolean, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Tablas de Neon Auth.
 *
 * Solo se leen los campos de identidad que hacen falta para mostrar quién es
 * el tutor cuando la cuenta no tiene perfil propio en `user_profiles`. No se
 * escribe sobre este esquema: la autenticación la administra Neon Auth.
 */
export const neonAuth = pgSchema("neon_auth");

export const authUser = neonAuth.table("user", {
  id: uuid("id").primaryKey(),
  name: text("name"),
  email: text("email").notNull(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
