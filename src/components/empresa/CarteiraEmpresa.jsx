import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';
import { TIPOS_CONTA } from './ContaEmpresaContato';
import { ITYPES } from '../../data/constants';
import { janelaDaConta } from '../../../shared/janelaCompra.js';

const TIPO_INTERACAO = Object.fromEntries(ITYPES.map((t) => [t.value, t.label]));

// "Entender" e "Agir" sobre a carteira da empresa, na aba Empresa. O admin
// vê todas as contas; o gestor vê as da própria equipe, as dele e as sem
// dono (o banco aplica o escopo em get_org_accounts). Só as contas que as
// pessoas marcaram como da empresa, ou que o admin cadastrou, aparecem
// aqui: a rede pessoal nunca.

const font = "'DM Sans'";
const card = { background: C.card, border: `1px solid ${C.brd}`, borderRadius: 12, padding: 18, marginBottom: 20 };
const titulo = { fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 10 };
const input = { background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '6px 8px', fontFamily: font, fontSize: 12, color: C.txt, minWidth: 0 };
const STATUS = {
  em_dia: { label: 'Em dia', cor: C.grn },
  atencao: { label: '30 a 60 dias', cor: C.amb },
  esfriando: { label: 'Esfriando', cor: C.cor },
};
const TIPO_LABEL = Object.fromEntries(TIPOS_CONTA);
const fData = (d) => (d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');
// Data de hoje em São Paulo (AAAA-MM-DD), para comparar com next_action_date.
export const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
// Uma data sem hora ('2027-01-06') vira meio-dia, para não voltar um dia no fuso.
const fDia = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : '');
export const passoVencido = (conta) => Boolean(conta.next_action && conta.next_action_date && String(conta.next_action_date).slice(0, 10) < hojeSP());

