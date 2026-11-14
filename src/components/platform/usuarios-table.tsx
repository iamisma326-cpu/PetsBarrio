"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";

import type { UsuarioAdmin } from "@/lib/platform/admin-server";

const fecha = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "America/Lima",
});

type Filtro = "todos" | "con-datos" | "sin-datos" | "admin" | "personal";

const filtros: Array<{ id: Filtro; label: string }> = [
  { id: "todos", label: "Todos" },
  { id: "con-datos", label: "Con datos completos" },
  { id: "sin-datos", label: "Sin completar" },
  { id: "admin", label: "Administradores" },
  { id: "personal", label: "Personal de clínica" },
];

function rol(u: UsuarioAdmin) {
  if (u.esAdmin) return { texto: "Administrador", clase: " ad-tag-admin" };
  if (u.esPersonalDeClinica) return { texto: "Personal", clase: "" };
  return { texto: "Tutor", clase: " ad-tag-muted" };
}

/**
 * Buscador de usuarios.
 *
 * El filtrado ocurre en el navegador porque la lista llega completa (máximo
 * 500 filas). Con una lista mayor habría que paginar en el servidor; a este
 * tamaño, una petición por tecla sería peor que filtrar en memoria.
 */
export function UsuariosTable({ usuarios }: { usuarios: UsuarioAdmin[] }) {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const visibles = useMemo(() => {
    const texto = q.trim().toLowerCase();

    return usuarios.filter((u) => {
      if (filtro === "con-datos" && !u.tienePerfil) return false;
      if (filtro === "sin-datos" && u.tienePerfil) return false;
      if (filtro === "admin" && !u.esAdmin) return false;
      if (filtro === "personal" && !u.esPersonalDeClinica) return false;
      if (!texto) return true;

      // Se busca en correo, nombre y clínicas a la vez: quien busca "huellitas"
      // quiere a la gente de esa clínica, no solo a un correo con esa palabra.
      return (
        u.email.toLowerCase().includes(texto) ||
        (u.nombre ?? "").toLowerCase().includes(texto) ||
        u.clinicas.some((c) => c.toLowerCase().includes(texto))
      );
    });
  }, [usuarios, q, filtro]);

  return (
    <>
      <div className="ad-toolbar">
        <div className="ad-search">
          <Search size={16} aria-hidden="true" className="ad-search-icon" />
          <input
            type="search"
            className="ad-search-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por correo, nombre o clínica"
            aria-label="Buscar usuarios"
          />
          {q ? (
            <button
              type="button"
              className="ad-search-clear"
              onClick={() => setQ("")}
              aria-label="Limpiar búsqueda"
            >
              <X size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="ad-filters" role="group" aria-label="Filtrar por tipo">
          {filtros.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`ad-filter${filtro === f.id ? " ad-filter-active" : ""}`}
              onClick={() => setFiltro(f.id)}
              aria-pressed={filtro === f.id}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <p className="ad-result-count">
        {visibles.length} de {usuarios.length} cuentas
        {q ? ` · búsqueda: “${q}”` : ""}
      </p>

      {visibles.length === 0 ? (
        <div className="ad-empty">
          Ninguna cuenta coincide. Prueba otro término o vuelve a “Todos”.
        </div>
      ) : (
        <div className="ad-table-scroll">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Correo</th>
                <th>Nombre</th>
                <th>Clínica</th>
                <th>Rol</th>
                <th>Registro</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((u) => {
                const r = rol(u);
                return (
                  <tr key={u.userId}>
                    <td className="ad-request-main">{u.email}</td>
                    <td>{u.nombre ?? "—"}</td>
                    <td>{u.clinicas.length > 0 ? u.clinicas.join(", ") : "—"}</td>
                    <td>
                      <span className={`ad-tag${r.clase}`}>{r.texto}</span>
                      {!u.tienePerfil ? (
                        <span className="ad-tag ad-tag-warn">Sin completar</span>
                      ) : null}
                    </td>
                    <td>{u.createdAt ? fecha.format(u.createdAt) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
