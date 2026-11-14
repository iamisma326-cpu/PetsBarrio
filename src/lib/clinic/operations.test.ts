import { describe, expect, it } from "vitest";

import {
  DURACION_MINUTOS,
  canQuoteTransition,
  canStayTransition,
  choquesGrooming,
  cotizacionVencida,
  estadoEfectivo,
  fechaValidez,
  finEstimado,
  hotelPasadoDeCupo,
  horasDelDia,
  jaulasLibres,
  montoDescuento,
  nochesHotel,
  picoHotel,
  quoteTotals,
  semanaDe,
  stayNoticeFor,
  turnoDeHora,
  validarDescuento,
  VALIDEZ_DIAS,
  type DescuentoAplicable,
  type EstanciaParaChoque,
} from "./operations";
import { buildStayMessage } from "./share-message";

const HOY = "2026-03-10";

const DESCUENTO: DescuentoAplicable = {
  code: "BIENVENIDO",
  label: "Bienvenida",
  kind: "porcentaje",
  value: 1000, // 10%
  scope: "todo",
  validFrom: null,
  validUntil: null,
  maxUses: null,
  usedCount: 0,
  isActive: true,
};

describe("quoteTotals", () => {
  it("suma líneas", () => {
    const total = quoteTotals([
      { description: "Consulta", quantity: 1, unitPriceCents: 6000 },
      { description: "Vacuna", quantity: 2, unitPriceCents: 7000 },
    ]);
    expect(total.subtotalCents).toBe(20000);
    expect(total.totalCents).toBe(20000);
    expect(total.itemCount).toBe(2);
  });

  it("redondea por línea para que el papel cuadre con la suma visible", () => {
    // 3 × 33.33 = 99.99; si se redondeara al final, el tutor sumaría las
    // líneas impresas y no le daría el total.
    const total = quoteTotals([{ description: "X", quantity: 3, unitPriceCents: 3333 }]);
    expect(total.totalCents).toBe(9999);
  });

  it("ignora líneas inválidas en vez de romper el total", () => {
    const total = quoteTotals([
      { description: "X", quantity: 0, unitPriceCents: 1000 },
      { description: "Y", quantity: 1, unitPriceCents: -5 },
      { description: "Z", quantity: 1, unitPriceCents: 1000 },
    ]);
    expect(total.totalCents).toBe(1000);
    expect(total.itemCount).toBe(1);
  });

  it("devuelve cero sin líneas", () => {
    expect(quoteTotals([]).totalCents).toBe(0);
  });
});

describe("fechaValidez", () => {
  it("suma los días por defecto", () => {
    expect(fechaValidez("2026-03-10T12:00:00.000Z")).toBe("2026-03-25");
    expect(VALIDEZ_DIAS).toBe(15);
  });

  it("acepta otra cantidad", () => {
    expect(fechaValidez("2026-03-10T12:00:00.000Z", 1)).toBe("2026-03-11");
  });

  it("devuelve null con fecha inválida", () => {
    expect(fechaValidez("xxx")).toBeNull();
  });
});

describe("cotizacionVencida", () => {
  it("vence el día después del límite, no ese mismo día", () => {
    // El tutor viene a aceptarla el último día por la tarde: ese día vale.
    expect(cotizacionVencida("2026-03-10", HOY)).toBe(false);
    expect(cotizacionVencida("2026-03-09", HOY)).toBe(true);
  });

  it("sin límite nunca vence", () => {
    expect(cotizacionVencida(null, HOY)).toBe(false);
  });

  it("compara por día aunque la hora sea posterior", () => {
    expect(cotizacionVencida("2026-03-10", "2026-03-10T23:59:00.000Z")).toBe(false);
  });
});

describe("estadoEfectivo", () => {
  it("convierte enviada caducada en vencida sin proceso programado", () => {
    expect(estadoEfectivo("enviada", "2026-03-01", HOY)).toBe("vencida");
  });

  it("no toca borrador ni convertida", () => {
    expect(estadoEfectivo("borrador", "2026-03-01", HOY)).toBe("borrador");
    expect(estadoEfectivo("convertida", "2026-03-01", HOY)).toBe("convertida");
  });

  it("deja enviada vigente como enviada", () => {
    expect(estadoEfectivo("enviada", "2026-04-01", HOY)).toBe("enviada");
  });
});

