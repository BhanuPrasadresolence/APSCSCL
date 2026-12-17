// Chat UI shared by the header AI drawer and the AI Intelligence page. Response logic lives in
// services/assistant; this file only renders.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAssistant, type AssistantAnswer } from '@/services/assistant/assistantService';
import { env } from '@/config/env';

export interface ChatMessage { role: 'user' | 'ai'; text?: string; answer?: AssistantAnswer; error?: string }

export function AssistantChat({ messages, setMessages, autoFocus }: { messages: ChatMessage[]; setMessages: (f: (m: ChatMessage[]) => ChatMessage[]) => void; autoFocus?: boolean }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const assistant = getAssistant();
  useEffect(() => { if (messages.length) end.current?.scrollIntoView({ block: 'nearest' }); }, [messages.length, busy]);
  useEffect(() => { if (autoFocus) setTimeout(() => input.current?.focus(), 260); }, [autoFocus]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setText(''); setBusy(true);
    setMessages((m) => [...m, { role: 'user', text: q }]);
    try { const answer = await assistant.ask(q); setMessages((m) => [...m, { role: 'ai', answer }]); }
    catch (e) { setMessages((m) => [...m, { role: 'ai', error: e instanceof Error ? e.message : String(e) }]); }
    finally { setBusy(false); }
  };

  return (
    <>
      <div className="drawer-body ai-scroll">
        {assistant.mode === 'demo' && <p className="note" style={{ marginBottom: 10 }}><span className="chip demo">Demo assistant</span> {env.dataSource === 'seed' ? 'Answers come from simulated data, not a live database.' : 'Keyword-matched answers, not an AI model.'}</p>}
        {messages.length === 0 && (
          <>
            <h3>How can I help with your supply chain decisions?</h3>
            {assistant.suggestions().map((s) => <button type="button" key={s.question} className="suggestion" onClick={() => ask(s.question)}><small>{s.label}</small>{s.question}</button>)}
          </>
        )}
        <div className="chat" aria-live="polite">
          {messages.map((m, i) => m.role === 'user'
            ? <div key={i} className="msg user">{m.text}</div>
            : (
              <div key={i} className="msg ai">
                {m.error ? <p className="neg">{m.error}</p> : m.answer && (
                  <>
                    <h3>{m.answer.title}</h3>
                    {m.answer.paragraphs.map((p, j) => <p key={j}>{p}</p>)}
                    {m.answer.table && m.answer.table.rows.length > 0 && (
                      <div className="table-wrap" style={{ maxHeight: 260, marginBottom: 8 }}>
                        <table className="data"><thead><tr>{m.answer.table.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                          <tbody>{m.answer.table.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table>
                      </div>
                    )}
                    {m.answer.links?.map((l) => <p key={l.to}><Link to={l.to}>{l.label} →</Link></p>)}
                    <p className="note">{m.answer.provenance.note}</p>
                  </>
                )}
              </div>
            ))}
          {busy && <div className="msg ai">Thinking…</div>}
          <div ref={end} />
        </div>
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <input ref={input} className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask APSCSCL anything…" aria-label="Ask the assistant" />
        <button type="submit" className="btn primary" disabled={!text.trim() || busy}>Send</button>
      </form>
    </>
  );
}
