import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicMembers, people } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canAdministerClinic, getClinicAccess } from "@/lib/clinic/access";
import { updatePersonName } from "@/lib/identity/people";
import { composeDisplayName } from "@/lib/identity/names";
import { updateMemberSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/members/[memberId]">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId, memberId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canAdministerClinic(access.role)) {
    return NextResponse.json({ error: "Solo el dueño puede editar al equipo." }, { status: 403 });
  }

  const input = updateMemberSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos del miembro." },
      { status: 400 },
    );
  }

  const [target] = await db
    .select({
      id: clinicMembers.id,
      role: clinicMembers.role,
      personId: clinicMembers.personId,
      legacyDisplayName: clinicMembers.displayName,
    })
    .from(clinicMembers)
    .where(and(eq(clinicMembers.id, memberId), eq(clinicMembers.clinicId, clinicId)))
    .limit(1);

  if (!target) {
    return NextResponse.json({ error: "No encontramos a ese miembro del equipo." }, { status: 404 });
  }

  // El dueño no puede quitarse a sí mismo la administración de la clínica.
  if (target.role === "owner" && (input.data.isActive === false || input.data.role)) {
    return NextResponse.json({ error: "No puedes cambiar el rol del dueño de la clínica." }, { status: 409 });
  }

  const patch: Record<string, unknown> = {};
  if (input.data.role !== undefined) patch.role = input.data.role;
  if (input.data.licenseNumber !== undefined) patch.licenseNumber = input.data.licenseNumber || null;
  if (input.data.isActive !== undefined) patch.isActive = input.data.isActive;

  // El nombre se escribe en `people`. Si el miembro todavía no tiene persona
  // vinculada (fila previa a la migración), no se puede editar el nombre:
  // se exige completar el vínculo primero.
  const nameFieldsPresent =
    input.data.givenNames !== undefined ||
    input.data.paternalSurname !== undefined ||
    input.data.maternalSurname !== undefined ||
    input.data.title !== undefined;

  if (nameFieldsPresent) {
    if (!target.personId) {
      return NextResponse.json(
        { error: "Este miembro aún no tiene ficha de persona. Edita sus datos desde su perfil." },
        { status: 409 },
      );
    }

    // Sólo se sobrescriben los campos enviados; el resto conserva su valor.
    const [current] = await db
      .select({
        title: people.title,
        givenNames: people.givenNames,
        paternalSurname: people.paternalSurname,
        maternalSurname: people.maternalSurname,
      })
      .from(people)
      .where(eq(people.id, target.personId))
      .limit(1);

    if (!current) {
      return NextResponse.json({ error: "La ficha de la persona no existe." }, { status: 409 });
    }

    const nextName = {
      title: input.data.title ?? current.title ?? null,
      givenNames: input.data.givenNames ?? current.givenNames,
      paternalSurname: input.data.paternalSurname ?? current.paternalSurname,
      maternalSurname: input.data.maternalSurname ?? current.maternalSurname,
    };

    await updatePersonName(target.personId, nextName);
    // Se mantiene sincronizado el campo legacy mientras exista la columna.
    patch.displayName = composeDisplayName(nextName);
  }

  await db.update(clinicMembers).set(patch).where(eq(clinicMembers.id, memberId));

  return NextResponse.json({ ok: true });
}