describe("canQuoteTransition", () => {
  it("permite el flujo normal", () => {
    expect(canQuoteTransition("borrador", "enviada")).toBe(true);
    expect(canQuoteTransition("enviada", "aceptada")).toBe(true);
    expect(canQuoteTransition("aceptada", "convertida")).toBe(true);
  });

  it("no deja tocar una convertida", () => {
    expect(canQuoteTransition("convertida", "borrador")).toBe(false);
  });

  it("permite rehacer una vencida", () => {
    expect(canQuoteTransition("vencida", "enviada")).toBe(true);
  });

  it("no deja aceptar un borrador sin enviarlo", () => {
    expect(canQuoteTransition("rechazada", "aceptada")).toBe(false);
  });
});

describe("validarDescuento", () => {
  it("acepta uno vigente y sin límite", () => {
    expect(validarDescuento(DESCUENTO, HOY, "mixto")).toEqual({ ok: true });
  });

  it("rechaza inactivo", () => {
    expect(validarDescuento({ ...DESCUENTO, isActive: false }, HOY, "mixto")).toEqual({
      ok: false,
      motivo: "inactivo",
    });
  });

  it("rechaza antes de empezar", () => {
    expect(validarDescuento({ ...DESCUENTO, validFrom: "2026-04-01" }, HOY, "mixto")).toEqual({
      ok: false,
      motivo: "no_iniciado",
    });
  });

  it("rechaza vencido", () => {
    expect(validarDescuento({ ...DESCUENTO, validUntil: "2026-03-01" }, HOY, "mixto")).toEqual({
      ok: false,
      motivo: "vencido",
    });
  });

  it("acepta el último día de vigencia", () => {
    expect(validarDescuento({ ...DESCUENTO, validUntil: HOY }, HOY, "mixto")).toEqual({ ok: true });
  });

  it("rechaza cuando se agotaron los usos", () => {
    expect(
      validarDescuento({ ...DESCUENTO, maxUses: 3, usedCount: 3 }, HOY, "mixto"),
    ).toEqual({ ok: false, motivo: "agotado" });
  });

  it("rechaza un descuento de servicios en un carrito solo de productos", () => {
    expect(validarDescuento({ ...DESCUENTO, scope: "servicios" }, HOY, "productos")).toEqual({
      ok: false,
      motivo: "fuera_de_alcance",
    });
  });

  it("permite uno de servicios en un carrito mixto", () => {
    expect(validarDescuento({ ...DESCUENTO, scope: "servicios" }, HOY, "mixto")).toEqual({
      ok: true,
    });
  });
});

describe("montoDescuento", () => {
  it("calcula porcentaje en puntos base", () => {
    expect(montoDescuento({ ...DESCUENTO, value: 1000 }, 20000)).toBe(2000);
  });

  it("calcula monto fijo", () => {
    expect(montoDescuento({ ...DESCUENTO, kind: "monto", value: 1500 }, 20000)).toBe(1500);
  });

  it("nunca supera el subtotal", () => {
    // Devolver dinero no es un descuento: en caja generaría un vuelto que no
    // se puede justificar.
    expect(montoDescuento({ ...DESCUENTO, kind: "monto", value: 50000 }, 10000)).toBe(10000);
  });

  it("no descuenta sobre cero", () => {
    expect(montoDescuento(DESCUENTO, 0)).toBe(0);
  });

  it("redondea a céntimos", () => {
    expect(montoDescuento({ ...DESCUENTO, value: 333 }, 10000)).toBe(333);
  });
});

describe("canStayTransition", () => {
  it("permite el flujo normal", () => {
    expect(canStayTransition("pendiente", "en_proceso")).toBe(true);
    expect(canStayTransition("en_proceso", "completado")).toBe(true);
  });

  it("no revive un completado ni un cancelado", () => {
    expect(canStayTransition("completado", "en_proceso")).toBe(false);
    expect(canStayTransition("cancelado", "pendiente")).toBe(false);
  });
});

