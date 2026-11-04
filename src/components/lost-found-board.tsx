"use client";

import {
  ArrowRight,
  Check,
  CheckCircle2,
  ImagePlus,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import type { ReportForMatching, VisualMatch } from "@/lib/matching/visual-similarity-types";

type Report = Omit<ReportForMatching, "photoUrl"> & {
  createdAt: string;
  hasPhoto: boolean;
  isOwner: boolean;
  photoUrl: string | null;
};

type ReportType = "all" | "lost" | "found";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-PE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`));
}

function matchingReport(report: Report): ReportForMatching {
  if (!report.photoUrl) throw new Error("Este aviso no tiene una foto disponible.");
  return { ...report, photoUrl: report.photoUrl };
}

export function LostFoundBoard() {
  const router = useRouter();
  const [reports, setReports] = useState<Report[]>([]);
  const [filter, setFilter] = useState<ReportType>("all");
  const [speciesFilter, setSpeciesFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [createdMessage, setCreatedMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);

  const loadReports = useCallback(async () => {
    setError("");

    try {
      const response = await fetch("/api/lost-found?type=all", { cache: "no-store" });
      let result: { reports?: Report[]; error?: string };
      try {
        result = await response.json();
      } catch {
        throw new Error(`El servidor respondió de forma inesperada (${response.status}).`);
      }
      if (!response.ok) throw new Error(result.error ?? "No se pudieron cargar los avisos.");
      if (!Array.isArray(result.reports)) {
        throw new Error("La respuesta del servidor no contiene una lista de avisos válida.");
      }
      setReports(result.reports);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los avisos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadReports(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadReports]);

  async function createReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setError("");
    setAuthRequired(false);
    setCreatedMessage("");

    try {
      const response = await fetch("/api/lost-found", {
        method: "POST",
        body: new FormData(form),
      });
      const result = await response.json();
      if (response.status === 401) {
        setAuthRequired(true);
        throw new Error("Inicia sesión para publicar un aviso.");
      }
      if (!response.ok) throw new Error(result.error ?? "No se pudo publicar el aviso.");

      form.reset();
      setCreatedMessage("Tu aviso ya está publicado. Si aparece otro reporte compatible, puedes comparar sus fotos.");
      await loadReports();
      document.getElementById("avisos-activos")?.scrollIntoView({ behavior: "smooth" });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "No se pudo publicar el aviso.");
    } finally {
      setPending(false);
    }
  }

  const visibleReports = useMemo(
    () => reports.filter((report) =>
      (filter === "all" || report.reportType === filter)
      && (speciesFilter === "all" || report.speciesCode === speciesFilter),
    ),
    [filter, reports, speciesFilter],
  );
  const activeCount = visibleReports.length;

  return (
    <div className="lost-found">
      <section className="lost-found-hero">
        <div className="lost-found-hero-orbit lost-found-hero-orbit-one" aria-hidden="true" />
        <div className="lost-found-hero-orbit lost-found-hero-orbit-two" aria-hidden="true" />
        <div className="lost-found-shell lost-found-hero-grid">
          <div className="lost-found-hero-copy">
            <p className="lost-found-eyebrow"><MapPin size={15} aria-hidden="true" /> Red vecinal para mascotas · Perú</p>
            <h1>Ayudemos a que <span>vuelvan a casa.</span></h1>
            <p>
              Publica un aviso si se perdió una mascota o si encontraste una.
              VetBarrio puede comparar sus fotos y sugerir posibles coincidencias.
            </p>
            <a href="#publicar-aviso" className="lost-found-primary-button">
              Publicar un aviso <ArrowRight size={17} aria-hidden="true" />
            </a>
            <div className="lost-found-hero-note">
              <ShieldCheck size={17} aria-hidden="true" />
              <span>Sin mostrar teléfonos ni direcciones personales.</span>
            </div>
          </div>
          <div className="lost-found-hero-art" aria-hidden="true">
            <div className="lost-found-paw"><span>♥</span></div>
            <div className="lost-found-hero-chip lost-found-hero-chip-top"><Search size={16} /> Búsqueda comunitaria</div>
            <div className="lost-found-hero-chip lost-found-hero-chip-bottom"><CheckCircle2 size={16} /> Cada aviso puede ayudar</div>
          </div>
        </div>
      </section>

      <section className="lost-found-content lost-found-shell" id="publicar-aviso">
        <div className="lost-found-section-heading">
          <div>
            <p className="lost-found-kicker"><span><ImagePlus size={15} aria-hidden="true" /></span> Publica o busca</p>
            <h2>Un aviso claro puede hacer la diferencia.</h2>
          </div>
          <p>Incluye una foto reciente y la zona aproximada. No publiques tu dirección exacta ni datos privados.</p>
        </div>

        <details className="lost-found-create">
          <summary>
            <span className="lost-found-create-icon"><ImagePlus size={21} aria-hidden="true" /></span>
            <span><strong>Publicar un aviso</strong><small>Perdida o encontrada · foto requerida</small></span>
            <ArrowRight size={18} aria-hidden="true" />
          </summary>
          <form className="lost-found-form" onSubmit={createReport}>
            <div className="lost-found-form-grid">
              <label>
                <span>Tipo de aviso</span>
                <select className="field-control" name="reportType" defaultValue="lost" required>
                  <option value="lost">Se perdió una mascota</option>
                  <option value="found">Encontré una mascota</option>
                </select>
              </label>
              <label>
                <span>Especie</span>
                <select className="field-control" name="speciesCode" defaultValue="dog" required>
                  <option value="dog">Perro</option>
                  <option value="cat">Gato</option>
                  <option value="other">Otra</option>
                </select>
              </label>
              <label>
                <span>Nombre de la mascota <small>(si lo conoces)</small></span>
                <input className="field-control" name="petName" maxLength={80} placeholder="Ej. Luna" />
              </label>
              <label>
                <span>Fecha en que se perdió o encontró</span>
                <input
                  className="field-control"
                  name="lastSeenOn"
                  type="date"
                  max={new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" })}
                  required
                />
              </label>
              <label>
                <span>Región o departamento</span>
                <input className="field-control" name="region" maxLength={100} placeholder="Ej. Lima" required />
              </label>
              <label>
                <span>Distrito o zona aproximada</span>
                <input className="field-control" name="district" maxLength={100} placeholder="Ej. Jesús María" required />
              </label>
              <label className="lost-found-description-field">
                <span>Descripción y señas particulares</span>
                <textarea
                  className="field-control"
                  name="description"
                  minLength={10}
                  maxLength={1000}
                  placeholder="Color, tamaño, collar u otras características que ayuden a reconocerla."
                  required
                  rows={4}
                />
              </label>
              <label className="lost-found-photo-field">
                <span>Foto reciente <small>(JPG, PNG o WebP · hasta 3 MB)</small></span>
                <input
                  className="field-control"
                  name="photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required
                />
              </label>
            </div>
            <p className="lost-found-form-privacy"><ShieldCheck size={15} aria-hidden="true" /> Tu identidad y datos de contacto no se publican.</p>
            {authRequired && (
              <p className="lost-found-auth-note">
                <Link href="/auth/sign-in">Inicia sesión</Link> o <Link href="/auth/sign-up">crea una cuenta</Link> y vuelve a enviar el aviso.
              </p>
            )}
            {error && <p className="error-message" role="alert">{error}</p>}
            <button className="lost-found-primary-button" disabled={pending}>
              {pending ? <><LoaderCircle size={16} className="animate-spin" /> Publicando…</> : <>Publicar aviso <ArrowRight size={16} aria-hidden="true" /></>}
            </button>
          </form>
        </details>

        {createdMessage && <p className="lost-found-success" role="status"><CheckCircle2 size={18} /> {createdMessage}</p>}

        <section className="lost-found-listing" id="avisos-activos" aria-labelledby="lost-found-list-title">
          <div className="lost-found-listing-heading">
            <div>
              <p className="lost-found-kicker"><span><Sparkles size={15} aria-hidden="true" /></span> Apoyo entre vecinos</p>
              <h2 id="lost-found-list-title">Avisos activos <span>{activeCount}</span></h2>
            </div>
            <div className="lost-found-filters">
              <label className="sr-only" htmlFor="lost-found-type-filter">Filtrar por tipo de aviso</label>
              <select id="lost-found-type-filter" className="field-control" value={filter} onChange={(event) => setFilter(event.target.value as ReportType)}>
                <option value="all">Todos los avisos</option>
                <option value="lost">Mascotas perdidas</option>
                <option value="found">Mascotas encontradas</option>
              </select>
              <label className="sr-only" htmlFor="lost-found-species-filter">Filtrar por especie</label>
              <select id="lost-found-species-filter" className="field-control" value={speciesFilter} onChange={(event) => setSpeciesFilter(event.target.value)}>
                <option value="all">Todas las especies</option>
                <option value="dog">Perros</option>
                <option value="cat">Gatos</option>
                <option value="other">Otras</option>
              </select>
            </div>
          </div>

          {error && !authRequired && <p className="error-message" role="alert">{error}</p>}
          {loading ? (
            <div className="lost-found-empty"><LoaderCircle className="animate-spin" size={23} /> Cargando avisos…</div>
          ) : error ? null : visibleReports.length === 0 ? (
            <div className="lost-found-empty"><Search size={23} /><strong>Aún no hay avisos en esta búsqueda.</strong><span>Prueba otro filtro o publica el primer aviso.</span></div>
          ) : (
            <div className="lost-found-cards">
              {visibleReports.map((report) => (
                <LostFoundCard
                  key={report.id}
                  report={report}
                  candidates={reports.filter((candidate) =>
                    candidate.id !== report.id
                    && candidate.reportType !== report.reportType
                    && candidate.speciesCode === report.speciesCode
                    && Boolean(candidate.photoUrl)
                  )}
                  onResolved={loadReports}
                  onContact={(conversationId) => router.push(`/dashboard/mensajes?conversacion=${conversationId}`)}
                />
              ))}
            </div>
          )}
        </section>
      </section>
    </div>
  );
}

function LostFoundCard({
  report,
  candidates,
  onResolved,
  onContact,
}: {
  report: Report;
  candidates: Report[];
  onResolved: () => Promise<void>;
  onContact: (conversationId: string) => void;
}) {
  const [matches, setMatches] = useState<VisualMatch[] | null>(null);
  const [matchPending, setMatchPending] = useState(false);
  const [matchProgress, setMatchProgress] = useState("");
  const [matchError, setMatchError] = useState("");
  const [message, setMessage] = useState("");
  const [contactPending, setContactPending] = useState(false);
  const [contactError, setContactError] = useState("");
  const [contactAuthRequired, setContactAuthRequired] = useState(false);
  const [resolvePending, setResolvePending] = useState(false);

  const compatibleCandidates = useMemo(() => candidates.slice(0, 12), [candidates]);

  async function analyzeMatches() {
    if (!report.photoUrl || compatibleCandidates.length === 0) return;
    setMatchPending(true);
    setMatchError("");
    setMatches(null);
    setMatchProgress("Preparando el modelo en este dispositivo…");

    try {
      const { findVisualMatches } = await import("@/lib/matching/visual-similarity");
      const results = await findVisualMatches(
        matchingReport(report),
        compatibleCandidates.map(matchingReport),
        (completed, total) => setMatchProgress(`Comparando fotos ${completed} de ${total}…`),
      );
      setMatches(results);
      setMatchProgress("");
    } catch (analysisError) {
      setMatchError(analysisError instanceof Error
        ? analysisError.message
        : "No se pudo comparar las fotos. Inténtalo otra vez.");
    } finally {
      setMatchPending(false);
    }
  }

  async function contactReporter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setContactPending(true);
    setContactError("");
    setContactAuthRequired(false);

    try {
      const response = await fetch("/api/lost-found/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId: report.id, body: message }),
      });
      const result = await response.json();
      if (response.status === 401) {
        setContactAuthRequired(true);
        throw new Error("Inicia sesión para enviar un mensaje privado.");
      }
      if (!response.ok) throw new Error(result.error ?? "No se pudo enviar el mensaje.");
      onContact(result.conversationId);
    } catch (submitError) {
      setContactError(submitError instanceof Error ? submitError.message : "No se pudo enviar el mensaje.");
    } finally {
      setContactPending(false);
    }
  }

  async function resolveReport() {
    setResolvePending(true);
    setContactError("");
    try {
      const response = await fetch(`/api/lost-found/reports/${report.id}`, { method: "PATCH" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "No se pudo cerrar el aviso.");
      await onResolved();
    } catch (resolveError) {
      setContactError(resolveError instanceof Error ? resolveError.message : "No se pudo cerrar el aviso.");
    } finally {
      setResolvePending(false);
    }
  }

  const isLost = report.reportType === "lost";

  return (
    <article className={`lost-found-card ${isLost ? "is-lost" : "is-found"}`}>
      {report.photoUrl ? (
        <Image
          className="lost-found-card-photo"
          src={report.photoUrl}
          alt={`Foto de ${report.petName || report.speciesName} ${isLost ? "perdida" : "encontrada"}`}
          width={800}
          height={600}
          loading="lazy"
          unoptimized
        />
      ) : (
        <div className="lost-found-card-photo lost-found-card-photo-empty"><ImagePlus size={28} aria-hidden="true" /></div>
      )}
      <div className="lost-found-card-body">
        <div className="lost-found-card-labels">
          <span className={isLost ? "lost-found-label lost-found-label-lost" : "lost-found-label lost-found-label-found"}>
            {isLost ? "Se busca" : "Encontrada"}
          </span>
          <span className="lost-found-species">{report.speciesName}</span>
        </div>
        <h3>{report.petName || `Mascota ${isLost ? "perdida" : "encontrada"}`}</h3>
        <p className="lost-found-card-location"><MapPin size={14} aria-hidden="true" /> {report.district}, {report.region}</p>
        <p className="lost-found-card-date">{isLost ? "Vista por última vez" : "Encontrada el"} {formatDate(report.lastSeenOn)}</p>
        <p className="lost-found-card-description">{report.description}</p>

        {compatibleCandidates.length > 0 && (
          <div className="lost-found-matcher">
            <button className="lost-found-match-button" disabled={matchPending} onClick={analyzeMatches} type="button">
              {matchPending ? <LoaderCircle size={15} className="animate-spin" /> : <Search size={15} aria-hidden="true" />}
              {matchPending ? "Comparando…" : "Buscar posibles coincidencias"}
            </button>
            <p className="lost-found-match-note">Compara fotos en este dispositivo. El porcentaje es similitud visual, no probabilidad de identidad.</p>
            {matchProgress && <p className="lost-found-match-progress" role="status">{matchProgress}</p>}
            {matchError && <p className="error-message mt-2" role="alert">{matchError}</p>}
            {matches && (
              <div className="lost-found-match-results" aria-live="polite">
                <strong>Resultados para revisar</strong>
                {matches.map(({ report: candidate, similarity }) => (
                  <div className="lost-found-match-result" key={candidate.id}>
                    {candidate.photoUrl && (
                      <Image src={candidate.photoUrl} alt="" width={72} height={72} loading="lazy" unoptimized />
                    )}
                    <span><b>{candidate.petName || candidate.speciesName}</b><small>{candidate.district}, {candidate.region}</small></span>
                    <strong>{similarity}%<small>visual</small></strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="lost-found-card-actions">
          {report.isOwner ? (
            <button className="lost-found-resolve-button" disabled={resolvePending} onClick={resolveReport} type="button">
              {resolvePending ? <LoaderCircle size={15} className="animate-spin" /> : <Check size={15} aria-hidden="true" />}
              Marcar como resuelto
            </button>
          ) : (
            <details className="lost-found-contact">
              <summary><MessageCircle size={15} aria-hidden="true" /> Contactar en privado</summary>
              <form onSubmit={contactReporter}>
                <label htmlFor={`message-${report.id}`}>Cuéntale al tutor por qué escribes</label>
                <textarea
                  className="field-control"
                  id={`message-${report.id}`}
                  maxLength={1000}
                  minLength={2}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Creo que vi a esta mascota por…"
                  required
                  rows={3}
                  value={message}
                />
                {contactAuthRequired && <p className="lost-found-auth-note"><Link href="/auth/sign-in">Inicia sesión</Link> para escribirle al tutor.</p>}
                {contactError && <p className="error-message mt-2" role="alert">{contactError}</p>}
                <button className="lost-found-contact-submit" disabled={contactPending}>
                  {contactPending ? "Enviando…" : "Enviar mensaje privado"} <ArrowRight size={14} aria-hidden="true" />
                </button>
              </form>
            </details>
          )}
        </div>
      </div>
    </article>
  );
}
