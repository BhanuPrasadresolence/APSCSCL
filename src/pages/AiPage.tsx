// AI Intelligence: same assistant service as the header drawer, with a browser-local chat history.
import { useEffect, useState } from 'react';
import { AssistantChat, type ChatMessage } from '@/components/common/Assistant';
import { PageHead, Panel } from '@/components/common/ui';
import { localStore } from '@/services/data/seed/localStore';

interface Chat { id: string; title: string; messages: ChatMessage[] }
const fresh = (): Chat => ({ id: `c${Date.now()}`, title: 'New chat', messages: [] });

export default function AiPage() {
  const [chats, setChats] = useState<Chat[]>(() => { const s = localStore.read<Chat[]>('chats', []); return s.length ? s : [fresh()]; });
  const [activeId, setActive] = useState(chats[0].id);
  const active = chats.find((c) => c.id === activeId) ?? chats[0];
  useEffect(() => { localStore.write('chats', chats.filter((c) => c.messages.length).slice(0, 20)); }, [chats]);

  const setMessages = (f: (m: ChatMessage[]) => ChatMessage[]) =>
    setChats((cs) => cs.map((c) => {
      if (c.id !== active.id) return c;
      const messages = f(c.messages);
      return { ...c, messages, title: messages[0]?.text?.slice(0, 40) ?? c.title };
    }));
  const add = () => { if (!active.messages.length) return; const c = fresh(); setChats((cs) => [c, ...cs]); setActive(c.id); };

  return (
    <div className="page">
      <PageHead title="AI Intelligence" subtitle="Ask questions about storage, capacity, movement and approvals." />
      <div className="ai-layout">
        <Panel className="ai-history">
          <button type="button" className="btn primary" onClick={add}>＋ New chat</button>
          <h3 style={{ marginTop: 12 }}>Recent</h3>
          <div className="ai-scroll">
            {chats.filter((c) => c.messages.length).map((c) => <button type="button" key={c.id} className="suggestion" style={c.id === active.id ? { borderColor: '#1d4ed8' } : undefined} onClick={() => setActive(c.id)}>{c.title}</button>)}
          </div>
          {chats.some((c) => c.messages.length) && <button type="button" className="btn" onClick={() => { const c = fresh(); setChats([c]); setActive(c.id); }}>Clear history</button>}
          <p className="note">Chat history is saved in this browser.</p>
        </Panel>
        <Panel><AssistantChat key={active.id} messages={active.messages} setMessages={setMessages} /></Panel>
      </div>
    </div>
  );
}