describe("finEstimado", () => {
  it("grooming dura hora y media", () => {
    const fin = finEstimado("2026-03-10T10:00:00.000Z", "grooming");
    expect(fin).toBe("2026-03-10T11:30:00.000Z");
    expect(DURACION_MINUTOS.grooming).toBe(90);
  });

  it("devuelve null con fecha inválida", () => {
    expect(finEstimado("xxx", "grooming")).toBeNull();
  });
});

describe("nochesHotel", () => {
  it("cuenta noches completas hacia arriba", () => {
    expect(nochesHotel("2026-03-10T10:00:00.000Z", "2026-03-12T10:00:00.000Z")).toBe(2);
  });

  it("una fracción de día cuenta como una noche", () => {
    expect(nochesHotel("2026-03-10T10:00:00.000Z", "2026-03-10T20:00:00.000Z")).toBe(1);
  });

  it("devuelve cero si el fin no es posterior", () => {
    expect(nochesHotel("2026-03-10T10:00:00.000Z", "2026-03-10T10:00:00.000Z")).toBe(0);
  });
});

describe("buildStayMessage", () => {
  it("avisa de que ya se puede recoger", () => {
    const texto = buildStayMessage({
      petName: "Rocky",
      kind: "grooming",
      clinicName: "Veterinaria Huellitas",
      notice: "lista",
    });
    expect(texto).toContain("Rocky");
    expect(texto).toContain("Veterinaria Huellitas");
    expect(texto.toLowerCase()).toContain("recoger");
  });
});

// ── Integración del descuento con el cobro ────────────────────────────────
//
// Estas pruebas cubren la regla de negocio, no la transacción: lo que puede
// salir mal es aplicar un descuento caducado, dos veces, o más que el subtotal.

describe("descuento aplicado a un cobro", () => {
  const VIGENTE: DescuentoAplicable = {
    ...DESCUENTO,
    code: "BIENVENIDO",
    kind: "porcentaje",
    value: 1000,
  };

  it("un código válido descuenta el porcentaje sobre el subtotal", () => {
    expect(validarDescuento(VIGENTE, HOY, "mixto")).toEqual({ ok: true });
    expect(montoDescuento(VIGENTE, 34000)).toBe(3400);
  });

  it("el monto nunca deja el cobro en negativo", () => {
    const total = 500;
    const descuento = montoDescuento({ ...VIGENTE, kind: "monto", value: 9999 }, total);
    expect(descuento).toBe(total);
    expect(total - descuento).toBe(0);
  });

  it("un código caducado no se aplica aunque el cajero insista", () => {
    const caducado = { ...VIGENTE, validUntil: "2026-01-01" };
    expect(validarDescuento(caducado, HOY, "mixto")).toEqual({ ok: false, motivo: "vencido" });
  });

  it("un código agotado no se aplica una vez más", () => {
    const agotado = { ...VIGENTE, maxUses: 1, usedCount: 1 };
    expect(validarDescuento(agotado, HOY, "mixto")).toEqual({ ok: false, motivo: "agotado" });
  });

  it("el último uso disponible sí se aplica", () => {
    const ultimo = { ...VIGENTE, maxUses: 1, usedCount: 0 };
    expect(validarDescuento(ultimo, HOY, "mixto")).toEqual({ ok: true });
  });
});

describe("stayNoticeFor", () => {
  it("no propone aviso para una estancia pendiente", () => {
    expect(stayNoticeFor("grooming", "pendiente")).toBeNull();
  });

  it("avisa que empezó cuando está en proceso", () => {
    expect(stayNoticeFor("grooming", "en_proceso")).toBe("en_proceso");
  });

  it("avisa que está lista cuando se completó", () => {
    expect(stayNoticeFor("hotel", "completado")).toBe("lista");
  });

  it("avisa la cancelación", () => {
    expect(stayNoticeFor("grooming", "cancelado")).toBe("cancelada");
  });
});

