import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicMembers, clinics, people } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { listUserClinics } from "@/lib/clinic/access";
import { composeDisplayName, normalizePersonName } from "@/lib/identity/names";
import { esAdminActual } from "@/lib/platform/admin-server";
import { createClinicSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/** Lista las clínicas donde el usuario trabaja. */
export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const memberships = await listUserClinics(session.user.id);
  return NextResponse.json({ clinics: memberships });
}

/** Crea una clínica y registra al usuario como dueño. */
export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  // El alta de clínicas está cerrada al público: las veterinarias dejan una
  // solicitud en la landing y es el administrador quien crea la cuenta. Antes
  // cualquier usuario logueado podía abrir una clínica y usarla gratis para
  // siempre, sin plan ni pago.
  const admin = await esAdminActual();
  if (!admin.ok) {
    return NextResponse.json(
      {
        error:
          "El alta de clínicas la gestiona el equipo de VetBarrio. Deja tu solicitud en /para-clinicas.",
      },
      { status: 403 },
    );
  }

  const input = createClinicSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos de la clínica." },
      { status: 400 },
    );
  }

  const [existing] = await db
    .select({ id: clinics.id })
    .from(clinics)
    .where(eq(clinics.slug, input.data.slug))
    .limit(1);

  if (existing) {
    return NextResponse.json({ error: "Ese identificador de clínica ya está en uso." }, { status: 409 });
  }

  const clinicId = crypto.randomUUID();

  try {
    await db.transaction(async (tx) => {
      await tx.insert(clinics).values({
        id: clinicId,
        slug: input.data.slug,
        name: input.data.name,
        phone: input.data.phone || null,
        email: input.data.email || null,
        address: input.data.address || null,
        district: input.data.district || null,
        city: input.data.city || "Lima",
        description: input.data.description || null,
        // Nace activa porque solo un administrador puede llegar aquí: la
        // aprobación ya ocurrió al decidir crearla.
        status: "active",
        approvedAt: new Date(),
      });

      // El nombre del dueño se guarda en `people`; `display_name` se deriva.
      const ownerName = normalizePersonName({
        title: input.data.ownerTitle,
        givenNames: input.data.ownerGivenNames,
        paternalSurname: input.data.ownerPaternalSurname,
        maternalSurname: input.data.ownerMaternalSurname,
      });

      const [ownerPerson] = await tx
        .insert(people)
        .values({
          title: ownerName.title,
          givenNames: ownerName.givenNames,
          paternalSurname: ownerName.paternalSurname,
          maternalSurname: ownerName.maternalSurname,
        })
        .returning({ id: people.id });

      await tx.insert(clinicMembers).values({
        clinicId,
        userId: session.user.id,
        role: "owner",
        personId: ownerPerson.id,
        displayName: composeDisplayName(ownerName),
        licenseNumber: input.data.licenseNumber || null,
      });
    });
  } catch {
    return NextResponse.json({ error: "No pudimos crear la clínica. Inténtalo otra vez." }, { status: 500 });
  }

  return NextResponse.json({ id: clinicId, slug: input.data.slug }, { status: 201 });
}
