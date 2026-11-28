// CONEXIA V2 — home editorial compacta. Somente interface; nenhuma gravação própria.
import React, { useState } from 'react';
import {
  ArrowLeft, ArrowRight, Brain, CalendarDays, CheckCircle2,
  MessageCircle, Plus, Sparkles, Target, Users, Info,
} from 'lucide-react';
import ConexiaEssential from './ConexiaEssential';
import useRelationshipIntelligence from '../lib/useRelationshipIntelligence.js';
import { C } from '../utils/theme';
import marca from '../assets/brand/conexia_icone_transparente.svg';

const FONT = "'DM Sans', sans-serif";
const SERIF = "'Cormorant Garamond', Georgia, serif";
const BORDER = `1px solid ${C.brd}`;
const GOLD_BORDER = `1px solid ${C.gL}`;
const TOOLS = [
  { id: 'pessoas', name: 'Pessoas', Icon: Users },
  { id: 'teia', name: 'Teia', Icon: Target },
  { id: 'danna', name: 'Danna', Icon: Brain },
  { id: 'whatsapp', name: 'WhatsApp', Icon: MessageCircle },
  { id: 'diagnostico', name: 'Diagnóstico', Icon: CheckCircle2 },
  { id: 'insights', name: 'Insights', Icon: Sparkles },
  { id: 'plano', name: 'Meu plano', Icon: CheckCircle2 },
  { id: 'agenda', name: 'Agenda', Icon: CalendarDays },
  { id: 'perfil', name: 'Meu perfil', Icon: Users },
];
const baseButton = {
  minHeight: 46, borderRadius: 11, padding: '10px 12px', cursor: 'pointer',
  fontFamily: FONT, fontSize: 14, fontWeight: 700, display: 'inline-flex',
  gap: 7, alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box',
};
const actionPrimary = { ...baseButton, background: C.gold, color: C.bg, border: GOLD_BORDER };
const actionSecondary = { ...baseButton, background: C.card, color: C.gold, border: GOLD_BORDER };
const shorten = (name) => String(name || '').trim().split(/\s+/)[0];

