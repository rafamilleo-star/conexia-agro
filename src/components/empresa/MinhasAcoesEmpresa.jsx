import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';
import { DIMENSION_LABELS } from '../../../shared/orgTeamStats.js';

// Na tela Hoje, para quem está numa empresa: reconhecimentos novos, a
// pauta da próxima conversa com o gestor (com espaço para o próprio
// ponto), o foco da semana e a meta de cobertura. Sem empresa, nada aparece.

const font = "'DM Sans'";
const box = { background: C.card, border: `1px solid ${C.brd}`, borderRadius: 12, padding: '14px 16px', marginBottom: 12 };
const rotulo = { fontFamily: font, fontSize: 10, fontWeight: 700, color: C.gold, textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 6 };
const fData = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : '');

export default function MinhasAcoesEmpresa({ userId }) {
  const [recs, setRecs] = useState([]);
  const [pauta, setPauta] = useState(null);
  const [focos, setFocos] = useState([]);
  const [meta, setMeta] = useState(null);
  const [ponto, setPonto] = useState('');
  const [salvo, setSalvo] = useState('');

  const carregar = useCallback(async () => {
    const [r, p, f, m] = await Promise.all([
      supabase.rpc('get_my_recognitions'),
      supabase.rpc('get_my_one_on_ones'),
      supabase.rpc('get_my_weekly_focus'),
      supabase.rpc('get_member_coverage', { p_member_id: userId }),
    ]);
    setRecs((r.data || []).filter((x) => !x.seen_at));
    const aberta = (p.data || []).find((x) => x.status === 'aberta') || null;
    setPauta(aberta);
    setPonto(aberta?.member_point || '');
    setFocos(f.data || []);
    const metaRow = Array.isArray(m.data) ? m.data[0] : m.data;
    setMeta(metaRow?.target_pct ? metaRow : null);
  }, [userId]);
  useEffect(() => { carregar(); }, [carregar]);

  const verRecs = async () => {
    await supabase.rpc('mark_my_recognitions_seen');
    setRecs([]);
  };

  const salvarPonto = async () => {
    const { error } = await supabase.rpc('set_one_on_one_member_point', { p_id: pauta.id, p_text: ponto });
    setSalvo(error ? 'Não foi possível salvar.' : 'Seu ponto está na pauta.');
  };

  const marcarFoco = async (f) => {
    await supabase.rpc('checkin_weekly_focus', { p_focus_id: f.focus_id, p_done: !f.done });
    carregar();
  };

  if (!recs.length && !pauta && !focos.length && !meta) return null;

  return (
    <div>
      {recs.map((r) => (
        <div key={r.id} style={{ ...box, borderColor: C.gL, background: `linear-gradient(135deg, ${C.gold}14, ${C.gold}04)` }}>
          <div style={rotulo}>Reconhecimento de {r.from_name || 'seu gestor'}</div>
          <div style={{ fontFamily: font, fontSize: 14, color: C.txt, lineHeight: 1.5 }}>{r.message}</div>
          {r.dimension && <div style={{ fontFamily: font, fontSize: 11, color: C.txM, marginTop: 4 }}>{DIMENSION_LABELS[r.dimension]}</div>}
        </div>
      ))}
      {recs.length > 0 && (
        <button onClick={verRecs} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 11, color: C.txL, cursor: 'pointer', margin: '-4px 0 12px' }}>Marcar como visto</button>
      )}

      {pauta && (
        <div style={box}>
          <div style={rotulo}>Sua próxima conversa com {pauta.manager_name || 'o gestor'}{pauta.scheduled_for ? ` · ${fData(pauta.scheduled_for)}` : ''}</div>
          <ul style={{ margin: '0 0 8px', paddingLeft: 18, fontFamily: font, fontSize: 13, color: C.txt, lineHeight: 1.55 }}>
            {(pauta.points || []).map((p, i) => <li key={i}>{p}</li>)}
          </ul>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input value={ponto} maxLength={280} onChange={(e) => { setPonto(e.target.value); setSalvo(''); }} placeholder="Acrescente o seu ponto para a conversa" style={{ flex: '1 1 220px', background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '7px 10px', fontFamily: font, fontSize: 12, color: C.txt }} />
            <button onClick={salvarPonto} disabled={ponto === (pauta.member_point || '')} style={{ background: C.gold, color: C.bg, border: 'none', borderRadius: 8, padding: '7px 12px', fontFamily: font, fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: ponto === (pauta.member_point || '') ? 0.5 : 1 }}>Salvar</button>
          </div>
          {salvo && <div style={{ fontFamily: font, fontSize: 11, color: C.txM, marginTop: 6 }}>{salvo}</div>}
        </div>
      )}

      {focos.map((f) => (
        <div key={f.focus_id} style={{ ...box, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={rotulo}>Foco da semana · {f.manager_name || 'equipe'}</div>
            <div style={{ fontFamily: font, fontSize: 14, fontWeight: 700, color: C.txt }}>{DIMENSION_LABELS[f.dimension]}</div>
            {f.message && <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginTop: 2 }}>{f.message}</div>}
          </div>
          <button onClick={() => marcarFoco(f)} style={{ background: f.done ? C.grnD : C.w06, border: `1px solid ${f.done ? `${C.grn}50` : C.brd}`, borderRadius: 8, padding: '7px 12px', fontFamily: font, fontSize: 12, fontWeight: 600, color: f.done ? C.grn : C.txt, cursor: 'pointer' }}>
            {f.done ? 'Cumprido' : 'Marcar como cumprido'}
          </button>
        </div>
      ))}

      {meta && (
        <div style={box}>
          <div style={rotulo}>Meta combinada com {meta.set_by_name || 'o gestor'}</div>
          <div style={{ fontFamily: font, fontSize: 13, color: C.txt }}>
            {meta.target_pct}% das suas contas da empresa com interação em {meta.window_days} dias.
            {meta.accounts_total > 0 ? ` Hoje: ${meta.accounts_covered} de ${meta.accounts_total} (${Math.round((100 * meta.accounts_covered) / meta.accounts_total)}%).` : ' Você ainda não tem contas da empresa.'}
          </div>
        </div>
      )}
    </div>
  );
}
