import { useEffect, useRef, useState } from "react";
import { Bot, Plus, Send, Trash2 } from "lucide-react";
import { chatbotApi, type ChatMessage, type ChatSession } from "../services/chatbot";

export default function CineBotPage() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [active, setActive] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [language, setLanguage] = useState<"en" | "ta">("en");
  const [spoilerFree, setSpoilerFree] = useState(true);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  async function openSession(session: ChatSession) {
    setLoading(true);
    setError("");
    try {
      const details = await chatbotApi.getSession(session.id);
      setActive(details.session);
      setMessages(details.messages);
      setLanguage(details.session.language);
      setSpoilerFree(details.session.spoilerFree);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not open this conversation.");
    } finally {
      setLoading(false);
    }
  }

  async function createSession() {
    setLoading(true);
    setError("");
    try {
      const created = await chatbotApi.createSession({ language, spoilerFree });
      setSessions((current) => [created.session, ...current]);
      await openSession(created.session);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create a conversation.");
      setLoading(false);
    }
  }

  useEffect(() => {
    chatbotApi.listSessions()
      .then(async ({ results }) => {
        setSessions(results);
        if (results[0]) await openSession(results[0]);
        else setLoading(false);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "CineBot is unavailable.");
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!active || !message.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await chatbotApi.sendMessage(active.id, message.trim());
      setMessages((current) => [
        ...current,
        { id: `pending-user-${Date.now()}`, role: "user", body: message.trim(), sourceReferences: [], containsSpoilers: false, createdAt: new Date().toISOString() },
        result.reply,
      ]);
      setMessage("");
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Could not send that message.");
    } finally {
      setSending(false);
    }
  }

  async function togglePreference(nextSpoilerFree: boolean) {
    setSpoilerFree(nextSpoilerFree);
    if (active) {
      try {
        const result = await chatbotApi.updateSession(active.id, { spoilerFree: nextSpoilerFree });
        setActive(result.session);
      } catch (updateError) {
        setError(updateError instanceof Error ? updateError.message : "Could not update preferences.");
      }
    }
  }

  async function changeLanguage(nextLanguage: "en" | "ta") {
    setLanguage(nextLanguage);
    if (active) {
      try {
        const result = await chatbotApi.updateSession(active.id, { language: nextLanguage });
        setActive(result.session);
      } catch (updateError) {
        setError(updateError instanceof Error ? updateError.message : "Could not update language.");
      }
    }
  }

  async function removeSession(session: ChatSession) {
    try {
      await chatbotApi.deleteSession(session.id);
      const remaining = sessions.filter((item) => item.id !== session.id);
      setSessions(remaining);
      if (active?.id === session.id) {
        setActive(null);
        setMessages([]);
        if (remaining[0]) await openSession(remaining[0]);
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete the conversation.");
    }
  }

  return (
    <div className="page-width cinebot-page">
      <aside className="cinebot-sidebar">
        <div className="cinebot-sidebar-heading">
          <span>CineBot chats</span>
          <button className="icon-button" onClick={createSession} aria-label="New CineBot conversation"><Plus size={16} /></button>
        </div>
        <div className="cinebot-sessions">
          {sessions.map((session) => (
            <button
              key={session.id}
              className={`cinebot-session ${active?.id === session.id ? "active" : ""}`}
              onClick={() => openSession(session)}
            >
              <span>{session.title}</span>
              <span onClick={(event) => { event.stopPropagation(); void removeSession(session); }} role="button" aria-label={`Delete ${session.title}`} className="session-delete"><Trash2 size={13} /></span>
            </button>
          ))}
          {!sessions.length && <p className="cinebot-empty">No conversations yet.</p>}
        </div>
      </aside>

      <section className="cinebot-conversation" aria-live="polite">
        <header className="cinebot-header">
          <div>
            <span className="eyebrow">CINESCOPE AI</span>
            <h1><Bot size={20} /> CineBot</h1>
          </div>
          <div className="cinebot-controls">
            <select value={language} onChange={(event) => void changeLanguage(event.target.value as "en" | "ta")} aria-label="Reply language">
              <option value="en">English</option>
              <option value="ta">Tamil</option>
            </select>
            <label className="spoiler-toggle">
              <input type="checkbox" checked={spoilerFree} onChange={(event) => void togglePreference(event.target.checked)} />
              <span>Spoiler-free</span>
            </label>
          </div>
        </header>

        <div className="cinebot-messages">
          {!active && !loading && (
            <div className="cinebot-welcome">
              <Bot size={28} />
              <h2>Ask about a movie</h2>
              <p>CineBot uses verified catalog context and clearly marks when facts are unavailable.</p>
              <button className="button button-primary" onClick={createSession}>Start a conversation</button>
            </div>
          )}
          {active && messages.length === 0 && (
            <div className="cinebot-welcome compact">
              <h2>What would you like to know?</h2>
              <p>Try “Summarize this movie” or “Recommend a similar film.”</p>
            </div>
          )}
          {messages.map((item) => (
            <div key={item.id} className={`cinebot-message ${item.role}`}>
              <span className="message-role">{item.role === "assistant" ? "CineBot" : "You"}</span>
              <p>{item.body}</p>
              {item.sourceReferences.length > 0 && (
                <div className="message-sources">{item.sourceReferences.map((source) => <a key={source} href={source} target="_blank" rel="noreferrer">TMDB source</a>)}</div>
              )}
            </div>
          ))}
          {sending && <div className="cinebot-message assistant"><span className="message-role">CineBot</span><p>Thinking…</p></div>}
          <div ref={bottomRef} />
        </div>

        {error && <div className="cinebot-error" role="alert">{error}</div>}
        <form className="cinebot-composer" onSubmit={send}>
          <input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={active ? "Ask CineBot…" : "Start a conversation first"}
            disabled={!active || sending}
            aria-label="Message CineBot"
          />
          <button type="submit" disabled={!active || !message.trim() || sending} aria-label="Send message"><Send size={17} /></button>
        </form>
      </section>
    </div>
  );
}
