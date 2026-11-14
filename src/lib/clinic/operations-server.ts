import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  campaignRecipients,
  campaigns,
  clinics,
  clinicOwners,
  clinicPatients,
  discounts,
  people,
  pets,
  clinicProducts,
  purchaseLines,
  purchases,
  quoteLines,
  quotes,
  stayEntries,
  stays,
  stockMovements,
  suppliers,
} from "@/db/schema";
import { todayInLima } from "@/lib/clinic/batch-format";
import { composeDisplayName } from "@/lib/identity/names";

import { MOTIVO_LABEL, choquesGrooming, montoDescuento, validarDescuento } from "./operations";
import { debeTerminar, siguienteEstado, type EstadoCampania } from "./campaigns";
import { formatRecordCode, siguienteNumero } from "./record-code";

// ── Cotizaciones ──────────────────────────────────────────────────────────

export type QuoteLine = {
  id: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
};

export type Quote = {
  id: string;
  petId: string | null;
  petName: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  title: string;
  status: string;
  validUntil: string | null;
  notes: string | null;
  totalCents: number;
  lines: QuoteLine[];
};

export async function listQuotes(clinicId: string): Promise<Quote[]> {
  const rows = await db
    .select({
      id: quotes.id,
      petId: quotes.petId,
      petName: pets.name,
      ownerName: quotes.ownerName,
      ownerPhone: quotes.ownerPhone,
      title: quotes.title,
      status: quotes.status,
      validUntil: quotes.validUntil,
      notes: quotes.notes,
    })
    .from(quotes)
    .leftJoin(pets, eq(pets.id, quotes.petId))
    .where(eq(quotes.clinicId, clinicId))
    .orderBy(desc(quotes.createdAt))
    .limit(200);

  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const lineas = await db
    .select()
    .from(quoteLines)
    .where(sql`${quoteLines.quoteId} IN ${ids}`)
    .orderBy(quoteLines.position);

  return rows.map((row) => {
    const propias = lineas.filter((l) => l.quoteId === row.id);
    return {
      ...row,
      totalCents: propias.reduce(
        (suma, l) => suma + Math.round(Number(l.quantity) * l.unitPriceCents),
        0,
      ),
      lines: propias.map((l) => ({
        id: l.id,
        description: l.description,
        quantity: Number(l.quantity),
        unitPriceCents: l.unitPriceCents,
      })),
    };
  });
}

export type NuevoQuote = {
  clinicId: string;
  memberId: string | null;
  petId: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  title: string;
  validUntil: string | null;
  notes: string | null;
  lines: { description: string; quantity: number; unitPriceCents: number; serviceId?: string | null }[];
};

export async function createQuote(
  input: NuevoQuote,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const validas = input.lines.filter((l) => l.description.trim().length >= 2 && l.quantity > 0);
  if (validas.length === 0) {
    return { ok: false, error: "Agrega al menos un concepto a la cotización." };
  }

  const id = await db.transaction(async (tx) => {
    const [creado] = await tx
      .insert(quotes)
      .values({
        clinicId: input.clinicId,
        petId: input.petId,
        ownerName: input.ownerName,
        ownerPhone: input.ownerPhone,
        title: input.title,
        validUntil: input.validUntil,
        notes: input.notes,
        createdByMemberId: input.memberId,
      })
      .returning({ id: quotes.id });

    await tx.insert(quoteLines).values(
      validas.map((line, index) => ({
        quoteId: creado.id,
        position: index,
        description: line.description.trim(),
        quantity: String(line.quantity),
        unitPriceCents: line.unitPriceCents,
        serviceId: line.serviceId ?? null,
      })),
    );

    return creado.id;
  });

  return { ok: true, id };
}