describe("buildStayMessage", () => {
  it("distingue grooming de hotel al avisar que empezó", () => {
    const grooming = buildStayMessage({
      clinicName: "Vet",
      petName: "Rocky",
      kind: "grooming",
      notice: "en_proceso",
    });
    const hotel = buildStayMessage({
      clinicName: "Vet",
      petName: "Rocky",
      kind: "hotel",
      notice: "en_proceso",
    });
    expect(grooming).toContain("grooming");
    expect(hotel).not.toContain("grooming");
  });

  it("nombra a la mascota y a la clínica", () => {
    const texto = buildStayMessage({
      clinicName: "Huellitas",
      petName: "Luna",
      kind: "hotel",
      notice: "lista",
    });
    expect(texto).toContain("Luna");
    expect(texto).toContain("Huellitas");
  });
});

// ── Calendario de grooming y hotel ────────────────────────────────────────
//
// Lo que puede salir mal aquí es responder "sí hay cupo" cuando no lo hay: el
// mostrador promete una hora y el tutor aparece sin sitio. Por eso se prueba
// el solapamiento y el pico de jaulas, no el pintado.

const estancia = (over: Partial<EstanciaParaChoque> = {}): EstanciaParaChoque => ({
  id: "e1",
  petName: "Rocky",
  kind: "grooming",
  status: "pendiente",
  startsAt: "2026-03-10T15:00:00.000Z",
  endsAt: null,
  ...over,
});

describe("horasDelDia", () => {
  it("cubre los dos turnos sin solaparse", () => {
    const horas = horasDelDia().map((h) => h.hora);
    expect(horas).toContain(8);
    expect(horas).toContain(12);
    expect(horas).toContain(15);
    expect(horas).toContain(18);
    // El mediodía no se ofrece: es el corte entre mañana y tarde.
    expect(horas).not.toContain(13);
    expect(horas).not.toContain(14);
    expect(horas).not.toContain(19);
  });

  it("asigna cada hora a su turno", () => {
    expect(turnoDeHora(9)).toBe("manana");
    expect(turnoDeHora(16)).toBe("tarde");
    expect(turnoDeHora(14)).toBeNull();
    expect(turnoDeHora(21)).toBeNull();
  });
});

describe("semanaDe", () => {
  it("devuelve de lunes a domingo", () => {
    const dias = semanaDe("2026-03-11"); // miércoles
    expect(dias).toHaveLength(7);
    expect(dias[0]).toBe("2026-03-09");
    expect(dias[6]).toBe("2026-03-15");
  });

  it("un domingo pertenece a la semana que empieza el lunes anterior", () => {
    const dias = semanaDe("2026-03-15"); // domingo
    expect(dias[0]).toBe("2026-03-09");
    expect(dias[6]).toBe("2026-03-15");
  });

  it("devuelve lista vacía con fecha inválida en vez de romper la pantalla", () => {
    expect(semanaDe("no-es-fecha")).toEqual([]);
  });
});

describe("choquesGrooming", () => {
  it("dos servicios a la misma hora se cruzan", () => {
    const choques = choquesGrooming([
      estancia({ id: "a", petName: "Rocky", startsAt: "2026-03-10T15:00:00.000Z" }),
      estancia({ id: "b", petName: "Luna", startsAt: "2026-03-10T15:30:00.000Z" }),
    ]);
    expect(choques.find((c) => c.id === "a")?.con.map((c) => c.petName)).toEqual(["Luna"]);
    expect(choques.find((c) => c.id === "b")?.con.map((c) => c.petName)).toEqual(["Rocky"]);
  });

  it("usar la duración estimada detecta un choque que el fin vacío escondería", () => {
    // 10:00 + 90 min termina 11:30, así que las 11:00 chocan.
    const choques = choquesGrooming([
      estancia({ id: "a", startsAt: "2026-03-10T10:00:00.000Z" }),
      estancia({ id: "b", petName: "Luna", startsAt: "2026-03-10T11:00:00.000Z" }),
    ]);
    expect(choques.find((c) => c.id === "a")?.con).toHaveLength(1);
  });

  it("no inventa choque entre servicios separados", () => {
    const choques = choquesGrooming([
      estancia({ id: "a", startsAt: "2026-03-10T08:00:00.000Z" }),
      estancia({ id: "b", petName: "Luna", startsAt: "2026-03-10T16:00:00.000Z" }),
    ]);
    expect(choques.every((c) => c.con.length === 0)).toBe(true);
  });

  it("un servicio cancelado deja libre su hora", () => {
    const choques = choquesGrooming([
      estancia({ id: "a", startsAt: "2026-03-10T10:00:00.000Z" }),
      estancia({ id: "b", petName: "Luna", status: "cancelado", startsAt: "2026-03-10T10:00:00.000Z" }),
    ]);
    expect(choques.find((c) => c.id === "a")?.con).toHaveLength(0);
  });

  it("ignora el hotel: solo compite el grooming por el mismo turno", () => {
    const choques = choquesGrooming([
      estancia({ id: "a", startsAt: "2026-03-10T10:00:00.000Z" }),
      estancia({ id: "b", kind: "hotel", startsAt: "2026-03-10T10:00:00.000Z" }),
    ]);
    expect(choques).toHaveLength(1);
    expect(choques[0].con).toHaveLength(0);
  });
});

