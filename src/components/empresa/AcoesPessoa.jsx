import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';
import { DIMENSION_LABELS, DIM_KEYS } from '../../../shared/orgTeamStats.js';

// "Agir" na página da pessoa: pauta da conversa individual (compartilhada
// com a pessoa), reconhecimento e meta de cobertura. A pessoa vê tudo isso
// no app dela. Os pontos sugeridos para a pauta saem só do que esta página
// já mostra (estados, ritmo, plano e cobertura), sem nenhum dado pessoal.

const font = "'DM Sans'";
const bloco = { background: C.sf, border: `1px solid ${C.brd}`, borderRadius: 12, padding: 16, marginBottom: 14 };
const titulo = { fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 10 };
const input = { background: C.card, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '8px 10px', fontFamily: font, fontSize: 12, color: C.txt, width: '100%', boxSizing: 'border-box' };
const botao = (primario) => ({ background: primario ? C.gold : C.w06, color: primario ? C.bg : C.txt, border: 'none', borderRadius: 8, padding: '7px 12px', fontFamily: font, fontSize: 12, fontWeight: 600, cursor: 'pointer' });
const fData = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : '');

export function sugerirPontos(detalhe, cobertura) {
  const pontos = [];
  const ultima = detalhe?.weeks?.[detalhe.weeks.length - 1]?.states || {};
  const anterior = detalhe?.weeks?.[detalhe.weeks.length - 2]?.states || {};
  const caindo = DIM_KEYS.filter((d) => ultima[d] === 'perdendo_intensidade');
  const subindo = DIM_KEYS.filter((d) => ultima[d] === 'evoluindo' && anterior[d] !== 'evoluindo');
  if (caindo.length) pontos.push(`Conversar sobre ${caindo.map((d) => DIMENSION_LABELS[d]).join(' e ')}, que perdeu intensidade na última leitura.`);
  if (subindo.length) pontos.push(`Reconhecer a evolução em ${subindo.map((d) => DIMENSION_LABELS[d]).join(' e ')}.`);
  const semana = (detalhe?.activity || []).find((a) => a.weeks_ago === 0);
  if (semana && semana.interactions === 0) pontos.push('Entender o que travou os registros nos últimos 7 dias.');
  const plano = detalhe?.plan;
  if (plano?.started) pontos.push(`Ver o que falta na semana ${plano.current_week} do plano de 4 semanas.`);
  if (cobertura && cobertura.accounts_total > 0) {
    const pct = Math.round((100 * cobertura.accounts_covered) / cobertura.accounts_total);
    pontos.push(`Revisar a carteira: ${cobertura.accounts_covered} de ${cobertura.accounts_total} contas com interação recente (${pct}%).`);
  }
  if (!pontos.length) pontos.push('Combinar uma prioridade de relacionamento para as próximas duas semanas.');
  return pontos.slice(0, 3);
}

