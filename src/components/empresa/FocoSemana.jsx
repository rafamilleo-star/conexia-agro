import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';
import { DIMENSION_LABELS, DIM_KEYS } from '../../../shared/orgTeamStats.js';

// Foco da semana, na aba Empresa: o gestor escolhe uma dimensão, que
// aparece como missão opcional para a equipe dele. Ele vê só quantas
// pessoas cumpriram, e só com 3 pessoas ou mais na equipe.

const font = "'DM Sans'";
const input = { background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '7px 10px', fontFamily: font, fontSize: 12, color: C.txt };

export default function FocoSemana({ organizationId }) {
  const [foco, setFoco] = useState(undefined);
  const [editando, setEditando] = useState(false);
  const [dim, setDim] = useState('escuta_relacional');
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_weekly_focus_status', { p_organization_id: organizationId });
    if (error) { setFoco(null); return; }
    const row = Array.isArray(data) ? data[0] : data;
    setFoco(row || null);
    if (row) { setDim(row.dimension); setMsg(row.message || ''); }
  }, [organizationId]);
  useEffect(() => { carregar(); }, [carregar]);

  const salvar = async () => {
    setErro('');
    const { error } = await supabase.rpc('set_weekly_focus', { p_organization_id: organizationId, p_dimension: dim, p_message: msg });
    if (error) { setErro('Não foi possível salvar o foco.'); return; }
    setEditando(false);
    carregar();
  };

  if (foco === undefined) return null;

  return (
    <div style={{ background: C.card, border: `1px solid ${C.brd}`, borderRadius: 12, padding: 18, marginBottom: 20 }}>
      <div style={{ fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 10 }}>Foco da semana</div>
      {foco && !editando ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <div style={{ fontFamily: font, fontSize: 15, fontWeight: 700, color: C.gold }}>{DIMENSION_LABELS[foco.dimension]}</div>
            {foco.message && <div style={{ fontFamily: font, fontSize: 13, color: C.txt, marginTop: 4 }}>{foco.message}</div>}
            <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginTop: 6 }}>
              {foco.done_count === null || foco.done_count === undefined
                ? 'A contagem de quem cumpriu aparece com 3 pessoas ou mais na equipe.'
                : `${foco.done_count} de ${foco.team_size} pessoas marcaram que cumpriram.`}
            </div>
          </div>
          <button onClick={() => setEditando(true)} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 12, color: C.gold, cursor: 'pointer' }}>Trocar</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.5 }}>
            Escolha uma dimensão para a equipe praticar nesta semana. Ela aparece para cada pessoa na tela Hoje como missão opcional.
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select value={dim} onChange={(e) => setDim(e.target.value)} style={input}>
              {DIM_KEYS.map((d) => <option key={d} value={d}>{DIMENSION_LABELS[d]}</option>)}
            </select>
            <input value={msg} maxLength={280} onChange={(e) => setMsg(e.target.value)} placeholder="Uma frase para a equipe (opcional)" style={{ ...input, flex: '1 1 220px' }} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={salvar} style={{ background: C.gold, color: C.bg, border: 'none', borderRadius: 8, padding: '7px 12px', fontFamily: font, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Definir foco</button>
            {foco && <button onClick={() => setEditando(false)} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 12, color: C.txM, cursor: 'pointer' }}>Cancelar</button>}
          </div>
          {erro && <div style={{ fontFamily: font, fontSize: 12, color: C.cor }}>{erro}</div>}
        </div>
      )}
    </div>
  );
}