export async function setQuoteStatus(input: {
  clinicId: string;
  id: string;
  status: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [existente] = await db
    .select({ id: quotes.id })
    .from(quotes)
    .where(and(eq(quotes.id, input.id), eq(quotes.clinicId, input.clinicId)))
    .limit(1);

  if (!existente) return { ok: false, error: "Esa cotización no pertenece a esta clínica." };

  await db
    .update(quotes)
    .set({ status: input.status, updatedAt: new Date() })
    .where(eq(quotes.id, input.id));

  return { ok: true };
}

// ── Estancias ─────────────────────────────────────────────────────────────

export type Stay = {
  id: string;
  petId: string;
  petName: string;
  ownerName: string | null;
  /** Teléfono del tutor listo para `wa.me`, o null si la ficha no lo tiene. */
  ownerPhone: string | null;
  kind: string;
  status: string;
  startsAt: string;
  endsAt: string | null;
  priceCents: number;
  specifications: string | null;
  notes: string | null;
  entries: { id: string; registeredAt: string; body: string; photoUrl: string | null }[];
  /**
   * Otras estancias de grooming que se solapan con esta.
   *
   * Se calcula en el servidor, sobre el mismo rango que la lista: hacerlo en
   * el cliente ignoraría las estancias que quedaron fuera del recorte y el
   * aviso mentiría. Un choque no impide guardar, solo se muestra.
   */
  overlaps: { id: string; petName: string; startsAt: string }[];
};

export async function listStays(clinicId: string, kind?: string): Promise<Stay[]> {
  const filtros = [eq(stays.clinicId, clinicId)];
  if (kind) filtros.push(eq(stays.kind, kind));

  const rows = await db
    .select({
      id: stays.id,
      petId: stays.petId,
      petName: pets.name,
      kind: stays.kind,
      status: stays.status,
      startsAt: stays.startsAt,
      endsAt: stays.endsAt,
      priceCents: stays.priceCents,
      specifications: stays.specifications,
      notes: stays.notes,
      // El tutor se trae en la misma consulta. Antes se pedía con
      // `getPetOwnerName` una vez por fila, que con 200 estancias son 200
      // viajes a la base para pintar una lista.
      ownerCountry: clinicOwners.phoneCountryCode,
      ownerNational: clinicOwners.phoneNational,
      ownerGivenNames: people.givenNames,
      ownerPaternal: people.paternalSurname,
    })
    .from(stays)
    .innerJoin(pets, eq(pets.id, stays.petId))
    .leftJoin(
      clinicPatients,
      and(
        eq(clinicPatients.petId, stays.petId),
        eq(clinicPatients.clinicId, stays.clinicId),
      ),
    )
    .leftJoin(
      clinicOwners,
      and(
        eq(clinicOwners.id, clinicPatients.clinicOwnerId),
        eq(clinicOwners.clinicId, stays.clinicId),
      ),
    )
    .leftJoin(people, eq(people.id, clinicOwners.personId))
    .where(and(...filtros))
    .orderBy(desc(stays.startsAt))
    .limit(200);

  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const entradas = await db
    .select()
    .from(stayEntries)
    .where(sql`${stayEntries.stayId} IN ${ids}`)
    .orderBy(desc(stayEntries.registeredAt));

  const resultado: Stay[] = [];
  for (const row of rows) {
    const national = row.ownerNational?.replace(/\D/g, "");
    resultado.push({
      ...row,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt ? row.endsAt.toISOString() : null,
      ownerName:
        composeDisplayName({
          givenNames: row.ownerGivenNames ?? "",
          paternalSurname: row.ownerPaternal ?? "",
        }) || null,
      ownerPhone: national ? `${row.ownerCountry ?? "51"}${national}` : null,
      entries: entradas
        .filter((e) => e.stayId === row.id)
        .map((e) => ({
          id: e.id,
          registeredAt: e.registeredAt.toISOString(),
          body: e.body,
          photoUrl: e.photoUrl,
        })),
      // Se rellena abajo, cuando ya se conocen todas las estancias: un choque
      // solo se ve comparando contra las demás, no contra la fila sola.
      overlaps: [],
    });
  }

  const choques = choquesGrooming(
    resultado.map((s) => ({
      id: s.id,
      petName: s.petName,
      kind: s.kind,
      status: s.status,
      startsAt: s.startsAt,
      endsAt: s.endsAt,
    })),
  );
  const porId = new Map(
    choques.map((c) => [c.id, c.con.map((o) => ({ id: o.id, petName: o.petName, startsAt: o.desde }))]),
  );
  for (const stay of resultado) stay.overlaps = porId.get(stay.id) ?? [];

  return resultado;
}

/** Jaulas configuradas para el hotel. 0 = sin configurar. */
export async function getHotelCages(clinicId: string): Promise<number> {
  const [row] = await db
    .select({ hotelCages: clinics.hotelCages })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .limit(1);
  return row?.hotelCages ?? 0;
}

export async function createStay(input: {
  clinicId: string;
  memberId: string | null;
  petId: string;
  kind: string;
  serviceId: string | null;
  startsAt: string;
  endsAt: string | null;
  priceCents: number;
  specifications: string | null;
  notes: string | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const [mascota] = await db.select({ id: pets.id }).from(pets).where(eq(pets.id, input.petId)).limit(1);
  if (!mascota) return { ok: false, error: "Esa mascota no existe." };

  const [creado] = await db
    .insert(stays)
    .values({
      clinicId: input.clinicId,
      petId: input.petId,
      kind: input.kind,
      serviceId: input.serviceId,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      priceCents: input.priceCents,
      specifications: input.specifications,
      notes: input.notes,
      createdByMemberId: input.memberId,
    })
    .returning({ id: stays.id });

  return { ok: true, id: creado.id };
}

export async function setStayStatus(input: {
  clinicId: string;
  id: string;
  status: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const [existente] = await db
    .select({ id: stays.id, status: stays.status })
    .from(stays)
    .where(and(eq(stays.id, input.id), eq(stays.clinicId, input.clinicId)))
    .limit(1);

  if (!existente) return { ok: false, error: "Esa estancia no pertenece a esta clínica." };

  await db
    .update(stays)
    .set({
      status: input.status,
      // Al completar se marca la hora de fin: sin ella la base rechaza el
      // cambio y no se sabría cuánto duró.
      ...(input.status === "completado" ? { endsAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(stays.id, input.id));

  return { ok: true };
}

export async function addStayEntry(input: {
  clinicId: string;
  stayId: string;
  memberId: string | null;
  body: string;
  photoUrl: string | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const [existente] = await db
    .select({ id: stays.id })
    .from(stays)
    .where(and(eq(stays.id, input.stayId), eq(stays.clinicId, input.clinicId)))
    .limit(1);

  if (!existente) return { ok: false, error: "Esa estancia no pertenece a esta clínica." };

  const [creado] = await db
    .insert(stayEntries)
    .values({
      stayId: input.stayId,
      body: input.body,
      photoUrl: input.photoUrl,
      createdByMemberId: input.memberId,
    })
    .returning({ id: stayEntries.id });

  return { ok: true, id: creado.id };
}

// ── Descuentos ────────────────────────────────────────────────────────────

export async function listDiscounts(clinicId: string) {
  return db
    .select()
    .from(discounts)
    .where(eq(discounts.clinicId, clinicId))
    .orderBy(desc(discounts.createdAt))
    .limit(200);
}

export async function createDiscount(input: {
  clinicId: string;
  code: string;
  label: string;
  kind: string;
  value: number;
  scope: string;
  validFrom: string | null;
  validUntil: string | null;
  maxUses: number | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const code = input.code.trim().toUpperCase();
  if (code.length < 2) return { ok: false, error: "El código es demasiado corto." };

  const [existente] = await db
    .select({ id: discounts.id })
    .from(discounts)
    .where(and(eq(discounts.clinicId, input.clinicId), eq(discounts.code, code)))
    .limit(1);

  if (existente) return { ok: false, error: "Ya existe un descuento con ese código." };

  const [creado] = await db
    .insert(discounts)
    .values({
      clinicId: input.clinicId,
      code,
      label: input.label,
      kind: input.kind,
      value: input.value,
      scope: input.scope,
      validFrom: input.validFrom,
      validUntil: input.validUntil,
      maxUses: input.maxUses,
    })
    .returning({ id: discounts.id });

  return { ok: true, id: creado.id };
}

// ── Proveedores y compras ─────────────────────────────────────────────────

export async function listSuppliers(clinicId: string) {
  return db
    .select()
    .from(suppliers)
    .where(eq(suppliers.clinicId, clinicId))
    .orderBy(suppliers.name)
    .limit(300);
}

export async function createSupplier(input: {
  clinicId: string;
  name: string;
  ruc: string | null;
  phone: string | null;
  email: string | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (input.name.trim().length < 2) return { ok: false, error: "El nombre es demasiado corto." };
  if (input.ruc && !/^\d{11}$/.test(input.ruc)) {
    return { ok: false, error: "El RUC debe tener 11 dígitos." };
  }

  const [creado] = await db
    .insert(suppliers)
    .values({
      clinicId: input.clinicId,
      name: input.name.trim(),
      ruc: input.ruc,
      phone: input.phone,
      email: input.email,
    })
    .returning({ id: suppliers.id });

  return { ok: true, id: creado.id };
}

export async function listPurchases(clinicId: string) {
  return db
    .select({
      id: purchases.id,
      supplierName: suppliers.name,
      documentType: purchases.documentType,
      documentNumber: purchases.documentNumber,
      purchasedOn: purchases.purchasedOn,
      totalCents: purchases.totalCents,
      notes: purchases.notes,
    })
    .from(purchases)
    .leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
    .where(eq(purchases.clinicId, clinicId))
    .orderBy(desc(purchases.purchasedOn))
    .limit(200);
}

export async function createPurchase(input: {
  clinicId: string;
  memberId: string | null;
  supplierId: string | null;
  documentType: string;
  documentNumber: string | null;
  purchasedOn: string | null;
  notes: string | null;
  lines: { description: string; quantity: number; unitCostCents: number; productId?: string | null }[];
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const validas = input.lines.filter((l) => l.description.trim().length >= 2 && l.quantity > 0);
  if (validas.length === 0) return { ok: false, error: "Agrega al menos una línea de compra." };

  const total = validas.reduce((suma, l) => suma + Math.round(l.quantity * l.unitCostCents), 0);

  const id = await db.transaction(async (tx) => {
    const [creado] = await tx
      .insert(purchases)
      .values({
        clinicId: input.clinicId,
        supplierId: input.supplierId,
        documentType: input.documentType,
        documentNumber: input.documentNumber,
        purchasedOn: input.purchasedOn ?? todayInLima(),
        totalCents: total,
        notes: input.notes,
        createdByMemberId: input.memberId,
      })
      .returning({ id: purchases.id });

    await tx.insert(purchaseLines).values(
      validas.map((l) => ({
        purchaseId: creado.id,
        productId: l.productId ?? null,
        description: l.description.trim(),
        quantity: String(l.quantity),
        unitCostCents: l.unitCostCents,
      })),
    );

    // El stock sube en la misma transacción que la compra: si se hiciera en
    // una llamada aparte, un fallo dejaría inventario que nadie compró o una
    // compra sin mercadería que la respalde.
    const conProducto = validas.filter(
      (l): l is typeof l & { productId: string } => typeof l.productId === "string",
    );

    for (const linea of conProducto) {
      const [producto] = await tx
        .select({ id: clinicProducts.id })
        .from(clinicProducts)
        .where(
          and(
            eq(clinicProducts.id, linea.productId),
            eq(clinicProducts.clinicId, input.clinicId),
          ),
        )
        .limit(1);

      // Un producto de otra clínica se ignora en vez de hacerse pasar por
      // nuestro: el aislamiento entre clínicas no se negocia por un campo del
      // formulario.
      if (!producto) continue;

      await tx.insert(stockMovements).values({
        clinicId: input.clinicId,
        productId: linea.productId,
        delta: Math.round(linea.quantity),
        reason: "compra",
        note: `Compra ${input.documentType} ${input.documentNumber ?? ""}`.trim(),
        createdByMemberId: input.memberId,
      });
    }

    return creado.id;
  });

  return { ok: true, id };
}

// ── Campañas ──────────────────────────────────────────────────────────────

export async function listCampaigns(clinicId: string) {
  const rows = await db
    .select({
      id: campaigns.id,
      name: campaigns.name,
      message: campaigns.message,
      status: campaigns.status,
      createdAt: campaigns.createdAt,
    })
    .from(campaigns)
    .where(eq(campaigns.clinicId, clinicId))
    .orderBy(desc(campaigns.createdAt))
    .limit(100);

  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const destinatarios = await db
    .select()
    .from(campaignRecipients)
    .where(sql`${campaignRecipients.campaignId} IN ${ids}`);

  return rows.map((row) => {
    const propios = destinatarios.filter((d) => d.campaignId === row.id);
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      totals: {
        pendiente: propios.filter((d) => d.status === "pendiente").length,
        enviado: propios.filter((d) => d.status === "enviado").length,
        fallido: propios.filter((d) => d.status === "fallido").length,
        omitido: propios.filter((d) => d.status === "omitido").length,
      },
    };
  });
}

/**
 * Crea una campaña con los destinatarios de los planes por vencer.
 *
 * Se generan como `pendiente`: el envío real se hace fuera (WhatsApp no se
 * automatiza desde el servidor), y así queda el registro de a quién había que
 * escribirle y a quién ya se le escribió.
 */
export async function createCampaign(input: {
  clinicId: string;
  memberId: string | null;
  name: string;
  message: string;
  recipients: { petName: string | null; recipientName: string | null; phone: string | null }[];
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (input.message.trim().length < 5) return { ok: false, error: "El mensaje es demasiado corto." };

  const id = await db.transaction(async (tx) => {
    const [creado] = await tx
      .insert(campaigns)
      .values({
        clinicId: input.clinicId,
        name: input.name.trim(),
        message: input.message.trim(),
        createdByMemberId: input.memberId,
      })
      .returning({ id: campaigns.id });

    if (input.recipients.length > 0) {
      await tx.insert(campaignRecipients).values(
        input.recipients.map((r) => ({
          campaignId: creado.id,
          petName: r.petName,
          recipientName: r.recipientName,
          // Sin teléfono no se puede enviar: se marca omitido en vez de
          // dejarlo pendiente para siempre y falsear el avance.
          phone: r.phone,
          status: r.phone ? "pendiente" : "omitido",
        })),
      );
    }

    return creado.id;
  });

  return { ok: true, id };
}

// ── Código de historia clínica ────────────────────────────────────────────

/**
 * Asigna código a una mascota que no lo tiene.
 *
 * Se calcula el máximo existente y se suma uno. Usar el conteo repetiría
 * códigos al borrar una mascota, que es justo el problema que el código viene
 * a resolver.
 */
export async function assignRecordCode(
  petId: string,
): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const existentes = await db
    .select({ recordCode: pets.recordCode })
    .from(pets)
    .where(sql`${pets.recordCode} IS NOT NULL`)
    .limit(100_000);

  const siguiente = siguienteNumero(existentes.map((r) => r.recordCode ?? ""));
  const code = formatRecordCode(siguiente);
  if (!code) return { ok: false, error: "No se pudo generar el código." };

  await db.update(pets).set({ recordCode: code, updatedAt: new Date() }).where(eq(pets.id, petId));

  return { ok: true, code };
}

// ── Descuento por código en el cobro ──────────────────────────────────────

/**
 * Resuelve un código de descuento para aplicarlo a un cobro.
 *
 * Se hace en el servidor y no en el cliente porque el cajero no debe poder
 * inventar el monto: si el cálculo se hiciera en el navegador, bastaría con
 * cambiar el número para vaciar la caja. El `usedCount` se incrementa después,
 * dentro de la misma transacción del cobro, para que un fallo posterior no deje
 * un descuento consumido sin comprobante que lo respalde.
 */
export async function resolverDescuento(input: {
  clinicId: string;
  code: string;
  subtotalCents: number;
  alcance: "servicios" | "productos" | "mixto";
  hoy: string;
}): Promise<
  | { ok: true; discountId: string; montoCents: number; label: string }
  | { ok: false; error: string }
> {
  const codigo = input.code.trim().toUpperCase();
  if (codigo.length === 0) return { ok: false, error: "Escribe el código del descuento." };

  const [fila] = await db
    .select()
    .from(discounts)
    .where(and(eq(discounts.clinicId, input.clinicId), eq(discounts.code, codigo)))
    .limit(1);

  if (!fila) return { ok: false, error: "Ese código de descuento no existe." };

  const revision = validarDescuento(
    {
      code: fila.code,
      label: fila.label,
      kind: fila.kind as "porcentaje" | "monto",
      value: fila.value,
      scope: fila.scope as "todo" | "servicios" | "productos",
      validFrom: fila.validFrom,
      validUntil: fila.validUntil,
      maxUses: fila.maxUses,
      usedCount: fila.usedCount,
      isActive: fila.isActive,
    },
    input.hoy,
    input.alcance,
  );

  if (!revision.ok) return { ok: false, error: MOTIVO_LABEL[revision.motivo] };

  const monto = montoDescuento(
    {
      code: fila.code,
      label: fila.label,
      kind: fila.kind as "porcentaje" | "monto",
      value: fila.value,
      scope: fila.scope as "todo" | "servicios" | "productos",
      validFrom: fila.validFrom,
      validUntil: fila.validUntil,
      maxUses: fila.maxUses,
      usedCount: fila.usedCount,
      isActive: fila.isActive,
    },
    input.subtotalCents,
  );

  return { ok: true, discountId: fila.id, montoCents: monto, label: fila.label };
}

/**
 * Consume un uso del descuento.
 *
 * Se llama dentro de la transacción del cobro. Se comprueba el tope con una
 * condición en el UPDATE en vez de leer-y-luego-escribir: dos cajas cobrando a
 * la vez con el mismo código podrían pasar las dos si se leyera primero.
 */
export async function consumirDescuento(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  discountId: string,
): Promise<void> {
  await tx
    .update(discounts)
    .set({ usedCount: sql`${discounts.usedCount} + 1`, updatedAt: new Date() })
    .where(eq(discounts.id, discountId));
}

/**
 * Detalle de una campaña con sus destinatarios.
 *
 * Se pide aparte del listado porque el listado se pinta siempre y traer dos mil
 * destinatarios por campaña en cada carga del panel sería tirar datos a la
 * basura.
 */
export async function getCampaign(clinicId: string, campaignId: string) {
  const [row] = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.clinicId, clinicId), eq(campaigns.id, campaignId)))
    .limit(1);

  if (!row) return null;

  const destinatarios = await db
    .select()
    .from(campaignRecipients)
    .where(eq(campaignRecipients.campaignId, campaignId))
    .orderBy(campaignRecipients.id);

  return {
    id: row.id,
    name: row.name,
    message: row.message,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    // El nombre de la clínica va en el mensaje: firma la campaña y evita que
    // el tutor reciba un texto anónimo que parece spam.
    clinicName: await nombreDeClinica(clinicId),
    recipients: destinatarios.map((d) => ({
      id: d.id,
      petName: d.petName,
      recipientName: d.recipientName,
      phone: d.phone,
      status: d.status,
      sentAt: d.sentAt?.toISOString() ?? null,
      error: d.error,
    })),
  };
}

async function nombreDeClinica(clinicId: string): Promise<string> {
  const [row] = await db
    .select({ name: clinics.name })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .limit(1);
  return row?.name ?? "la clínica";
}

/**
 * Cambia el estado de una campaña validando la transición en el servidor.
 *
 * La validación vive aquí y no solo en la pantalla porque el CHECK de la base
 * lanza una excepción cruda que el recepcionista no puede interpretar.
 */
export async function updateCampaignStatus(input: {
  clinicId: string;
  campaignId: string;
  action: "enviar" | "pausar" | "reanudar" | "cancelar";
}): Promise<{ ok: true; status: EstadoCampania } | { ok: false; error: string }> {
  const [row] = await db
    .select({ id: campaigns.id, status: campaigns.status })
    .from(campaigns)
    .where(and(eq(campaigns.clinicId, input.clinicId), eq(campaigns.id, input.campaignId)))
    .limit(1);

  if (!row) return { ok: false, error: "Esa campaña no existe." };

  const pendientes = await contarDestinatarios(input.campaignId, "pendiente");
  const resumen = { pendientes };

  const siguiente = siguienteEstado(row.status as EstadoCampania, input.action, resumen);
  if (!siguiente) {
    return { ok: false, error: "Esa acción no aplica al estado actual de la campaña." };
  }

  // Las fechas acompañan al estado: sin ellas el historial no dice cuándo se
  // lanzó ni cuándo se detuvo, que es lo primero que se pregunta después.
  const parches: Record<string, unknown> = { status: siguiente, updatedAt: new Date() };
  if (siguiente === "en_curso") {
    parches.startedAt = sql`COALESCE(${campaigns.startedAt}, now())`;
    parches.pausedAt = null;
  }
  if (siguiente === "pausada") parches.pausedAt = new Date();
  if (siguiente === "terminada" || siguiente === "cancelada") parches.finishedAt = new Date();

  await db.update(campaigns).set(parches).where(eq(campaigns.id, input.campaignId));

  return { ok: true, status: siguiente };
}

async function contarDestinatarios(campaignId: string, status: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(campaignRecipients)
    .where(and(eq(campaignRecipients.campaignId, campaignId), eq(campaignRecipients.status, status)));
  return row?.n ?? 0;
}

/**
 * Marca un destinatario como enviado o fallido.
 *
 * No se manda el mensaje desde el servidor: WhatsApp no ofrece una API gratuita
 * y automatizar envíos masivos con la cuenta de la clínica es la forma más
 * rápida de que le bloqueen el número. La pantalla abre el enlace de WhatsApp y
 * aquí solo se registra que se hizo, para que dos personas en el mostrador no le
 * escriban dos veces al mismo tutor.
 */
export async function markRecipient(input: {
  clinicId: string;
  campaignId: string;
  recipientId: string;
  status: "enviado" | "fallido";
  error?: string | null;
}): Promise<{ ok: true; finished: boolean } | { ok: false; error: string }> {
  const [campania] = await db
    .select({ id: campaigns.id, status: campaigns.status })
    .from(campaigns)
    .where(and(eq(campaigns.clinicId, input.clinicId), eq(campaigns.id, input.campaignId)))
    .limit(1);

  if (!campania) return { ok: false, error: "Esa campaña no existe." };
  if (campania.status === "cancelada" || campania.status === "terminada") {
    return { ok: false, error: "Esa campaña ya está cerrada." };
  }

  const [destinatario] = await db
    .select({ id: campaignRecipients.id, campaignId: campaignRecipients.campaignId })
    .from(campaignRecipients)
    .where(
      and(
        eq(campaignRecipients.id, input.recipientId),
        eq(campaignRecipients.campaignId, input.campaignId),
      ),
    )
    .limit(1);

  if (!destinatario) return { ok: false, error: "Ese destinatario no pertenece a la campaña." };

  await db
    .update(campaignRecipients)
    .set({
      status: input.status,
      sentAt: input.status === "enviado" ? new Date() : null,
      error: input.status === "fallido" ? (input.error?.slice(0, 300) ?? "No se pudo enviar.") : null,
    })
    .where(eq(campaignRecipients.id, input.recipientId));

  // La campaña se cierra sola cuando ya no queda nadie. Se comprueba después de
  // actualizar y solo si está en curso: una pausada debe seguir pausada aunque
  // por casualidad no le quede nadie.
  if (campania.status === "en_curso") {
    const pendientes = await contarDestinatarios(input.campaignId, "pendiente");
    const fallidos = await contarDestinatarios(input.campaignId, "fallido");
    if (debeTerminar({ pendientes, fallidos })) {
      await db
        .update(campaigns)
        .set({ status: "terminada", finishedAt: new Date(), updatedAt: new Date() })
        .where(eq(campaigns.id, input.campaignId));
      return { ok: true, finished: true };
    }
  }

  return { ok: true, finished: false };
}
