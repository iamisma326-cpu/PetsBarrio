import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicMembers, clinicRequests, clinics } from "@/db/schema";
import { esAdminActual } from "@/lib/platform/admin-server";
import { reviewRequestSchema } from "@/lib/validation/clinic-request";

export const runtime = "nodejs";

/**
 * Aprobar o rechazar una solicitud de clínica.
 *
 * Aprobar crea la clínica con estado `active`. El dueño de la clínica todavía
 * no existe: la persona que la pidió es un contacto, no una cuenta, así que la
 * clínica queda creada y el primer usuario que la reclame desde el panel se
 * vincula. Para no dejar una clínica sin nadie, se registra al aprobador como
 * `owner` provisional; el panel permite cambiarlo después.
 */
export async function POST(request: Request) {
  const admin = await esAdminActual();
  if (!admin.ok) {
    return NextResponse.json({ error: "Solo el equipo de VetBarrio puede revisar solicitudes." }, { status: 403 });
  }

  const parsed = reviewRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Revisa los datos." },
      { status: 400 },
    );
  }

  const { id, action, slug, plan, notes } = parsed.data;

  const [solicitud] = await db
    .select()
    .from(clinicRequests)
    .where(eq(clinicRequests.id, id))
    .limit(1);

  if (!solicitud) {
    return NextResponse.json({ error: "Esa solicitud no existe." }, { status: 404 });
  }
  if (solicitud.status !== "nueva") {
    return NextResponse.json({ error: "Esa solicitud ya fue revisada." }, { status: 409 });
  }

  if (action === "rechazar") {
    await db
      .update(clinicRequests)
      .set({
        status: "rechazada",
        reviewedBy: admin.email,
        reviewedAt: new Date(),
        reviewNotes: notes || null,
      })
      .where(eq(clinicRequests.id, id));
    return NextResponse.json({ ok: true });
  }

  // Aprobar: hace falta un identificador único. Se deriva del nombre si el
  // admin no eligió uno, y se comprueba antes para no fallar dentro de la
  // transacción con un error de índice único incomprensible.
  const slugBase =
    slug ??
    solicitud.clinicName
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60);

  let slugFinal = slugBase || "clinica";
  const [ocupado] = await db
    .select({ id: clinics.id })
    .from(clinics)
    .where(eq(clinics.slug, slugFinal))
    .limit(1);

  if (ocupado) {
    slugFinal = `${slugFinal}-${Date.now().toString(36).slice(-4)}`;
  }

  const clinicId = crypto.randomUUID();

  try {
    await db.transaction(async (tx) => {
      await tx.insert(clinics).values({
        id: clinicId,
        slug: slugFinal,
        name: solicitud.clinicName,
        email: solicitud.email,
        phone: solicitud.phone,
        ruc: solicitud.ruc,
        district: solicitud.city,
        status: "active",
        plan: plan ?? solicitud.planInterest ?? null,
        approvedAt: new Date(),
      });

      // El aprobador queda como dueño provisional para que la clínica no nazca
      // sin nadie que pueda entrar; el panel permite reasignarla después.
      if (admin.userId) {
        await tx.insert(clinicMembers).values({
          clinicId,
          userId: admin.userId,
          role: "owner",
          displayName: "VetBarrio (provisional)",
        });
      }

      await tx
        .update(clinicRequests)
        .set({
          status: "aprobada",
          createdClinicId: clinicId,
          reviewedBy: admin.email,
          reviewedAt: new Date(),
          reviewNotes: notes || null,
        })
        .where(eq(clinicRequests.id, id));
    });
  } catch {
    return NextResponse.json(
      { error: "No se pudo crear la clínica. Revisa los datos e inténtalo otra vez." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, clinicId, slug: slugFinal });
}

/** Cambia el estado de una clínica ya existente (suspender o reactivar). */
export async function PATCH(request: Request) {
  const admin = await esAdminActual();
  if (!admin.ok) {
    return NextResponse.json({ error: "Solo el equipo de VetBarrio puede cambiar el estado." }, { status: 403 });
  }

  const parsed = await request
    .json()
    .catch(() => null) as { id?: string; status?: string; plan?: string | null } | null;

  const id = parsed?.id;
  const status = parsed?.status;
  if (!id || !status || !["pending", "active", "suspended"].includes(status)) {
    return NextResponse.json({ error: "Datos de clínica inválidos." }, { status: 400 });
  }

  const [existente] = await db
    .select({ id: clinics.id })
    .from(clinics)
    .where(eq(clinics.id, id))
    .limit(1);

  if (!existente) {
    return NextResponse.json({ error: "Esa clínica no existe." }, { status: 404 });
  }

  await db
    .update(clinics)
    .set({
      status,
      ...(parsed?.plan !== undefined ? { plan: parsed.plan } : {}),
      ...(status === "active" ? { approvedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(clinics.id, id)));

  return NextResponse.json({ ok: true });
}
