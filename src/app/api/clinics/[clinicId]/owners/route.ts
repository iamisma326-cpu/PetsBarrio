import { and, eq, ilike, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicOwners, people } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canWriteClinicalRecords, getClinicAccess } from "@/lib/clinic/access";
import { composeDisplayName, normalizePersonName } from "@/lib/identity/names";
import { normalizePhone } from "@/lib/identity/phone";
import { createClinicOwnerSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/**
 * Busca tutores de la clínica por nombre, teléfono o documento.
 *
 * El nombre se busca sobre `people.full_name_normalized`, que ya está sin
 * acentos y en minúsculas; así "perez" encuentra "Pérez" sin ILIKE sobre
 * tres columnas distintas.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/owners">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";

  const filters = [eq(clinicOwners.clinicId, clinicId)];

  if (query.length >= 2) {
    // Normalización del término igual que la columna generada: minúsculas.
    // `immutable_unaccent` se aplica también al término de búsqueda.
    const normalized = query.toLowerCase();
    const phoneDigits = query.replace(/\D/g, "");

    const conditions = [
      sql`${people.fullNameNormalized} LIKE ${`%${normalized}%`}`,
    ];

    if (phoneDigits.length >= 3) {
      conditions.push(sql`${clinicOwners.phoneNational} LIKE ${`%${phoneDigits}%`}`);
    }

    conditions.push(ilike(people.documentNumber, `%${query}%`));

    filters.push(or(...conditions)!);
  }

  const rows = await db
    .select({
      id: clinicOwners.id,
      linkedUserId: clinicOwners.linkedUserId,
      phoneCountryCode: clinicOwners.phoneCountryCode,
      phoneNational: clinicOwners.phoneNational,
      phoneKind: clinicOwners.phoneKind,
      email: clinicOwners.email,
      title: people.title,
      givenNames: people.givenNames,
      paternalSurname: people.paternalSurname,
      maternalSurname: people.maternalSurname,
    })
    .from(clinicOwners)
    .innerJoin(people, eq(people.id, clinicOwners.personId))
    .where(and(...filters))
    .orderBy(people.paternalSurname, people.maternalSurname, people.givenNames)
    .limit(50);

  const owners = rows.map(
    ({ title, givenNames, paternalSurname, maternalSurname, ...owner }) => ({
      ...owner,
      displayName:
        composeDisplayName({ title, givenNames, paternalSurname, maternalSurname }) ||
        "Tutor sin nombre",
    }),
  );

  return NextResponse.json({ owners });
}

/** Crea un tutor (sin cuenta) para la clínica. */
export async function POST(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/owners">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canWriteClinicalRecords(access.role)) {
    return NextResponse.json({ error: "Solo el veterinario puede registrar tutores." }, { status: 403 });
  }

  const input = createClinicOwnerSchema.safeParse(await request.json().catch(() => null));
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

  const name = normalizePersonName({
    title: input.data.title,
    givenNames: input.data.givenNames,
    paternalSurname: input.data.paternalSurname,
    maternalSurname: input.data.maternalSurname,
  });

  try {
    const result = await db.transaction(async (tx) => {
      const [duplicate] = await tx
        .select({ id: clinicOwners.id })
        .from(clinicOwners)
        .where(
          and(
            eq(clinicOwners.clinicId, clinicId),
            eq(clinicOwners.phoneNational, parsedPhone.national),
          ),
        )
        .limit(1);

      if (duplicate) return { error: "Ya existe un tutor con ese teléfono en la clínica.", status: 409 };

      const [person] = await tx
        .insert(people)
        .values({
          title: name.title,
          givenNames: name.givenNames,
          paternalSurname: name.paternalSurname,
          maternalSurname: name.maternalSurname,
        })
        .returning({ id: people.id });

      const [owner] = await tx
        .insert(clinicOwners)
        .values({
          clinicId,
          personId: person.id,
          phoneNational: parsedPhone.national,
          phoneKind: parsedPhone.kind,
          phoneCountryCode: parsedPhone.countryCode,
          email: input.data.email || null,
          address: input.data.address || null,
          district: input.data.district || null,
          notes: input.data.notes || null,
        })
        .returning({ id: clinicOwners.id });

      return { id: owner.id, displayName: composeDisplayName(name) };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json({ error: "No pudimos registrar al tutor." }, { status: 500 });
  }
}
