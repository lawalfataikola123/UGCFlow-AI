import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Headphones, MessageCircle, Plus, Send, ShieldCheck, Trash2 } from 'lucide-react';

type Conversation = { id: string; customer_id: string; subject: string; status: 'open'|'closed'; updated_at: string };
type SupportMessage = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string };

export default function SupportChat({ supabase, userId, notify }: { supabase: SupabaseClient; userId: string; notify: (message: string) => void }) {
  const notifyRef = useRef(notify);
  useEffect(() => { notifyRef.current = notify; }, [notify]);
  const [role, setRole] = useState('brand');
  const [pro, setPro] = useState(false);
  const [loading, setLoading] = useState(true);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState('');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [subject, setSubject] = useState('Help with UGCFlow AI');
  const [starting, setStarting] = useState(false);
  const isAdmin = role === 'admin';
  const active = useMemo(() => conversations.find(c => c.id === activeId) || null, [conversations, activeId]);

  const loadConversations = useCallback(async () => {
    const { data, error } = await supabase.from('support_conversations').select('*').order('updated_at', { ascending: false });
    if (error) { notifyRef.current(error.message.includes('support_conversations') ? 'Apply the support-chat database migration first.' : error.message); return; }
    const rows = (data || []) as Conversation[];
    setConversations(rows);
    setActiveId(current => current && rows.some(row => row.id === current) ? current : rows[0]?.id || '');
  }, [supabase]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ data: profile }, { data: subscription }] = await Promise.all([
        supabase.from('profiles').select('role').eq('id', userId).maybeSingle(),
        supabase.from('subscriptions').select('plan,status,current_period_end').eq('user_id', userId).maybeSingle()
      ]);
      if (!alive) return;
      setRole(profile?.role || 'brand');
      const current = subscription as any;
      setPro(!!current && current.status === 'active' && ['pro_monthly','pro_lifetime'].includes(current.plan) && (!current.current_period_end || new Date(current.current_period_end).getTime() > Date.now()));
      await loadConversations();
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [supabase, userId, loadConversations]);

  useEffect(() => {
    if (!activeId) { setMessages([]); return; }
    let alive = true;
    supabase.from('support_messages').select('*').eq('conversation_id', activeId).order('created_at', { ascending: true })
      .then(({ data, error }) => { if (alive) { if (error) notifyRef.current(error.message); else setMessages((data || []) as SupportMessage[]); } });
    const channel = supabase.channel('support-messages-' + activeId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_messages', filter: 'conversation_id=eq.' + activeId }, payload => {
        if (payload.eventType === 'INSERT') {
          const incoming = payload.new as SupportMessage;
          setMessages(current => current.some(message => message.id === incoming.id) ? current : [...current, incoming]);
        } else if (payload.eventType === 'DELETE') {
          const removed = payload.old as Partial<SupportMessage>;
          if (removed.id) setMessages(current => current.filter(message => message.id !== removed.id));
        }
      }).subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, [supabase, activeId]);

  useEffect(() => {
    const channel = supabase.channel('support-conversation-list-' + userId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_conversations' }, () => { void loadConversations(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supabase, userId, loadConversations]);

  async function startConversation() {
    if (!pro && !isAdmin) return;
    setStarting(true);
    const { data, error } = await supabase.from('support_conversations').insert({ customer_id: userId, subject: subject.trim() || 'Customer support' }).select('*').single();
    setStarting(false);
    if (error) { notifyRef.current(error.message); return; }
    const row = data as Conversation;
    setConversations(current => [row, ...current]);
    setActiveId(row.id);
  }
  async function deleteMessage(message: SupportMessage) {
    if (message.sender_id !== userId && !isAdmin) return;
    if (!window.confirm('Delete this message? This cannot be undone.')) return;
    const { error } = await supabase.from('support_messages').delete().eq('id', message.id);
    if (error) { notifyRef.current(error.message); return; }
    setMessages(current => current.filter(item => item.id !== message.id));
  }

  async function sendMessage() {
    const body = draft.trim();
    if (!body || !active || active.status !== 'open') return;
    setDraft('');
    const { error } = await supabase.from('support_messages').insert({ conversation_id: active.id, sender_id: userId, body });
    if (error) { setDraft(body); notifyRef.current(error.message); return; }
  }

  if (loading) return <section className="panel empty"><Headphones/><p>Loading support chat…</p></section>;
  if (!pro && !isAdmin) return <section className="panel empty support-gate"><div className="glow"><ShieldCheck/></div><h3>Customer chat is a Pro benefit</h3><p>Upgrade to Pro Monthly or Pro Lifetime to open a private support conversation. Free accounts can still use the Help Center.</p><small className="tag">PRO MEMBERS ONLY</small></section>;

  return <section className="support-layout">
    <aside className="panel support-list">
      <div className="block-head"><div><h3>{isAdmin ? 'Support inbox' : 'Your conversations'}</h3><p>{isAdmin ? 'Customer support requests' : 'Private support with UGCFlow AI'}</p></div><Headphones size={18}/></div>
      {isAdmin ? <button className="secondary" onClick={loadConversations}>Refresh inbox</button> : <div className="support-new"><input value={subject} onChange={e=>setSubject(e.target.value)} aria-label="Conversation subject" placeholder="What do you need help with?"/><button className="primary" disabled={starting} onClick={startConversation}><Plus size={15}/> New chat</button></div>}
      <div className="support-threads">{conversations.map(conversation => <button key={conversation.id} className={'support-thread '+(activeId===conversation.id?'selected':'')} onClick={()=>setActiveId(conversation.id)}><b>{conversation.subject}</b><small>{isAdmin ? 'Customer: '+conversation.customer_id.slice(0,8) : 'Support team'} · {conversation.status}</small></button>)}{!conversations.length&&<p className="support-muted">{isAdmin?'No support requests yet.':'Start a conversation whenever you need help.'}</p>}</div>
    </aside>
    <div className="panel support-room">
      {active ? <><div className="support-room-head"><span><b>{active.subject}</b><small>{active.status==='open'?'Support conversation open':'Conversation closed'}</small></span><span className="tag">{isAdmin?'ADMIN INBOX':'PRIVATE CHAT'}</span></div><div className="support-messages">{messages.map(message=><div key={message.id} className={'support-bubble '+(message.sender_id===userId?'mine':'theirs')}><small>{message.sender_id===userId?'You':isAdmin?'Customer':'UGCFlow AI Support'} · {new Date(message.created_at).toLocaleString()}</small><p>{message.body}</p>{(message.sender_id===userId||isAdmin)&&<button type="button" className="secondary support-delete-message" onClick={()=>void deleteMessage(message)} aria-label="Delete message"><Trash2 size={13}/> Delete</button>}</div>)}{!messages.length&&<div className="support-muted">Send a message to begin this conversation.</div>}</div><form className="support-compose" onSubmit={e=>{e.preventDefault();void sendMessage()}}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder={active.status==='open'?'Write a message…':'This conversation is closed'} disabled={active.status!=='open'} maxLength={5000}/><button className="primary" type="submit" disabled={!draft.trim()||active.status!=='open'} aria-label="Send message"><Send size={16}/></button></form></> : <div className="empty"><MessageCircle size={28}/><h3>{isAdmin?'Choose a customer conversation':'Start a support conversation'}</h3><p>Your messages and replies will appear here.</p></div>}
    </div>
  </section>;
}
