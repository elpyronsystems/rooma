import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { useAuth } from "../context/AuthContext";
import { getConversations, getMessages, sendMessage, type ConversationSummary, type ChatMessage } from "../api/engagement";
import { ApiError } from "../api/apiError";
import "./Engage.css";

export function MessagesPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const active = params.get("c");
  const [convs, setConvs] = useState<ConversationSummary[]>([]);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadList = useCallback(() => { getConversations().then(setConvs).catch(() => {}); }, []);
  const loadThread = useCallback(() => {
    if (!active) return;
    getMessages(active).then((r) => { setMsgs(r.messages); setTitle(r.listing?.title ?? ""); }).catch(() => setErr("Couldn't open that conversation."));
  }, [active]);

  useEffect(() => { if (user) loadList(); }, [user, loadList]);
  useEffect(() => { setMsgs([]); setErr(null); loadThread(); }, [loadThread]);
  // Light polling; paused while the tab is hidden.
  useEffect(() => {
    if (!user) return;
    const t = setInterval(() => { if (!document.hidden) { loadList(); loadThread(); } }, 10000);
    return () => clearInterval(t);
  }, [user, loadList, loadThread]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  async function send() {
    if (!active || !text.trim()) return;
    try { const m = await sendMessage(active, text.trim()); setMsgs((p) => [...p, m]); setText(""); loadList(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't send."); }
  }

  return (
    <div className="eng-page">
      <Navbar />
      <div className="eng-wrap">
        <h1>Messages</h1>
        {!user ? <p><Link to="/login" state={{ redirectTo: "/messages" }}>Log in</Link> to see your messages.</p> : (
          <div className="chat">
            <div className="chat__list">
              {convs.length === 0 && <p className="eng-muted" style={{ padding: "0.75rem" }}>No conversations yet. Open a listing and choose Message provider.</p>}
              {convs.map((c) => (
                <button key={c.id} type="button" className={`chat__item${c.id === active ? " chat__item--on" : ""}`} onClick={() => setParams({ c: c.id })}>
                  <strong>{c.other}</strong>{c.unread > 0 && <span className="chat__badge">{c.unread}</span>}
                  <small>{c.listing?.title}</small>
                  <small>{c.lastMessage}</small>
                </button>
              ))}
            </div>
            <div className="chat__pane">
              {!active ? <p className="eng-muted" style={{ padding: "1rem" }}>Choose a conversation.</p> : (
                <>
                  <div style={{ padding: "0.75rem", borderBottom: "1px solid var(--color-line)" }}><strong>{title}</strong></div>
                  <div className="chat__msgs">
                    {msgs.map((m) => <div key={m.id} className={`chat__msg${m.mine ? " chat__msg--mine" : ""}`}>{m.body}</div>)}
                    <div ref={endRef} />
                  </div>
                  {err && <p className="eng-err" style={{ padding: "0 0.75rem" }}>{err}</p>}
                  <form className="chat__send" onSubmit={(e) => { e.preventDefault(); send(); }}>
                    <input value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Write a message" aria-label="Message" />
                    <button type="submit" className="eng-btn" disabled={!text.trim()}>Send</button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
