/**
 * Forma de los datos de tutores y mascotas, sin base de datos.
 *
 * Vive aparte de `owners.ts` porque ese archivo importa `server-only` y un test
 * no puede cargarlo. Separar el cálculo del acceso a datos permte probar la
 * única parte que puede equivocarse en silencio: el agrupado de mascotas.
 *
 * El bug que motivó esto fue devolver tutores sin la clave `pets`, que rompía
 * la pantalla con `owner.pets is undefined`.
 */

export type OwnerPet = {
  id: string;
  name: string;
  speciesCode: string;
  archived: boolean;
};

/** Teléfono en formato `wa.me` (`51` + dígitos) o null. */
export function ownerPhoneE164(
  countryCode: string | null,
  national: string | null,
): string | null {
  const digits = (national ?? "").replace(/\D/g, "");
  if (!digits) return null;
  return `${countryCode || "51"}${digits}`;
}

/**
 * Agrupa las mascotas por tutor.
 *
 * Todo tutor tiene entrada en el mapa, aunque su lista quede vacía, para que
 * `listOwners` nunca devuelva `pets: undefined`.
 *
 * Un `ownerId` nulo se descarta: son mascotas sin tutor asignado, que se
 * cuentan aparte con `countPetsWithoutOwner`.
 */
export function agruparMascotasPorTutor(
  filas: {
    ownerId: string | null;
    id: string;
    name: string;
    speciesCode: string;
    archivedAt: Date | null;
  }[],
): Map<string, OwnerPet[]> {
  const porTutor = new Map<string, OwnerPet[]>();
  for (const fila of filas) {
    if (!fila.ownerId) continue;
    const lista = porTutor.get(fila.ownerId) ?? [];
    lista.push({
      id: fila.id,
      name: fila.name,
      speciesCode: fila.speciesCode,
      archived: fila.archivedAt !== null,
    });
    porTutor.set(fila.ownerId, lista);
  }
  return porTutor;
}
