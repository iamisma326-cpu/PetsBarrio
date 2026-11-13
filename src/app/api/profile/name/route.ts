import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicMembers } from "@/db/schema";
import { eq } from "drizzle-orm";

import { auth } from "@/lib/auth/server";
import { updatePersonName } from "@/lib/identity/people";
import { composeDisplayName, normalizePersonName } from "@/lib/identity/names";
import { personNameSchema } from "@/lib/validation/identity";

export const runtime = "nodejs";

/**
 * Corrige el nombre y apellidos del usuario en Miembro de clínica.
 *
 * Existe porque la migración a `people` dejó filas marcadas con
 * `needs_review`: el nombre venía de un campo único y los apellidos no se
 * podían deducir. Esta ruta es el mecanismo para que cada persona complete
 * sus apellidos reales, lo que además limpia la marca de revisión.
 *
 * Es independiente de la clínica concreta: un usuario puede tener varias
 * fichas de miembro (una por clínica) y todas comparten la misma persona.
 */
export async function PATCH(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const input = personNameSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa tus nombres y apellidos." },
      { status: 400 },
    );
  }

  const name = normalizePersonName(input.data);

  // Se resuelve la persona a través de cualquier ficha de miembro activa del
  // usuario; así no hace falta conocer el clinicId en el cliente.
  const [row] = await db
    .select({ personId: clinicMembers.personId })
    .from(clinicMembers)
    .where(eq(clinicMembers.userId, session.user.id))
    .limit(1);

  if (!row?.personId) {
    return NextResponse.json(
      { error: "Tu cuenta todavía no tiene una ficha de persona." },
      { status: 409 },
    );
  }

  const person = await updatePersonName(row.personId, name);
  if (!person) {
    return NextResponse.json({ error: "No encontramos tu ficha." }, { status: 404 });
  }

  // Sincronizar el campo legacy en todas las fichas del usuario.
  await db
    .update(clinicMembers)
    .set({ displayName: composeDisplayName(name) })
    .where(eq(clinicMembers.userId, session.user.id));

  return NextResponse.json({
    person: {
      ...person,
      displayName: composeDisplayName(person),
    },
  });
}
