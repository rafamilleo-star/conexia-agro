import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';

// Administração da equipe, só para o admin da empresa (aba Empresa).
// Mostra assentos e adesão, e deixa definir quem é gestor e a quem cada
// pessoa responde. Tudo passa por funções do servidor (get_org_members_admin,
// get_org_seats, org_set_member_role, org_set_reports_to, org_remove_member);
// o navegador não consegue mudar papel nem "responde a" direto na tabela.

const font = "'DM Sans'";
const ROLE_LABEL = { admin: 'Admin', gestor: 'Gestor', membro: 'Membro' };
const ERROS = {
  invalid_manager: 'Escolha um gestor ou admin desta empresa.',
  reports_cycle: 'Essa escolha formaria um ciclo: a pessoa escolhida já responde a quem está sendo alterado.',
  cannot_change_admin: 'O papel do admin só muda pelo suporte da CONÉXIA.',
};
const traduzErro = (e) => {
  const msg = e?.message || '';
  const chave = Object.keys(ERROS).find((k) => msg.includes(k));
  return chave ? ERROS[chave] : 'Não foi possível salvar. Tente de novo.';
};

const card = { background: C.card, border: `1px solid ${C.brd}`, borderRadius: 12, padding: 18, marginBottom: 20 };
const titulo = { fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 12 };
const select = { background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '6px 8px', fontFamily: font, fontSize: 12, color: C.txt };

function Numero({ label, value, sub, accent }) {
  return (
    <div style={{ flex: '1 1 130px', minWidth: 130 }}>
      <div style={{ fontFamily: font, fontSize: 10, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>{label}</div>
      <div style={{ fontFamily: font, fontSize: 22, fontWeight: 700, color: accent || C.txt, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontFamily: font, fontSize: 11, color: C.txM, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

export default function EmpresaEquipePanel({ organizationId, onChanged }) {
  const [membros, setMembros] = useState(null);
  const [assentos, setAssentos] = useState(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(null);
  const [confirmarSaida, setConfirmarSaida] = useState(null);

  const carregar = useCallback(async () => {
    if (!organizationId) return;
    const [m, s] = await Promise.all([
      supabase.rpc('get_org_members_admin', { p_organization_id: organizationId }),
      supabase.rpc('get_org_seats', { p_organization_id: organizationId }),
    ]);
    if (m.error) { setErro('Não foi possível carregar a equipe.'); return; }
    setMembros(m.data || []);
    if (!s.error) setAssentos(Array.isArray(s.data) ? s.data[0] : s.data);
  }, [organizationId]);

  useEffect(() => { carregar(); }, [carregar]);

  const executar = async (id, fn, args) => {
    setOcupado(id);
    setErro('');
    try {
      const { error } = await supabase.rpc(fn, args);
      if (error) { setErro(traduzErro(error)); return; }
      await carregar();
      onChanged?.();
    } finally {
      setOcupado(null);
      setConfirmarSaida(null);
    }
  };

  if (!membros) {
    return erro ? <div style={{ ...card, fontFamily: font, fontSize: 13, color: C.txM }}>{erro}</div> : null;
  }

  const gestores = membros.filter((m) => m.org_role === 'admin' || m.org_role === 'gestor');

  return (
    <div style={card}>
      <div style={titulo}>Equipe e papéis</div>

      {assentos && (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
          <Numero label="Na empresa" value={assentos.accepted_count} sub="aceitaram o aviso" />
          <Numero label="Convites pendentes" value={assentos.pending_count} sub="ainda não responderam" accent={assentos.pending_count > 0 ? C.amb : undefined} />
          <Numero label="Assentos contratados" value={assentos.seats_contracted} sub={assentos.members_pro ? `${assentos.org_pro_count} com o PRO da empresa` : 'PRO da empresa desligado'} />
          <Numero label="Saídas (30 dias)" value={assentos.exits_30d} />
        </div>
      )}

      <div style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.55, marginBottom: 14 }}>
        O gestor vê na aba Empresa só quem responde a ele, direta ou indiretamente, e só depois que a pessoa aceita o aviso atualizado, que cita o gestor. O admin continua vendo a empresa toda.
      </div>

      {erro && <div style={{ fontFamily: font, fontSize: 12, color: C.cor, marginBottom: 10 }}>{erro}</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {membros.map((m) => {
          const ehAdmin = m.org_role === 'admin';
          const opcoesGestor = gestores.filter((g) => g.member_id !== m.member_id);
          return (
            <div key={m.member_id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px', background: C.sf, border: `1px solid ${C.brd}`, borderRadius: 10 }}>
              <div style={{ flex: '1 1 140px', minWidth: 120 }}>
                <div style={{ fontFamily: font, fontSize: 13, fontWeight: 700, color: C.txt }}>{m.first_name || '—'}</div>
                <div style={{ fontFamily: font, fontSize: 11, color: C.txL }}>
                  {ROLE_LABEL[m.org_role] || m.org_role}
                  {m.has_org_pro ? ' · PRO da empresa' : ''}
                  {!ehAdmin && m.consent_version < 4 ? ' · aviso antigo: o gestor ainda não vê' : ''}
                </div>
              </div>
              {ehAdmin ? (
                <div style={{ fontFamily: font, fontSize: 11, color: C.txL }}>Vê a empresa toda</div>
              ) : (
                <>
                  <label style={{ fontFamily: font, fontSize: 11, color: C.txM, display: 'flex', alignItems: 'center', gap: 6 }}>
                    Papel
                    <select
                      value={m.org_role}
                      disabled={ocupado === m.member_id}
                      onChange={(e) => executar(m.member_id, 'org_set_member_role', { p_member_id: m.member_id, p_role: e.target.value })}
                      style={select}
                    >
                      <option value="membro">Membro</option>
                      <option value="gestor">Gestor</option>
                    </select>
                  </label>
                  <label style={{ fontFamily: font, fontSize: 11, color: C.txM, display: 'flex', alignItems: 'center', gap: 6 }}>
                    Responde a
                    <select
                      value={m.reports_to || ''}
                      disabled={ocupado === m.member_id}
                      onChange={(e) => executar(m.member_id, 'org_set_reports_to', { p_member_id: m.member_id, p_manager_id: e.target.value || null })}
                      style={select}
                    >
                      <option value="">Ninguém</option>
                      {opcoesGestor.map((g) => (
                        <option key={g.member_id} value={g.member_id}>{g.first_name || '—'} ({ROLE_LABEL[g.org_role]})</option>
                      ))}
                    </select>
                  </label>
                  {confirmarSaida === m.member_id ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontFamily: font, fontSize: 11, color: C.txM }}>Tirar da empresa?</span>
                      <button onClick={() => executar(m.member_id, 'org_remove_member', { p_member_id: m.member_id })} disabled={ocupado === m.member_id} style={{ background: C.corD, border: 'none', borderRadius: 6, padding: '5px 10px', fontFamily: font, fontSize: 11, fontWeight: 600, color: C.cor, cursor: 'pointer' }}>Tirar</button>
                      <button onClick={() => setConfirmarSaida(null)} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 11, color: C.txM, cursor: 'pointer' }}>Cancelar</button>
                    </span>
                  ) : (
                    <button onClick={() => setConfirmarSaida(m.member_id)} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 11, color: C.txL, cursor: 'pointer' }}>Tirar da empresa</button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ fontFamily: font, fontSize: 11, color: C.txL, marginTop: 10, lineHeight: 1.5 }}>
        Quem sai da empresa leva a própria rede, as notas e o histórico, e segue usando o app como pessoa física. Perde só o PRO que vinha da empresa.
      </div>
    </div>
  );
}
