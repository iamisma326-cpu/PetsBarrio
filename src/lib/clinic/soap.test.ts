import { describe, expect, it } from "vitest";

import { hasSoap, soapSections } from "./soap";

describe("soapSections", () => {
  it("devuelve los cuatro apartados en orden SOAP cuando están llenos", () => {
    const sections = soapSections({
      subjective: "El tutor refiere vómitos de dos días.",
      objective: "Deshidratación del 5 %, temperatura 39.1 °C.",
      assessment: "Gastroenteritis aguda.",
      planNotes: "Metoclopramida 0,5 mg/kg cada 8 h por 3 días.",
    });

    expect(sections.map((section) => section.key)).toEqual([
      "subjective",
      "objective",
      "assessment",
      "plan",
    ]);
    expect(sections.every((section) => !section.legacy)).toBe(true);
  });

  it("omite los apartados vacíos en vez de pintar títulos en blanco", () => {
    const sections = soapSections({
      subjective: "Control de peso.",
      objective: "",
      assessment: null,
      planNotes: "Repetir en un mes.",
    });

    expect(sections.map((section) => section.key)).toEqual(["subjective", "plan"]);
  });

  it("trata un apartado con solo espacios como vacío", () => {
    const sections = soapSections({ subjective: "   ", assessment: "Otitis externa." });

    expect(sections.map((section) => section.key)).toEqual(["assessment"]);
  });

  it("usa el diagnóstico antiguo como análisis cuando el apartado nuevo está vacío", () => {
    const sections = soapSections({ diagnosis: "Dermatitis alérgica." });
    const assessment = sections.find((section) => section.key === "assessment");

    expect(assessment?.value).toBe("Dermatitis alérgica.");
    expect(assessment?.legacy).toBe(true);
  });

  it("usa el tratamiento antiguo como plan cuando el apartado nuevo está vacío", () => {
    const sections = soapSections({ treatment: "Baño medicado semanal." });
    const plan = sections.find((section) => section.key === "plan");

    expect(plan?.value).toBe("Baño medicado semanal.");
    expect(plan?.legacy).toBe(true);
  });

  it("no repite el texto cuando hay apartado nuevo y campo antiguo a la vez", () => {
    // La migración copió diagnosis → assessment sin borrar el original. Si la
    // ficha leyera los dos, el mismo diagnóstico saldría dos veces.
    const sections = soapSections({
      assessment: "Gastroenteritis.",
      diagnosis: "Gastroenteritis.",
    });

    expect(sections.filter((section) => section.key === "assessment")).toHaveLength(1);
    expect(sections[0]?.legacy).toBe(false);
  });

  it("prefiere el apartado nuevo sobre el campo antiguo cuando difieren", () => {
    const sections = soapSections({
      assessment: "Diagnóstico corregido.",
      diagnosis: "Diagnóstico inicial.",
    });

    expect(sections[0]?.value).toBe("Diagnóstico corregido.");
  });

  it("devuelve lista vacía para una atención sin contenido clínico", () => {
    expect(soapSections({})).toEqual([]);
    expect(soapSections({ subjective: null, objective: "", assessment: "  " })).toEqual([]);
  });

  it("recorta los espacios de los extremos sin tocar los saltos de línea internos", () => {
    const [section] = soapSections({ subjective: "  Línea uno.\nLínea dos.  " });

    expect(section?.value).toBe("Línea uno.\nLínea dos.");
  });
});

describe("hasSoap", () => {
  it("es cierto cuando hay algún apartado nuevo escrito", () => {
    expect(hasSoap({ objective: "Peso 12,4 kg." })).toBe(true);
  });

  it("es falso cuando solo hay campos antiguos", () => {
    expect(hasSoap({ diagnosis: "Otitis.", treatment: "Gotas." })).toBe(false);
  });

  it("es falso cuando todo está vacío o en blanco", () => {
    expect(hasSoap({})).toBe(false);
    expect(hasSoap({ subjective: "   ", planNotes: null })).toBe(false);
  });
});
