import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';

// Empresas da plataforma, só para o admin da CONÉXIA (tela Métricas).
// Criar empresa e ligar o PRO dos membros só acontece aqui: as funções
// platform_* recusam qualquer outra pessoa no banco.

const font = "'DM Sans'";
const PLANOS = [['', 'Sem plano'], ['piloto', 'Piloto'], ['equipe', 'Equipe'], ['cooperativa', 'Cooperativa']];
const ERROS = {
  admin_not_found: 'Não há conta com esse e-mail. A pessoa precisa se cadastrar antes.',
  admin_already_in_organization: 'Essa pessoa já está em outra empresa.',
  invalid_cnpj: 'O CNPJ precisa ter 14 números.',
  cnpj_already_registered: 'Já existe uma empresa com esse CNPJ.',
  invalid_name: 'Informe o nome da empresa.',
  invalid_seats: 'O número de assentos não pode ser negativo.',
  forbidden: 'Só o admin da CONÉXIA pode fazer isso.',
};
const traduzErro = (e) => {
  const msg = e?.message || '';
  const chave = Object.keys(ERROS).find((k) => msg.includes(k));
  return chave ? ERROS[chave] : 'Não foi possível salvar. Tente de novo.';
};

const box = { background: '#17171B', border: '1px solid rgba(201,168,76,.24)', borderRadius: 14, padding: 20, marginTop: 24 };
const input = { background: C.sf, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '8px 10px', fontFamily: font, fontSize: 13, color: C.txt, minWidth: 0 };
const botao = (primario) => ({ background: primario ? C.gold : C.w06, color: primario ? C.bg : C.txt, border: 'none', borderRadius: 8, padding: '8px 14px', fontFamily: font, fontSize: 12, fontWeight: 600, cursor: 'pointer' });

const VAZIO = { name: '', admin_email: '', cnpj: '', seats: '0', members_pro: false, plan_label: 'piloto' };

