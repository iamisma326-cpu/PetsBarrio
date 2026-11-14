import { and, eq, ne } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicOwners, people } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { composeDisplayName, normalizePersonName } from "@/lib/identity/names";
import { normalizePhone } from "@/lib/identity/phone";
import { updateClinicOwnerSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/**
 * Edita un tutor.
 *
 * Es la razón de existir del módulo: si el teléfono cambia, se corrige una vez
 * y queda corregido para todas sus mascotas. Antes había que repetir el cambio
 * en cada ficha.
 */
export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/clinics/[clinicId]/owners/[ownerId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, ownerId } = await ctx.params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json({ error: "Tu rol no permite editar tutores." }, { status: 403 });
  }

  const input = updateClinicOwnerSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos del tutor." },
      { status: 400 },
    );
  }

  const parsedPhone = normalizePhone(input.data.phone);
  if (!parsedPhone) {
    return NextResponse.json(
      { error: "El teléfono no parece válido. Usa un celular de 9 dígitos o un fijo con código de área." },
      { status: 400 },
    );
  }

  const [owner] = await db
    .select({ id: clinicOwners.id, personId: clinicOwners.personId })
    .from(clinicOwners)
    .where(and(eq(clinicOwners.id, ownerId), eq(clinicOwners.clinicId, clinicId)))
    .limit(1);

  if (!owner) {
    return NextResponse.json({ error: "Ese tutor no pertenece a esta clínica." }, { status: 404 });
  }

  // El índice único (clinic_id, phone_national) impide que dos tutores de la
  // misma clínica compartan número. Se comprueba antes para dar un mensaje
  // claro en vez de un error de base de datos.
  const [duplicate] = await db
    .select({ id: clinicOwners.id })
    .from(clinicOwners)
    .where(
      and(
        eq(clinicOwners.clinicId, clinicId),
        eq(clinicOwners.phoneNational, parsedPhone.national),
        ne(clinicOwners.id, ownerId),
      ),
    )
    .limit(1);

  if (duplicate) {
    return NextResponse.json(
      { error: "Otro tutor de la clínica ya tiene ese teléfono." },
      { status: 409 },
    );
  }

  const name = normalizePersonName({
    title: input.data.title,
    givenNames: input.data.givenNames,
    paternalSurname: input.data.paternalSurname,
    maternalSurname: input.data.maternalSurname,
  });

  await db.transaction(async (tx) => {
    await tx
      .update(people)
      .set({
        title: name.title,
        givenNames: name.givenNames,
        paternalSurname: name.paternalSurname,
        maternalSurname: name.maternalSurname,
      })
      .where(eq(people.id, owner.personId));

    await tx
      .update(clinicOwners)
      .set({
        phoneNational: parsedPhone.national,
        phoneKind: parsedPhone.kind,
        phoneCountryCode: parsedPhone.countryCode,
        email: input.data.email || null,
        address: input.data.address || null,
        district: input.data.district || null,
        notes: input.data.notes || null,
        updatedAt: new Date(),
      })
      .where(eq(clinicOwners.id, ownerId));
  });

  return NextResponse.json({ ok: true, displayName: composeDisplayName(name) });
}