function Pauta({ memberId, nome, detalhe, cobertura }) {
  const [pautas, setPautas] = useState(null);
  const [nova, setNova] = useState(null);
  const [edicao, setEdicao] = useState({});
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_member_one_on_ones', { p_member_id: memberId });
    setPautas(error ? [] : (data || []));
  }, [memberId]);
  useEffect(() => { carregar(); }, [carregar]);

  const criar = async () => {
    setErro('');
    const { error } = await supabase.rpc('create_one_on_one', { p_member_id: memberId, p_scheduled_for: nova.data || null, p_points: nova.pontos });
    if (error) { setErro('Não foi possível criar a pauta.'); return; }
    setNova(null);
    carregar();
  };

  const salvar = async (p, concluir) => {
    const e = edicao[p.id] || {};
    const { error } = await supabase.rpc('update_one_on_one', {
      p_id: p.id,
      p_points: e.pontos ?? p.points,
      p_agreements: e.combinados ?? p.agreements ?? '',
      p_done: concluir,
    });
    if (error) { setErro('Não foi possível salvar.'); return; }
    setEdicao((x) => ({ ...x, [p.id]: undefined }));
    carregar();
  };

  const aberta = (pautas || []).find((p) => p.status === 'aberta');
  const anteriores = (pautas || []).filter((p) => p.status === 'concluida').slice(0, 3);

  return (
    <div style={bloco}>
      <div style={titulo}>Conversa individual (1:1)</div>
      <div style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.5, marginBottom: 10 }}>
        {nome} vê a mesma pauta antes da conversa e pode acrescentar um ponto. Os combinados ficam salvos para os dois.
      </div>
      {aberta ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontFamily: font, fontSize: 12, color: C.txt }}>Pauta aberta{aberta.scheduled_for ? ` para ${fData(aberta.scheduled_for)}` : ''}</div>
          {(edicao[aberta.id]?.pontos ?? aberta.points).map((pt, i) => (
            <input key={i} value={pt} maxLength={280} onChange={(e) => {
              const pontos = [...(edicao[aberta.id]?.pontos ?? aberta.points)];
              pontos[i] = e.target.value;
              setEdicao((x) => ({ ...x, [aberta.id]: { ...(x[aberta.id] || {}), pontos } }));
            }} style={input} />
          ))}
          <div style={{ fontFamily: font, fontSize: 12, color: aberta.member_point ? C.txt : C.txL }}>
            Ponto de {nome}: {aberta.member_point || 'ainda não acrescentou'}
          </div>
          <textarea
            rows={3}
            maxLength={2000}
            placeholder="Combinados da conversa"
            value={edicao[aberta.id]?.combinados ?? aberta.agreements ?? ''}
            onChange={(e) => setEdicao((x) => ({ ...x, [aberta.id]: { ...(x[aberta.id] || {}), combinados: e.target.value } }))}
            style={{ ...input, resize: 'vertical' }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => salvar(aberta, false)} style={botao(false)}>Salvar</button>
            <button onClick={() => salvar(aberta, true)} style={botao(true)}>Concluir conversa</button>
          </div>
        </div>
      ) : nova ? (
        <div style={{ display: 'grid', gap: 8 }}>
          {nova.pontos.map((pt, i) => (
            <input key={i} value={pt} maxLength={280} onChange={(e) => {
              const pontos = [...nova.pontos];
              pontos[i] = e.target.value;
              setNova({ ...nova, pontos });
            }} style={input} />
          ))}
          {nova.pontos.length < 3 && (
            <button onClick={() => setNova({ ...nova, pontos: [...nova.pontos, ''] })} style={{ ...botao(false), justifySelf: 'start' }}>Mais um ponto</button>
          )}
          <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', gap: 8, alignItems: 'center' }}>
            Data da conversa
            <input type="date" value={nova.data} onChange={(e) => setNova({ ...nova, data: e.target.value })} style={{ ...input, width: 'auto' }} />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={criar} style={botao(true)}>Compartilhar pauta com {nome}</button>
            <button onClick={() => setNova(null)} style={botao(false)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setNova({ pontos: sugerirPontos(detalhe, cobertura), data: '' })} style={botao(true)}>Preparar pauta</button>
      )}
      {anteriores.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ ...titulo, marginBottom: 6 }}>Combinados anteriores</div>
          {anteriores.map((p) => (
            <div key={p.id} style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.5, marginBottom: 4 }}>
              <strong style={{ color: C.txt }}>{fData(p.scheduled_for || p.updated_at)}</strong> · {p.agreements || 'sem combinados registrados'}
            </div>
          ))}
        </div>
      )}
      {erro && <div style={{ fontFamily: font, fontSize: 12, color: C.cor, marginTop: 6 }}>{erro}</div>}
    </div>
  );
}