function LinhaEmpresa({ org, onSalvo }) {
  const [assentos, setAssentos] = useState(String(org.seats_contracted ?? 0));
  const [pro, setPro] = useState(Boolean(org.members_pro));
  const [plano, setPlano] = useState(org.plan_label || '');
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState('');
  const mudou = Number(assentos) !== org.seats_contracted || pro !== Boolean(org.members_pro) || (plano || null) !== (org.plan_label || null);

  const salvar = async () => {
    setOcupado(true);
    setMsg('');
    const { error } = await supabase.rpc('platform_update_organization', {
      p_organization_id: org.organization_id,
      p_seats: Math.max(0, parseInt(assentos, 10) || 0),
      p_members_pro: pro,
      p_plan_label: plano || null,
    });
    setOcupado(false);
    if (error) { setMsg(traduzErro(error)); return; }
    onSalvo();
  };

  return (
    <div style={{ background: C.sf, border: `1px solid ${C.brd}`, borderRadius: 10, padding: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
        <div>
          <div style={{ fontFamily: font, fontSize: 14, fontWeight: 700, color: C.txt }}>{org.name}</div>
          <div style={{ fontFamily: font, fontSize: 11, color: C.txL }}>
            Admin: {org.admin_email || '—'} · Código {org.invite_code}{org.cnpj ? ` · CNPJ ${org.cnpj}` : ''}
          </div>
        </div>
        <div style={{ fontFamily: font, fontSize: 12, color: C.txM }}>
          {org.accepted_count} na empresa · {org.pending_count} pendentes · {org.org_pro_count} com PRO da empresa
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', alignItems: 'center', gap: 6 }}>
          Assentos
          <input type="number" min="0" value={assentos} onChange={(e) => setAssentos(e.target.value)} style={{ ...input, width: 70 }} />
        </label>
        <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', alignItems: 'center', gap: 6 }}>
          Plano
          <select value={plano} onChange={(e) => setPlano(e.target.value)} style={input}>
            {PLANOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={pro} onChange={(e) => setPro(e.target.checked)} />
          PRO para os membros
        </label>
        <button onClick={salvar} disabled={!mudou || ocupado} style={{ ...botao(true), opacity: !mudou || ocupado ? 0.5 : 1 }}>{ocupado ? 'Salvando…' : 'Salvar'}</button>
        {msg && <span style={{ fontFamily: font, fontSize: 12, color: C.cor }}>{msg}</span>}
      </div>
    </div>
  );
}

export default function PlataformaEmpresasPanel() {
  const [empresas, setEmpresas] = useState(null);
  const [erro, setErro] = useState('');
  const [nova, setNova] = useState(VAZIO);
  const [abrirNova, setAbrirNova] = useState(false);
  const [criando, setCriando] = useState(false);
  const [criada, setCriada] = useState(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('platform_list_organizations');
    if (error) { setErro('Não foi possível carregar as empresas.'); return; }
    setErro('');
    setEmpresas(data || []);
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const criar = async () => {
    setCriando(true);
    setErro('');
    const { data, error } = await supabase.rpc('platform_create_organization', {
      p_name: nova.name,
      p_admin_email: nova.admin_email,
      p_cnpj: nova.cnpj || null,
      p_razao_social: null,
      p_seats: Math.max(0, parseInt(nova.seats, 10) || 0),
      p_members_pro: nova.members_pro,
      p_plan_label: nova.plan_label || null,
    });
    setCriando(false);
    if (error) { setErro(traduzErro(error)); return; }
    const row = Array.isArray(data) ? data[0] : data;
    setCriada({ name: nova.name.trim(), code: row?.invite_code });
    setNova(VAZIO);
    setAbrirNova(false);
    carregar();
  };

  return (
    <div style={box}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <h3 style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 20, fontWeight: 700, color: C.txt, margin: 0 }}>Empresas</h3>
        {!abrirNova && <button onClick={() => { setAbrirNova(true); setCriada(null); }} style={botao(true)}>Nova empresa</button>}
      </div>
      <p style={{ fontFamily: font, fontSize: 12, color: C.txM, margin: '0 0 14px', lineHeight: 1.55 }}>
        Só o senhor cria empresas e liga o PRO dos membros. Com o PRO ligado, quem aceita o aviso recebe o PRO até o número de assentos; quem já paga o PRO por conta própria não é alterado.
      </p>

      {criada && (
        <div style={{ background: C.gD, border: `1px solid ${C.gL}`, borderRadius: 10, padding: 12, marginBottom: 12, fontFamily: font, fontSize: 13, color: C.txt }}>
          {criada.name} foi criada. Código de convite para a equipe: <strong style={{ fontFamily: "'JetBrains Mono'", letterSpacing: '.06em' }}>{criada.code}</strong>
        </div>
      )}

      {abrirNova && (
        <div style={{ background: C.sf, border: `1px solid ${C.brd}`, borderRadius: 10, padding: 14, marginBottom: 14, display: 'grid', gap: 10 }}>
          <input placeholder="Nome da empresa" value={nova.name} onChange={(e) => setNova({ ...nova, name: e.target.value })} style={input} />
          <input placeholder="E-mail do admin (já cadastrado no app)" value={nova.admin_email} onChange={(e) => setNova({ ...nova, admin_email: e.target.value })} style={input} />
          <input placeholder="CNPJ (opcional)" value={nova.cnpj} onChange={(e) => setNova({ ...nova, cnpj: e.target.value })} style={input} />
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', alignItems: 'center', gap: 6 }}>
              Assentos
              <input type="number" min="0" value={nova.seats} onChange={(e) => setNova({ ...nova, seats: e.target.value })} style={{ ...input, width: 70 }} />
            </label>
            <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', alignItems: 'center', gap: 6 }}>
              Plano
              <select value={nova.plan_label} onChange={(e) => setNova({ ...nova, plan_label: e.target.value })} style={input}>
                {PLANOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={nova.members_pro} onChange={(e) => setNova({ ...nova, members_pro: e.target.checked })} />
              PRO para os membros
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={criar} disabled={criando || !nova.name.trim() || !nova.admin_email.trim()} style={{ ...botao(true), opacity: criando || !nova.name.trim() || !nova.admin_email.trim() ? 0.5 : 1 }}>{criando ? 'Criando…' : 'Criar empresa'}</button>
            <button onClick={() => { setAbrirNova(false); setNova(VAZIO); }} style={botao(false)}>Cancelar</button>
          </div>
        </div>
      )}

      {erro && <div style={{ fontFamily: font, fontSize: 12, color: C.cor, marginBottom: 10 }}>{erro}</div>}

      {empresas && empresas.length === 0 && <div style={{ fontFamily: font, fontSize: 13, color: C.txM }}>Nenhuma empresa ainda.</div>}
      <div style={{ display: 'grid', gap: 10 }}>
        {(empresas || []).map((org) => <LinhaEmpresa key={org.organization_id} org={org} onSalvo={carregar} />)}
      </div>
    </div>
  );
}
