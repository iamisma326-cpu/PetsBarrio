"use client";

import { ArrowLeft, ArrowRight, LoaderCircle, MessageCircle, Send, ShieldCheck } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Conversation = {
  id: string;
  reportId: string;
  reportType: "lost" | "found";
  petName: string | null;
  region: string;
  district: string;
  reportStatus: "active" | "resolved";
  updatedAt: string;
  role: "owner" | "requester";
  latestMessage: string | null;
  unreadCount: number;
};

type Message = {
  id: string;
  body: string;
  createdAt: string;
  fromMe: boolean;
};

function formatConversationDate(value: string) {
  return new Intl.DateTimeFormat("es-PE", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function LostFoundInbox({ userName }: { userName: string }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const selected = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const loadConversations = useCallback(async () => {
    const response = await fetch("/api/lost-found/conversations", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "No se pudieron cargar las conversaciones.");
    setConversations(result.conversations);
    return result.conversations as Conversation[];
  }, []);

  const loadMessages = useCallback(async (conversationId: string) => {
    setMessagesLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/lost-found/conversations/${conversationId}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "No se pudieron cargar los mensajes.");
      setMessages(result.messages);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los mensajes.");
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      loadConversations()
        .then((items) => {
          if (!active) return;
          const requestedId = new URLSearchParams(window.location.search).get("conversacion");
          const requested = items.find((item) => item.id === requestedId);
          const first = requested ?? items[0];
          if (first) {
            setSelectedId(first.id);
            void loadMessages(first.id);
          }
          setLoading(false);
        })
        .catch((loadError: unknown) => {
          if (!active) return;
          setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las conversaciones.");
          setLoading(false);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loadConversations, loadMessages]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/lost-found/conversations/${selectedId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: draft }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "No se pudo enviar el mensaje.");
      setDraft("");
      await Promise.all([loadMessages(selectedId), loadConversations()]);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "No se pudo enviar el mensaje.");
    } finally {
      setPending(false);
    }
  }

  function selectConversation(conversationId: string) {
    setSelectedId(conversationId);
    void loadMessages(conversationId);
  }

  return (
    <div className="lost-found-inbox">
      <aside className={`lost-found-thread-list ${selected ? "has-selection" : ""}`}>
        <div className="lost-found-inbox-aside-heading">
          <div>
            <p className="eyebrow"><span className="eyebrow-dot" /> Mensajes privados</p>
            <h2>Conversaciones</h2>
          </div>
          <a className="lost-found-back-link" href="/mascotas-perdidas">Ver avisos</a>
        </div>
        {loading ? (
          <div className="lost-found-thread-empty"><LoaderCircle className="animate-spin" size={20} /> Cargando…</div>
        ) : conversations.length === 0 ? (
          <div className="lost-found-thread-empty">
            <MessageCircle size={23} />
            <strong>Aún no tienes mensajes</strong>
            <span>Cuando alguien contacte un aviso tuyo, aparecerá aquí.</span>
          </div>
        ) : (
          <nav aria-label="Tus conversaciones" className="lost-found-thread-items">
            {conversations.map((conversation) => (
              <button
                aria-current={selectedId === conversation.id ? "page" : undefined}
                className={`lost-found-thread-item ${selectedId === conversation.id ? "is-selected" : ""}`}
                key={conversation.id}
                onClick={() => selectConversation(conversation.id)}
                type="button"
              >
                <span className="lost-found-thread-icon"><MessageCircle size={17} aria-hidden="true" /></span>
                <span className="lost-found-thread-content">
                  <strong>{conversation.petName || (conversation.reportType === "lost" ? "Mascota perdida" : "Mascota encontrada")}</strong>
                  <small>{conversation.role === "owner" ? "Sobre tu aviso" : "Avisaste al tutor"} · {conversation.district}</small>
                  <span>{conversation.latestMessage || "Inicia la conversación"}</span>
                </span>
                <span className="lost-found-thread-meta">
                  <small>{formatConversationDate(conversation.updatedAt)}</small>
                  {conversation.unreadCount > 0 && <b>{conversation.unreadCount}</b>}
                </span>
              </button>
            ))}
          </nav>
        )}
      </aside>

      <section className="lost-found-thread" aria-label="Conversación seleccionada">
        {!selected ? (
          <div className="lost-found-thread-empty lost-found-thread-placeholder">
            <MessageCircle size={28} />
            <strong>Elige una conversación</strong>
            <span>Los datos personales no se comparten en el tablero público.</span>
          </div>
        ) : (
          <>
            <header className="lost-found-thread-header">
              <button className="lost-found-thread-back" onClick={() => setSelectedId("")} type="button" aria-label="Volver a la lista de conversaciones">
                <ArrowLeft size={18} />
              </button>
              <div>
                <h2>{selected.petName || (selected.reportType === "lost" ? "Aviso de mascota perdida" : "Aviso de mascota encontrada")}</h2>
                <p>{selected.district}, {selected.region} · {selected.reportStatus === "active" ? "Aviso activo" : "Aviso resuelto"}</p>
              </div>
            </header>
            <div className="lost-found-thread-privacy"><ShieldCheck size={15} aria-hidden="true" /> Conversación privada entre tú y el tutor del aviso.</div>
            <div className="lost-found-messages" aria-live="polite">
              {messagesLoading ? (
                <div className="lost-found-thread-empty"><LoaderCircle className="animate-spin" size={20} /> Cargando mensajes…</div>
              ) : messages.length === 0 ? (
                <div className="lost-found-thread-empty"><MessageCircle size={22} /> Aún no hay mensajes.</div>
              ) : (
                messages.map((message) => (
                  <article className={`lost-found-message ${message.fromMe ? "is-mine" : ""}`} key={message.id}>
                    <p>{message.body}</p>
                    <time dateTime={message.createdAt}>{message.fromMe ? userName : "Tutor"} · {formatConversationDate(message.createdAt)}</time>
                  </article>
                ))
              )}
            </div>
            <form className="lost-found-reply-form" onSubmit={sendMessage}>
              <label className="sr-only" htmlFor="lost-found-reply">Escribe una respuesta</label>
              <textarea
                className="field-control"
                id="lost-found-reply"
                maxLength={1000}
                minLength={2}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Escribe un mensaje…"
                required
                rows={2}
                value={draft}
              />
              <button className="lost-found-primary-button" disabled={pending || !draft.trim()}>
                {pending ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={15} aria-hidden="true" />}
                Enviar <ArrowRight size={14} aria-hidden="true" />
              </button>
            </form>
          </>
        )}
      </section>
      {error && <p className="error-message lost-found-inbox-error" role="alert">{error}</p>}
    </div>
  );
}