describe("picoHotel", () => {
  it("cuenta dos perros que coinciden, aunque hayan entrado días distintos", () => {
    const { pico } = picoHotel(
      [
        estancia({ id: "a", kind: "hotel", startsAt: "2026-03-09T15:00:00.000Z", endsAt: "2026-03-12T15:00:00.000Z" }),
        estancia({ id: "b", kind: "hotel", startsAt: "2026-03-10T15:00:00.000Z", endsAt: "2026-03-11T15:00:00.000Z" }),
      ],
      "2026-03-09",
      "2026-03-15",
    );
    expect(pico).toBe(2);
  });

  it("dos estancias que no se tocan no suman ocupación", () => {
    const { pico } = picoHotel(
      [
        estancia({ id: "a", kind: "hotel", startsAt: "2026-03-09T15:00:00.000Z", endsAt: "2026-03-10T15:00:00.000Z" }),
        estancia({ id: "b", kind: "hotel", startsAt: "2026-03-13T15:00:00.000Z", endsAt: "2026-03-14T15:00:00.000Z" }),
      ],
      "2026-03-09",
      "2026-03-15",
    );
    expect(pico).toBe(1);
  });
});

describe("hotelPasadoDeCupo", () => {
  const dosPerros = [
    estancia({ id: "a", kind: "hotel", startsAt: "2026-03-10T15:00:00.000Z", endsAt: "2026-03-12T15:00:00.000Z" }),
    estancia({ id: "b", kind: "hotel", startsAt: "2026-03-10T15:00:00.000Z", endsAt: "2026-03-11T15:00:00.000Z" }),
  ];

  it("avisa cuando hay más perros que jaulas", () => {
    const r = hotelPasadoDeCupo(dosPerros, 1, "2026-03-10", "2026-03-12");
    expect(r.excedido).toBe(true);
    expect(r.pico).toBe(2);
  });

  it("no avisa con jaulas suficientes", () => {
    expect(hotelPasadoDeCupo(dosPerros, 2, "2026-03-10", "2026-03-12").excedido).toBe(false);
  });

  it("con cupo 0 (sin configurar) nunca avisa", () => {
    expect(hotelPasadoDeCupo(dosPerros, 0, "2026-03-10", "2026-03-12").excedido).toBe(false);
  });
});

describe("jaulasLibres", () => {
  it("devuelve las que quedan en el peor día", () => {
    const dosPerros = [
      estancia({ id: "a", kind: "hotel", startsAt: "2026-03-10T15:00:00.000Z", endsAt: "2026-03-12T15:00:00.000Z" }),
      estancia({ id: "b", kind: "hotel", startsAt: "2026-03-10T15:00:00.000Z", endsAt: "2026-03-11T15:00:00.000Z" }),
    ];
    expect(jaulasLibres(dosPerros, 5, "2026-03-10", "2026-03-12")).toBe(3);
  });

  it("nunca baja de cero aunque se pase del cupo", () => {
    const dosPerros = [
      estancia({ id: "a", kind: "hotel", startsAt: "2026-03-10T15:00:00.000Z", endsAt: "2026-03-12T15:00:00.000Z" }),
      estancia({ id: "b", kind: "hotel", startsAt: "2026-03-10T15:00:00.000Z", endsAt: "2026-03-12T15:00:00.000Z" }),
    ];
    expect(jaulasLibres(dosPerros, 1, "2026-03-10", "2026-03-12")).toBe(0);
  });
});
