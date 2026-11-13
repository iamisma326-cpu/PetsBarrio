import { NextResponse } from "next/server";

import { db } from "@/db/client";
import { clinicProducts, stockMovements } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { canManageCash, getClinicAccess } from "@/lib/clinic/access";
import { listProducts } from "@/lib/clinic/inventory";
import { createProductSchema } from "@/lib/validation/clinic";

export const runtime = "nodejs";

/** Busca el nombre de una restricción en un error y en sus causas anidadas. */
function mentionsConstraint(error: unknown, name: string, depth = 0): boolean {
  if (!error || depth > 5) return false;
  if (typeof error === "object") {
    const candidate = error as { message?: unknown; constraint?: unknown; cause?: unknown };
    if (String(candidate.constraint ?? "").includes(name)) return true;
    if (String(candidate.message ?? "").includes(name)) return true;
    return mentionsConstraint(candidate.cause, name, depth + 1);
  }
  return false;
}

/** Catálogo de productos de la clínica. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/products">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }

  const url = new URL(request.url);
  const search = url.searchParams.get("q") ?? undefined;
  const lowStockOnly = url.searchParams.get("low") === "1";

  const products = await listProducts(clinicId, { search, lowStockOnly });
  return NextResponse.json({ products });
}

/**
 * Crea un producto.
 *
 * El stock inicial no se escribe directo en `stock_current`: entra como
 * movimiento de compra, para que el historial explique de dónde salió.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/clinics/[clinicId]/products">,
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Debes iniciar sesión." }, { status: 401 });
  }

  const { clinicId } = await params;
  const access = await getClinicAccess(session.user.id, clinicId);
  if (!access) {
    return NextResponse.json({ error: "No tienes acceso a esta clínica." }, { status: 403 });
  }
  if (!canManageCash(access.role)) {
    return NextResponse.json(
      { error: "Solo el dueño de la clínica puede editar el inventario." },
      { status: 403 },
    );
  }

  const input = createProductSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: input.error.issues[0]?.message ?? "Revisa los datos." },
      { status: 400 },
    );
  }

  try {
    const productId = await db.transaction(async (tx) => {
      const [product] = await tx
        .insert(clinicProducts)
        .values({
          clinicId,
          name: input.data.name,
          sku: input.data.sku || null,
          category: input.data.category,
          unit: input.data.unit,
          priceCents: input.data.priceCents,
          costCents: input.data.costCents,
          stockMin: input.data.stockMin,
          expiresOn: input.data.expiresOn || null,
        })
        .returning({ id: clinicProducts.id });

      // El stock inicial entra como movimiento: el trigger actualiza la caché.
      if (input.data.initialStock > 0) {
        await tx.insert(stockMovements).values({
          clinicId,
          productId: product.id,
          delta: input.data.initialStock,
          reason: "compra",
          note: "Stock inicial",
          createdByMemberId: access.memberId,
        });
      }

      return product.id;
    });

    return NextResponse.json({ id: productId }, { status: 201 });
  } catch (error) {
    // El error de Drizzle envuelve la causa real: hay que recorrer la cadena
    // o el nombre de la restriccion no aparece en message.
    if (mentionsConstraint(error, "clinic_products_sku_unique")) {
      return NextResponse.json({ error: "Ese SKU ya existe en la clínica." }, { status: 409 });
    }
    console.error("[products] fallo al crear:", error);
    return NextResponse.json({ error: "No pudimos guardar el producto." }, { status: 500 });
  }
}