function Numero({ label, value, sub, accent }) {
  return (
    <div style={{ flex: '1 1 140px', minWidth: 140 }}>
      <div style={{ fontFamily: font, fontSize: 10, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>{label}</div>
      <div style={{ fontFamily: font, fontSize: 24, fontWeight: 700, color: accent || C.txt, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontFamily: font, fontSize: 11, color: C.txM, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

function LinhaConta({ conta, responsaveis, isAdmin, onChanged }) {
  const [aberto, setAberto] = useState(false);
  const [interacoes, setInteracoes] = useState(null);
  const [pedido, setPedido] = useState(conta.attention_note || '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const st = STATUS[conta.status] || STATUS.esfriando;
  const janela = janelaDaConta(conta.main_culture);
  const vencido = passoVencido(conta);

  const abrir = async () => {
    const novo = !aberto;
    setAberto(novo);
    if (novo && !interacoes) {
      const { data, error } = await supabase.rpc('get_org_account_interactions', { p_account_id: conta.account_id });
      setInteracoes(error ? [] : (data || []));
    }
  };

  const rodar = async (fn, args) => {
    setOcupado(true);
    setErro('');
    const { error } = await supabase.rpc(fn, args);
    setOcupado(false);
    if (error) { setErro(error.message?.includes('invalid_owner') ? 'Essa pessoa não pode receber a conta.' : 'Não foi possível salvar. Tente de novo.'); return; }
    onChanged();
  };

  return (
    <div style={{ background: C.sf, border: `1px solid ${C.brd}`, borderRadius: 10, padding: '12px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: st.cor, flexShrink: 0 }} title={st.label} />
        <div style={{ flex: '1 1 180px', minWidth: 140 }}>
          <div style={{ fontFamily: font, fontSize: 13, fontWeight: 700, color: C.txt }}>{conta.name}</div>
          <div style={{ fontFamily: font, fontSize: 11, color: C.txL }}>
            {[TIPO_LABEL[conta.account_type], conta.main_culture, [conta.city, conta.state_code].filter(Boolean).join('/')].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div style={{ fontFamily: font, fontSize: 12, color: C.txM, minWidth: 120 }}>
          {conta.owner_name ? `Com ${conta.owner_name}` : <span style={{ color: C.cor }}>Sem dono</span>}
        </div>
        <div style={{ fontFamily: font, fontSize: 12, color: st.cor, minWidth: 140 }}>
          {conta.last_interaction_at ? `Última: ${fData(conta.last_interaction_at)}` : 'Nenhuma interação'}
          {conta.interactions_30d > 0 ? ` · ${conta.interactions_30d} em 30 dias` : ''}
        </div>
        <button onClick={abrir} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 12, color: C.gold, cursor: 'pointer' }}>{aberto ? 'Fechar' : 'Abrir'}</button>
      </div>
      {janela && (
        <div style={{ fontFamily: font, fontSize: 11, color: conta.status !== 'em_dia' ? C.cor : C.txL, marginTop: 6 }}>
          {janela.agora ? 'Janela de compra aberta' : 'Janela de compra abre no próximo mês'}: {janela.rotulo}
        </div>
      )}
      {vencido && (
        <div style={{ fontFamily: font, fontSize: 11, color: C.cor, marginTop: 6 }}>Próximo passo vencido em {fDia(conta.next_action_date)}: {conta.next_action}</div>
      )}
      {conta.attention_note && !aberto && (
        <div style={{ fontFamily: font, fontSize: 11, color: C.amb, marginTop: 6 }}>Atenção pedida: {conta.attention_note}</div>
      )}
      {aberto && (
        <div style={{ marginTop: 12, borderTop: `1px solid ${C.brd}`, paddingTop: 12, display: 'grid', gap: 12 }}>
          {conta.next_action && (
            <div style={{ fontFamily: font, fontSize: 12, color: C.txt }}>Próxima ação: {conta.next_action}{conta.next_action_date ? ` (${fDia(conta.next_action_date)})` : ''}</div>
          )}
          <div>
            <div style={{ ...titulo, marginBottom: 6 }}>Interações</div>
            {!interacoes ? (
              <div style={{ fontFamily: font, fontSize: 12, color: C.txM }}>Carregando…</div>
            ) : interacoes.length === 0 ? (
              <div style={{ fontFamily: font, fontSize: 12, color: C.txM }}>Nenhuma interação registrada nesta conta.</div>
            ) : (
              <div style={{ display: 'grid', gap: 4 }}>
                {interacoes.map((i, n) => (
                  <div key={n} style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.5 }}>
                    <strong style={{ color: C.txt }}>{fData(i.interaction_at)}</strong> · {TIPO_INTERACAO[i.interaction_type] || i.interaction_type || 'interação'} · {i.author_name}
                    {i.shared_text ? <span style={{ color: C.txt }}> — {i.shared_text}</span> : null}
                  </div>
                ))}
                <div style={{ fontFamily: font, fontSize: 11, color: C.txL }}>O texto só aparece quando a pessoa escolheu compartilhar com a equipe.</div>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', alignItems: 'center', gap: 6 }}>
              Responsável
              <select
                value={conta.owner_id || ''}
                disabled={ocupado}
                onChange={(e) => rodar('org_transfer_account', { p_account_id: conta.account_id, p_new_owner: e.target.value || null })}
                style={input}
              >
                <option value="">Sem dono</option>
                {responsaveis.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input value={pedido} maxLength={280} onChange={(e) => setPedido(e.target.value)} placeholder="Pedir atenção: o que precisa acontecer nesta conta" style={{ ...input, flex: '1 1 240px' }} />
            <button onClick={() => rodar('org_request_account_attention', { p_account_id: conta.account_id, p_note: pedido })} disabled={ocupado || pedido === (conta.attention_note || '')} style={{ background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '6px 12px', fontFamily: font, fontSize: 12, color: C.txt, cursor: 'pointer', opacity: ocupado || pedido === (conta.attention_note || '') ? 0.5 : 1 }}>
              {pedido.trim() ? 'Pedir atenção' : 'Retirar pedido'}
            </button>
            {isAdmin && (
              <button onClick={() => { if (window.confirm(`Tirar ${conta.name} da carteira? O histórico das interações continua com quem registrou.`)) rodar('org_archive_account', { p_account_id: conta.account_id }); }} disabled={ocupado} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 11, color: C.txL, cursor: 'pointer' }}>
                Tirar da carteira
              </button>
            )}
          </div>
          {erro && <div style={{ fontFamily: font, fontSize: 12, color: C.cor }}>{erro}</div>}
        </div>
      )}
    </div>
  );
}

export default function CarteiraEmpresa({ organizationId, isAdmin, people, me, onContas }) {
  const [contas, setContas] = useState(null);
  const [erro, setErro] = useState('');
  const [filtro, setFiltro] = useState({ status: '', cultura: '', uf: '', dono: '' });
  const [nova, setNova] = useState(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_org_accounts', { p_organization_id: organizationId });
    if (error) { setErro('Não foi possível carregar a carteira.'); return; }
    setErro('');
    setContas(data || []);
    onContas?.(data || []);
  }, [organizationId, onContas]);

  useEffect(() => { carregar(); }, [carregar]);

  const responsaveis = useMemo(() => {
    const lista = (people || []).map((p) => ({ id: p.member_id, name: p.first_name || '—' }));
    if (me?.id && !lista.some((r) => r.id === me.id)) lista.unshift({ id: me.id, name: `${me.name || 'Eu'} (você)` });
    return lista;
  }, [people, me]);

  const culturas = useMemo(() => [...new Set((contas || []).map((c) => c.main_culture).filter(Boolean))].sort(), [contas]);
  const ufs = useMemo(() => [...new Set((contas || []).map((c) => c.state_code).filter(Boolean))].sort(), [contas]);

  const filtradas = useMemo(() => (contas || []).filter((c) =>
    (!filtro.status || (filtro.status === 'sem_dono' ? !c.owner_id : c.status === filtro.status))
    && (!filtro.cultura || c.main_culture === filtro.cultura)
    && (!filtro.uf || c.state_code === filtro.uf)
    && (!filtro.dono || c.owner_id === filtro.dono)
  ).sort((a, b) => {
    // Dentro de cada situação, quem está na janela de compra vem antes.
    const peso = { esfriando: 0, atencao: 1, em_dia: 2 };
    const naJanela = (c) => (janelaDaConta(c.main_culture) ? 0 : 1);
    return (a.owner_id ? 1 : 0) - (b.owner_id ? 1 : 0) || (peso[a.status] ?? 3) - (peso[b.status] ?? 3) || naJanela(a) - naJanela(b) || a.name.localeCompare(b.name, 'pt-BR');
  }), [contas, filtro]);

  const criar = async () => {
    const { error } = await supabase.rpc('org_create_account', {
      p_organization_id: organizationId,
      p_name: nova.name,
      p_account_type: nova.type,
      p_main_culture: nova.culture || null,
      p_city: nova.city || null,
      p_state_code: nova.uf || null,
      p_owner_id: nova.owner || null,
    });
    if (error) { setErro('Não foi possível cadastrar a conta.'); return; }
    setNova(null);
    carregar();
  };

  if (!contas) return erro ? <div style={{ ...card, fontFamily: font, fontSize: 13, color: C.txM }}>{erro}</div> : null;

  const total = contas.length;
  const semDono = contas.filter((c) => !c.owner_id).length;

  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={titulo}>Carteira da empresa</div>
        {isAdmin && !nova && (
          <button onClick={() => setNova({ name: '', type: 'produtor', culture: '', city: '', uf: '', owner: '' })} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 12, color: C.gold, cursor: 'pointer' }}>Cadastrar conta</button>
        )}
      </div>

      {total === 0 && !nova ? (
        <div style={{ fontFamily: font, fontSize: 13, color: C.txM, lineHeight: 1.55 }}>
          Ainda não há contas na carteira. Elas entram quando alguém da equipe marca um contato como conta da empresa, no detalhe do contato, ou quando o admin cadastra uma conta aqui.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
            <Numero label="Contas" value={total} sub="na carteira da empresa" />
            <Numero label="Sem dono" value={semDono} sub="precisam de um responsável" accent={semDono ? C.amb : undefined} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <select value={filtro.status} onChange={(e) => setFiltro({ ...filtro, status: e.target.value })} style={input}>
              <option value="">Todas as situações</option>
              <option value="esfriando">Esfriando</option>
              <option value="atencao">30 a 60 dias</option>
              <option value="em_dia">Em dia</option>
              <option value="sem_dono">Sem dono</option>
            </select>
            {culturas.length > 0 && (
              <select value={filtro.cultura} onChange={(e) => setFiltro({ ...filtro, cultura: e.target.value })} style={input}>
                <option value="">Todas as culturas</option>
                {culturas.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            {ufs.length > 0 && (
              <select value={filtro.uf} onChange={(e) => setFiltro({ ...filtro, uf: e.target.value })} style={input}>
                <option value="">Todos os estados</option>
                {ufs.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            )}
            <select value={filtro.dono} onChange={(e) => setFiltro({ ...filtro, dono: e.target.value })} style={input}>
              <option value="">Todos os responsáveis</option>
              {responsaveis.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
        </>
      )}

      {nova && (
        <div style={{ background: C.sf, border: `1px solid ${C.brd}`, borderRadius: 10, padding: 12, marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input placeholder="Nome da conta" value={nova.name} onChange={(e) => setNova({ ...nova, name: e.target.value })} style={{ ...input, flex: '1 1 180px' }} />
          <select value={nova.type} onChange={(e) => setNova({ ...nova, type: e.target.value })} style={input}>
            {TIPOS_CONTA.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input placeholder="Cultura" value={nova.culture} onChange={(e) => setNova({ ...nova, culture: e.target.value })} style={{ ...input, width: 100 }} />
          <input placeholder="Cidade" value={nova.city} onChange={(e) => setNova({ ...nova, city: e.target.value })} style={{ ...input, width: 120 }} />
          <input placeholder="UF" maxLength={2} value={nova.uf} onChange={(e) => setNova({ ...nova, uf: e.target.value.toUpperCase() })} style={{ ...input, width: 50 }} />
          <select value={nova.owner} onChange={(e) => setNova({ ...nova, owner: e.target.value })} style={input}>
            <option value="">Sem dono</option>
            {responsaveis.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <button onClick={criar} disabled={!nova.name.trim()} style={{ background: C.gold, color: C.bg, border: 'none', borderRadius: 8, padding: '7px 12px', fontFamily: font, fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: nova.name.trim() ? 1 : 0.5 }}>Cadastrar</button>
          <button onClick={() => setNova(null)} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 12, color: C.txM, cursor: 'pointer' }}>Cancelar</button>
        </div>
      )}

      {erro && <div style={{ fontFamily: font, fontSize: 12, color: C.cor, marginBottom: 10 }}>{erro}</div>}

      <div style={{ display: 'grid', gap: 8 }}>
        {filtradas.map((c) => <LinhaConta key={c.account_id} conta={c} responsaveis={responsaveis} isAdmin={isAdmin} onChanged={carregar} />)}
      </div>
      {total > 0 && filtradas.length === 0 && <div style={{ fontFamily: font, fontSize: 12, color: C.txM }}>Nenhuma conta com esses filtros.</div>}
    </div>
  );
}