export default function ConexiaV2Hub({
  firstName = '', userId, contacts = [], interactions = [], isPro = false,
  hasVoiceAccess = false, whatsappEnabled = false, onNavigate,
  onUpdated, onFirstPerson, onPerson,
}) {
  const [subpage, setSubpage] = useState('inicio');
  const [activeContactId, setActiveContactId] = useState(null);
  const [showCriterion, setShowCriterion] = useState(false);
  const [previewDismissed, setPreviewDismissed] = useState([]);
  const [previewMessage, setPreviewMessage] = useState('');
  const intel = useRelationshipIntelligence(userId, contacts, interactions);
  // O motor existente retorna no máximo 3 decisões: 1 principal e até 2 secundárias.
  // Nunca completar as vagas com contatos sem recomendação real.
  const decisions = [intel.main, ...(intel.secondary || [])].filter(Boolean);
  const visible = decisions.filter((item) => !previewDismissed.includes(item.recommendationId));
  const priority = visible[0] || null;
  const others = visible.slice(1, 4);
  const person = contacts.find((c) => String(c.id) === String(priority?.contactId));
  const name = person?.name || priority?.contactName || '';
  const reason = typeof priority?.reason === 'string' ? priority.reason.trim() : '';
  const nextMove = typeof priority?.nextMove === 'string' ? priority.nextMove.trim() : '';
  const genericMove = /^(talvez valha lembrar|vale lembrar|considere retomar)/i.test(nextMove);
  const distinctMove = nextMove && !genericMove && !reason.includes(nextMove);
  const role = [person?.role, person?.company].filter(Boolean).join(' · ');
  const initials = String(name).trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'C';

  const openCycle = (type, contactId) => {
    setActiveContactId(contactId || null);
    setSubpage(type);
  };
  const navigate = (id) => {
    if (id === 'danna' && hasVoiceAccess) onNavigate?.('danna-voz');
    else onNavigate?.(id);
  };
  const simulateSnooze = () => {
    if (!priority?.recommendationId) return;
    setPreviewDismissed((previous) => [...previous, priority.recommendationId]);
    setPreviewMessage('Prioridade oculta apenas nesta prévia. Nenhum contato foi alterado.');
    setShowCriterion(false);
  };

  if (subpage !== 'inicio') {
    return (
      <div style={{ maxWidth: 760, margin: '0 auto', color: C.txt, fontFamily: FONT }}>
        <button type="button" onClick={() => setSubpage('inicio')} style={{ ...actionSecondary, marginBottom: 12 }}>
          <ArrowLeft size={17} /> Início V2
        </button>
        <ConexiaEssential
          key={`${subpage}-${activeContactId || 'livre'}`}
          userId={userId} contacts={contacts} interactions={interactions} isPro={isPro}
          initialContactId={activeContactId}
          initialMode={subpage === 'preparar' ? 'prepare' : 'register'}
          onUpdated={onUpdated} onFirstPerson={onFirstPerson} onPerson={onPerson}
          onBack={() => setSubpage('inicio')}
        />
      </div>
    );
  }

  return (
    <main style={{
      background: C.bg, color: C.txt, fontFamily: FONT, maxWidth: 1040,
      width: '100%', margin: '0 auto', padding: 'clamp(12px, 3vw, 25px)', boxSizing: 'border-box',
    }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
          <img src={marca} width="37" height="37" alt="" aria-hidden="true" style={{ objectFit: 'contain' }}/>
          <div style={{ minWidth: 0 }}>
            <strong style={{ display: 'block', fontFamily: SERIF, fontSize: 26, lineHeight: 1 }}>CONÉXIA</strong>
            <span style={{ display: 'block', fontSize: 11, color: C.txM, letterSpacing: '.05em' }}>INTELIGÊNCIA RELACIONAL</span>
          </div>
        </div>
        <span style={{ fontSize: 11, color: C.gold, border: GOLD_BORDER, borderRadius: 20, padding: '7px 9px' }}>PRÉVIA V2</span>
      </header>

      <section aria-label="Pessoa que merece sua atenção" style={{
        borderRadius: 17, border: GOLD_BORDER,
        background: `linear-gradient(115deg, ${C.gD}, ${C.card} 42%, ${C.card})`,
        padding: 'clamp(14px, 3vw, 22px)',
      }}>
        <div style={{ color: C.gold, fontSize: 12, fontWeight: 800, letterSpacing: '.07em', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Target size={16}/> SUA ATENÇÃO HOJE
        </div>
        {!intel.complete ? (
          <p style={{ fontSize: 14, color: C.txM, margin: '15px 0' }}>Analisando sua rede...</p>
        ) : priority ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
              <div aria-hidden="true" style={{
                width: 49, height: 49, minWidth: 49, borderRadius: 14, border: GOLD_BORDER,
                display: 'grid', placeItems: 'center', fontSize: 19, fontWeight: 700,
                color: C.gold, background: C.sf,
              }}>{initials}</div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <button type="button" onClick={() => onPerson?.(priority.contactId)}
                  style={{ display: 'block', textAlign: 'left', border: 0, background: 'transparent', color: C.txt,
                    padding: 0, cursor: 'pointer', fontFamily: SERIF,
                    fontSize: 'clamp(27px, 5vw, 39px)', fontWeight: 700, lineHeight: 1.05 }}>
                  {name}
                </button>
                {role && <p style={{ margin: '5px 0 0', color: C.txM, fontSize: 13 }}>{role}</p>}
              </div>
            </div>
            <p style={{ color: C.txt, fontSize: 15, lineHeight: 1.55, margin: '13px 0 14px' }}>
              {reason || 'Este contato tem uma prioridade registrada na sua rede.'}
              {distinctMove && <span style={{ display: 'block', color: C.gold, marginTop: 5 }}>{nextMove}</span>}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 9 }}>
              <button type="button" style={actionPrimary} onClick={() => openCycle('preparar', priority.contactId)}>
                <Sparkles size={17}/> Preparar
              </button>
              <button type="button" style={actionSecondary} onClick={() => openCycle('registrar', priority.contactId)}>
                <MessageCircle size={17}/> Registrar
              </button>
            </div>
            <button type="button" onClick={() => setShowCriterion((v) => !v)}
              style={{ marginTop: 9, minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: 7,
                border: 0, background: 'transparent', color: C.txM, fontSize: 13, cursor: 'pointer', padding: '8px 0' }}>
              <Info size={16}/> {showCriterion ? 'Ocultar critério' : 'Por que esta pessoa?'}
            </button>
            {showCriterion && <p style={{ margin: '0 0 5px', color: C.txM, fontSize: 13, lineHeight: 1.5 }}>
              {reason || 'A recomendação considera os dados existentes da sua rede, sem inventar contexto.'}
            </p>}
          </>
        ) : (
          <div style={{ marginTop: 14 }}>
            <p style={{ color: C.txt, fontSize: 15, lineHeight: 1.55 }}>
              {intel.error ? 'Não foi possível carregar o radar completo.' : previewDismissed.length
                ? 'As prioridades desta prévia estão ocultas.' : contacts.length
                  ? 'Nenhuma prioridade sustentada pelos dados agora.' : 'Adicione alguém para começar sua rede.'}
            </p>
            <button type="button" style={actionPrimary} onClick={() => previewDismissed.length
              ? (setPreviewDismissed([]), setPreviewMessage('')) : contacts.length ? navigate('pessoas') : onFirstPerson?.()}>
              {previewDismissed.length ? 'Restaurar radar' : contacts.length ? 'Abrir Pessoas' : 'Adicionar pessoa'} <ArrowRight size={16}/>
            </button>
          </div>
        )}
      </section>

      {intel.complete && others.length > 0 && (
        <section aria-label="Outras pessoas no radar" style={{ marginTop: 17 }}>
          <h2 style={{ fontSize: 14, color: C.gold, letterSpacing: '.045em', margin: '0 0 9px', fontWeight: 700 }}>
            OUTRAS PESSOAS NO RADAR
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {others.map((item) => (
              <button key={item.recommendationId || item.contactId} type="button" onClick={() => onPerson?.(item.contactId)}
                style={{ border: BORDER, background: C.card, color: C.txt, minWidth: 0, minHeight: 94,
                  textAlign: 'left', padding: '12px 9px', borderRadius: 12, cursor: 'pointer',
                  display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
                <Users size={19} color={C.gold}/>
                <span style={{ fontFamily: FONT, fontSize: 13, fontWeight: 700, overflowWrap: 'anywhere' }}>{item.contactName}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Ferramentas do CONÉXIA" style={{ marginTop: 22 }}>
        <h2 style={{ margin: '0 0 11px', fontFamily: SERIF, fontSize: 27, color: C.txt }}>Suas ferramentas</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 9 }}>
          {TOOLS.map(({ id, name: title, Icon }) => (
            <button key={id} type="button" onClick={() => navigate(id)}
              style={{ border: BORDER, borderRadius: 13, padding: '12px 4px', minHeight: 98,
                background: C.card, color: C.txt, minWidth: 0, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, flexDirection: 'column' }}>
              <Icon color={C.gold} size={27} strokeWidth={1.8} aria-hidden="true"/>
              <span style={{ color: C.txt, fontFamily: FONT, fontWeight: 700, fontSize: 12, lineHeight: 1.25, textAlign: 'center' }}>{title}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Recurso de prévia, fora da hierarquia principal e sem gravação de dados. */}
      <footer style={{ marginTop: 20, textAlign: 'center', color: C.txM, fontSize: 12, lineHeight: 1.5 }}>
        Prévia V2 · Registros bloqueados até existir banco de testes isolado.
        {priority && <div style={{ marginTop: 8 }}>
          <button type="button" onClick={simulateSnooze}
            style={{ color: C.txM, background: 'transparent', border: 0, textDecoration: 'underline', minHeight: 44, cursor: 'pointer', fontSize: 12 }}>
            Simular adiamento (não salva)
          </button>
        </div>}
        {previewMessage && <div role="status" style={{ color: C.gold, fontSize: 13 }}>
          {previewMessage} <button type="button" onClick={() => { setPreviewDismissed([]); setPreviewMessage(''); }}
            style={{ color: C.gold, background: 'transparent', border: 0, minHeight: 44, cursor: 'pointer' }}>Restaurar</button>
        </div>}
      </footer>
    </main>
  );
}
