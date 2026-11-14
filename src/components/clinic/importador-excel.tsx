"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, TriangleAlert, Upload } from "lucide-react";

import type { ErrorFila } from "@/lib/clinic/import-format";

type ReportePreview = {
  tutores: { fila: number; nombres: string; apellidoPaterno: string }[];
  pacientes: { fila: number; nombre: string; especie: string }[];
  errores: ErrorFila[];
  tutoresYaExistentes: { fila: number; motivo: string }[];
  pacientesYaExistentes: { fila: number; motivo: string }[];
  tutoresReutilizados: { fila: number; motivo: string }[];
};

type ResultadoFinal = {
  tutoresCreados: number;
  mascotasCreadas: number;
  omitidas: number;
};

/**
 * Importador de pacientes y tutores desde Excel.
 *
 * Siempre pasa por vista previa: el usuario ve qué se va a crear, qué se
 * omite y qué filas tienen errores antes de que toque la base de datos.
 */
export function ImportadorExcel({ clinicId, puedeEscribir }: { clinicId: string; puedeEscribir: boolean }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ReportePreview | null>(null);
  const [resultado, setResultado] = useState<ResultadoFinal | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function enviar(confirmar: boolean) {
    if (!archivo) return;
    setCargando(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("archivo", archivo);
      if (confirmar) form.append("confirmar", "1");

      const response = await fetch(`/api/clinics/${clinicId}/import`, { method: "POST", body: form });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(data?.error ?? "No pudimos procesar el archivo.");
        if (confirmar) setPreview(null);
        return;
      }

      if (confirmar) {
        setResultado(data as ResultadoFinal);
        setPreview(null);
        setArchivo(null);
        if (inputRef.current) inputRef.current.value = "";
      } else {
        setPreview(data as ReportePreview);
      }
    } catch {
      setError("No pudimos contactar al servidor. Revisa tu conexión.");
    } finally {
      setCargando(false);
    }
  }

  if (resultado) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
        <div className="flex items-center gap-2 text-emerald-800">
          <CheckCircle2 size={20} aria-hidden="true" />
          <p className="font-semibold">Importación lista</p>
        </div>
        <p className="mt-2 text-sm text-emerald-900">
          Creamos {resultado.tutoresCreados} tutor{resultado.tutoresCreados === 1 ? "" : "es"} y{" "}
          {resultado.mascotasCreadas} paciente{resultado.mascotasCreadas === 1 ? "" : "s"}
          {resultado.omitidas > 0 ? `; ${resultado.omitidas} fila(s) se omitieron por duplicadas.` : "."}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href={`/clinica/${clinicId}/pacientes`}
            className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Ver pacientes
          </Link>
          <button
            type="button"
            onClick={() => setResultado(null)}
            className="rounded-full border border-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            Importar otro archivo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={`/api/clinics/${clinicId}/import/plantilla`}
          className="inline-flex items-center gap-2 rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          <Download size={16} aria-hidden="true" />
          Descargar plantilla
        </a>
        <p className="text-xs text-stone-500">
          El libro tiene dos hojas: <strong>Tutores</strong> y <strong>Pacientes</strong>. Cada mascota se
          enlaza a su tutor por el teléfono.
        </p>
      </div>

      {!puedeEscribir ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Solo el veterinario o el dueño de la clínica puede importar pacientes.
        </p>
      ) : (
        <div className="rounded-2xl border border-stone-200 bg-white p-6">
          <div className="flex items-center gap-2 text-stone-800">
            <FileSpreadsheet size={18} aria-hidden="true" />
            <p className="font-semibold">Sube tu archivo</p>
          </div>
          <p className="mt-1 text-sm text-stone-500">
            Formatos .xlsx, .xls o .csv, hasta 5 MB y 2000 filas por hoja.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                setArchivo(e.target.files?.[0] ?? null);
                setPreview(null);
                setError(null);
              }}
              className="text-sm"
            />
            <button
              type="button"
              disabled={!archivo || cargando}
              onClick={() => enviar(false)}
              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Upload size={16} aria-hidden="true" />
              {cargando ? "Procesando…" : "Analizar archivo"}
            </button>
          </div>

          {error ? (
            <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
          ) : null}
        </div>
      )}

      {preview ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-6">
          <p className="font-semibold text-stone-800">Vista previa</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-2xl font-bold text-emerald-700">{preview.tutores.length}</p>
              <p className="text-sm text-emerald-900">tutores nuevos</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-2xl font-bold text-emerald-700">{preview.pacientes.length}</p>
              <p className="text-sm text-emerald-900">pacientes nuevos</p>
            </div>
            <div className="rounded-xl bg-red-50 p-4">
              <p className="text-2xl font-bold text-red-700">{preview.errores.length}</p>
              <p className="text-sm text-red-900">filas con error</p>
            </div>
          </div>

          {preview.tutoresReutilizados.length > 0 || preview.tutoresYaExistentes.length > 0 || preview.pacientesYaExistentes.length > 0 ? (
            <ul className="mt-4 space-y-1 text-sm text-stone-600">
              {preview.tutoresReutilizados.map((t) => (
                <li key={`r${t.fila}`}>Fila {t.fila} (Tutores): {t.motivo}</li>
              ))}
              {preview.tutoresYaExistentes.map((t) => (
                <li key={`te${t.fila}`}>Fila {t.fila} (Tutores): {t.motivo}</li>
              ))}
              {preview.pacientesYaExistentes.map((p) => (
                <li key={`pe${p.fila}`}>Fila {p.fila} (Pacientes): {p.motivo}</li>
              ))}
            </ul>
          ) : null}

          {preview.errores.length > 0 ? (
            <div className="mt-4">
              <div className="flex items-center gap-2 text-amber-800">
                <TriangleAlert size={16} aria-hidden="true" />
                <p className="text-sm font-semibold">
                  Corrige estas {preview.errores.length} fila(s) en tu archivo y vuelve a subirlo:
                </p>
              </div>
              <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto text-sm">
                {preview.errores.map((e, i) => (
                  <li key={`${e.fila}-${i}`} className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
                    <strong>{e.fila === 0 ? "Archivo" : `Fila ${e.fila}`}</strong>
                    {e.columna ? ` · ${e.columna}` : ""}: {e.mensaje}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={cargando || preview.errores.length > 0 || (preview.tutores.length === 0 && preview.pacientes.length === 0)}
              onClick={() => enviar(true)}
              className="rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {cargando
                ? "Importando…"
                : `Importar ${preview.tutores.length} tutores y ${preview.pacientes.length} pacientes`}
            </button>
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setArchivo(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
              className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