function Reconhecer({ memberId, nome }) {
  const [dim, setDim] = useState('');
  const [msg, setMsg] = useState('');
  const [enviados, setEnviados] = useState(null);
  const [aviso, setAviso] = useState('');

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_member_recognitions', { p_member_id: memberId });
    setEnviados(error ? [] : (data || []));
  }, [memberId]);
  useEffect(() => { carregar(); }, [carregar]);

  const enviar = async () => {
    setAviso('');
    const { error } = await supabase.rpc('give_recognition', { p_member_id: memberId, p_dimension: dim || null, p_message: msg });
    if (error) { setAviso('Não foi possível enviar.'); return; }
    setMsg('');
    setDim('');
    setAviso(`${nome} vai ver o reconhecimento na tela Hoje do app.`);
    carregar();
  };

  return (
    <div style={bloco}>
      <div style={titulo}>Reconhecer uma evolução</div>
      <div style={{ display: 'grid', gap: 8 }}>
        <select value={dim} onChange={(e) => setDim(e.target.value)} style={input}>
          <option value="">Sem dimensão específica</option>
          {DIM_KEYS.map((d) => <option key={d} value={d}>{DIMENSION_LABELS[d]}</option>)}
        </select>
        <textarea rows={2} maxLength={280} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={`O que ${nome} fez bem`} style={{ ...input, resize: 'vertical' }} />
        <button onClick={enviar} disabled={!msg.trim()} style={{ ...botao(true), justifySelf: 'start', opacity: msg.trim() ? 1 : 0.5 }}>Enviar reconhecimento</button>
        {aviso && <div style={{ fontFamily: font, fontSize: 12, color: C.txM }}>{aviso}</div>}
      </div>
      {enviados && enviados.length > 0 && (
        <div style={{ marginTop: 10 }}>
          {enviados.slice(0, 3).map((r) => (
            <div key={r.id} style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.5 }}>
              {new Date(r.created_at).toLocaleDateString('pt-BR')} · {r.from_name}: {r.message}{r.seen_at ? ' · visto' : ''}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Meta({ memberId, nome, cobertura, onSaved }) {
  const [alvo, setAlvo] = useState(cobertura?.target_pct ? String(cobertura.target_pct) : '80');
  const [janela, setJanela] = useState(cobertura?.window_days ? String(cobertura.window_days) : '30');
  const [aviso, setAviso] = useState('');

  const salvar = async (remover) => {
    setAviso('');
    const { error } = await supabase.rpc('set_coverage_goal', {
      p_member_id: memberId,
      p_target_pct: remover ? null : Math.min(100, Math.max(1, parseInt(alvo, 10) || 80)),
      p_window_days: Math.min(120, Math.max(7, parseInt(janela, 10) || 30)),
    });
    if (error) { setAviso('Não foi possível salvar.'); return; }
    setAviso(remover ? 'Meta retirada.' : `Meta combinada. ${nome} vê a meta e o andamento no app.`);
    onSaved();
  };

  const total = cobertura?.accounts_total || 0;
  const feitas = cobertura?.accounts_covered || 0;

  return (
    <div style={bloco}>
      <div style={titulo}>Meta de cobertura da carteira</div>
      <div style={{ fontFamily: font, fontSize: 13, color: C.txt, marginBottom: 10 }}>
        {total === 0
          ? `${nome} ainda não tem contas da empresa sob responsabilidade.`
          : `Hoje: ${feitas} de ${total} contas com interação nos últimos ${cobertura?.window_days || 30} dias (${Math.round((100 * feitas) / total)}%).`}
        {cobertura?.target_pct ? ` Meta combinada: ${cobertura.target_pct}%.` : ''}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', gap: 6, alignItems: 'center' }}>
          Meta
          <input type="number" min="1" max="100" value={alvo} onChange={(e) => setAlvo(e.target.value)} style={{ ...input, width: 70 }} />%
        </label>
        <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', gap: 6, alignItems: 'center' }}>
          em
          <input type="number" min="7" max="120" value={janela} onChange={(e) => setJanela(e.target.value)} style={{ ...input, width: 70 }} />dias
        </label>
        <button onClick={() => salvar(false)} style={botao(true)}>Combinar meta</button>
        {cobertura?.target_pct ? <button onClick={() => salvar(true)} style={botao(false)}>Retirar meta</button> : null}
      </div>
      {aviso && <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginTop: 6 }}>{aviso}</div>}
    </div>
  );
}

export default function AcoesPessoa({ memberId, detalhe }) {
  const [cobertura, setCobertura] = useState(undefined);
  const nome = detalhe?.first_name || 'a pessoa';

  const carregarCobertura = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_member_coverage', { p_member_id: memberId });
    setCobertura(error ? null : (Array.isArray(data) ? data[0] : data) || null);
  }, [memberId]);
  useEffect(() => { carregarCobertura(); }, [carregarCobertura]);

  if (cobertura === undefined) return null;

  return (
    <>
      <Pauta memberId={memberId} nome={nome} detalhe={detalhe} cobertura={cobertura} />
      <Reconhecer memberId={memberId} nome={nome} />
      <Meta memberId={memberId} nome={nome} cobertura={cobertura} onSaved={carregarCobertura} />
    </>
  );
}
