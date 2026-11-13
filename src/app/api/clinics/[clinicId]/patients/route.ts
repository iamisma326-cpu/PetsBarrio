import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicOwners, clinicPatients, people, pets } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { getClinicAccess } from "@/lib/clinic/access";
import { composeDisplayName, normalizePersonName } from "@/lib/identity/names";
import { normalizePhone } from "@/lib/identity/phone";
import { registerPatientSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/**
 * Listado de pacientes con el nombre del tutor.
 * El tutor puede venir de una cuenta de VetBarrio (`owner_id`) o de un tutor
 * registrado por la clínica (`clinic_owner_id`).
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/patients">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const rows = await db
    .select({
      id: clinicPatients.id,
      petId: clinicPatients.petId,
      fileNumber: clinicPatients.fileNumber,
      chronicNotes: clinicPatients.chronicNotes,
      status: clinicPatients.status,
      petName: pets.name,
      speciesCode: pets.speciesCode,
      breedCode: pets.breedCode,
      birthDate: pets.birthDate,
      birthYear: pets.birthYear,
      weightKg: pets.weightKg,
      ownerId: pets.ownerId,
      clinicOwnerId: clinicOwners.id,
      ownerTitle: people.title,
      ownerGivenNames: people.givenNames,
      ownerPaternalSurname: people.paternalSurname,
      ownerMaternalSurname: people.maternalSurname,
      ownerPhone: clinicOwners.phoneNational,
    })
    .from(clinicPatients)
    .innerJoin(pets, eq(pets.id, clinicPatients.petId))
    .leftJoin(clinicOwners, eq(clinicOwners.id, clinicPatients.clinicOwnerId))
    .leftJoin(people, eq(people.id, clinicOwners.personId))
    .where(and(eq(clinicPatients.clinicId, clinicId), isNull(pets.archivedAt)))
    .orderBy(desc(clinicPatients.createdAt))
    .limit(200);

  const patients = rows.map(
    ({
      ownerTitle,
      ownerGivenNames,
      ownerPaternalSurname,
      ownerMaternalSurname,
      ownerId,
      clinicOwnerId,
      ...row
    }) => ({
      ...row,
      ownerId,
      clinicOwnerId,
      // `hasAccount` distingue al tutor que puede ver su pasaporte del que
      // solo existe en la ficha de la clínica.
      hasAccount: Boolean(ownerId),
      ownerName: clinicOwnerId
        ? composeDisplayName({
            title: ownerTitle,
            givenNames: ownerGivenNames ?? "",
            paternalSurname: ownerPaternalSurname ?? "",
            maternalSurname: ownerMaternalSurname ?? "",
          })
        : null,
    }),
  );

  return NextResponse.json({ patients });
}

/**
 * Registra un paciente. Dos caminos:
 *
 *   linked  — el tutor ya tiene cuenta y su mascota existe; se vincula.
 *   walk_in — el tutor no tiene cuenta: se crean tutor y mascota juntos, en
 *             una transacción, para no dejar datos a medias.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/clinics/[clinicId]/patients">) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const input = registerPatientSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos del paciente." },
      { status: 400 },
    );
  }

  const { data } = input;

  // ---------------------------------------------------------------- linked
  if (data.origin === "linked") {
    const [pet] = await db
      .select({ id: pets.id, ownerId: pets.ownerId })
      .from(pets)
      .where(and(eq(pets.id, data.petId!), isNull(pets.archivedAt)))
      .limit(1);

    if (!pet) {
      return NextResponse.json({ error: "No encontramos esa mascota." }, { status: 404 });
    }

    const [existing] = await db
      .select({ id: clinicPatients.id })
      .from(clinicPatients)
      .where(and(eq(clinicPatients.clinicId, clinicId), eq(clinicPatients.petId, pet.id)))
      .limit(1);

    if (existing) {
      return NextResponse.json({ error: "Esa mascota ya es paciente de la clínica." }, { status: 409 });
    }

    const [patient] = await db
      .insert(clinicPatients)
      .values({
        clinicId,
        petId: pet.id,
        fileNumber: data.fileNumber || null,
        chronicNotes: data.chronicNotes || null,
        primaryVetMemberId: data.primaryVetMemberId || null,
      })
      .returning({ id: clinicPatients.id });

    return NextResponse.json({ id: patient.id }, { status: 201 });
  }

  // --------------------------------------------------------------- walk_in
  const petData = data.pet!;

  // El teléfono se descompone: sin esto no habría forma de validarlo ni de
  // usarlo para contactar al tutor por WhatsApp.
  let phoneNational: string | null = null;
  let phoneKind: string | null = null;

  if (data.owner?.phone) {
    const parsed = normalizePhone(data.owner.phone);
    if (!parsed) {
      return NextResponse.json(
        { error: "El teléfono no parece válido. Usa un celular de 9 dígitos o un fijo con código de área." },
        { status: 400 },
      );
    }
    phoneNational = parsed.national;
    phoneKind = parsed.kind;
  }

  try {
    const result = await db.transaction(async (tx) => {
      // 1) Resolver el tutor: reutilizar uno de la clínica o crear uno nuevo.
      let clinicOwnerId = data.existingOwnerId ?? null;

      if (data.ownerMode === "existing") {
        const [owner] = await tx
          .select({ id: clinicOwners.id })
          .from(clinicOwners)
          .where(and(eq(clinicOwners.id, clinicOwnerId!), eq(clinicOwners.clinicId, clinicId)))
          .limit(1);

        if (!owner) return { error: "No encontramos a ese tutor en la clínica.", status: 404 };
      } else {
        // Teléfono duplicado dentro de la misma clínica: se sugiere reutilizar.
        if (phoneNational) {
          const [duplicate] = await tx
            .select({ id: clinicOwners.id })
            .from(clinicOwners)
            .where(
              and(eq(clinicOwners.clinicId, clinicId), eq(clinicOwners.phoneNational, phoneNational)),
            )
            .limit(1);

          if (duplicate) {
            return {
              error: "Ya existe un tutor con ese teléfono en la clínica. Búscalo en lugar de crearlo otra vez.",
              status: 409,
            };
          }
        }

        const name = normalizePersonName({
          title: data.owner!.title,
          givenNames: data.owner!.givenNames,
          paternalSurname: data.owner!.paternalSurname,
          maternalSurname: data.owner!.maternalSurname,
        });

        const [person] = await tx
          .insert(people)
          .values({
            title: name.title,
            givenNames: name.givenNames,
            paternalSurname: name.paternalSurname,
            maternalSurname: name.maternalSurname,
          })
          .returning({ id: people.id });

        const [created] = await tx
          .insert(clinicOwners)
          .values({
            clinicId,
            personId: person.id,
            phoneNational,
            phoneKind,
            email: data.owner!.email || null,
            address: data.owner!.address || null,
            district: data.owner!.district || null,
            notes: data.owner!.notes || null,
          })
          .returning({ id: clinicOwners.id });

        clinicOwnerId = created.id;
      }

      // 2) Crear la mascota. Nace sin `owner_id`: pertenece a un tutor que no
      //    tiene cuenta todavía. Cuando se registre, se vincula por
      //    `linked_user_id` sin mover datos.
      const [pet] = await tx
        .insert(pets)
        .values({
          ownerId: null,
          clinicOwnerId,
          name: petData.name,
          speciesCode: petData.speciesCode,
          breedCode: petData.breedCode || null,
          birthDate: petData.birthDate || null,
          birthYear: petData.birthYear ?? null,
          weightKg: petData.weightKg != null ? String(petData.weightKg) : null,
          allergies: petData.allergies || null,
          medicalConditions: petData.medicalConditions || null,
        })
        .returning({ id: pets.id });

      // 3) Abrir la ficha del paciente en la clínica.
      const [patient] = await tx
        .insert(clinicPatients)
        .values({
          clinicId,
          petId: pet.id,
          clinicOwnerId,
          fileNumber: data.fileNumber || null,
          chronicNotes: data.chronicNotes || null,
          primaryVetMemberId: data.primaryVetMemberId || null,
        })
        .returning({ id: clinicPatients.id });

      return { id: patient.id, petId: pet.id, clinicOwnerId };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "No pudimos registrar al paciente. Inténtalo otra vez." },
      { status: 500 },
    );
  }
}
