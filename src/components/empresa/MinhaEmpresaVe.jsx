import React, { useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';

// "O que minha empresa vê", para quem está numa empresa: quem pode ver os
// dados, a lista exata do que cada um vê e o histórico de aberturas da
// página da pessoa. Vem de get_my_org_visibility().

const font = "'DM Sans'";
const ROLE = { admin: 'admin', gestor: 'gestor' };

export const ITENS_VISIVEIS = [
  'Seu primeiro nome. O seu perfil relacional só aparece para quem vê os seus dados se você escolher compartilhar.',
  'O estado de cada dimensão por semana, nas últimas 8 semanas (por exemplo, "Presença: Evoluindo"), e há quantas semanas há leitura.',
  'Se você concluiu o cadastro.',
  'Em que semana do plano de 4 semanas você está e quantos passos concluiu.',
  'Quantos contatos e interações você registra, por semana, e quantos contatos estão há 60 dias ou mais sem interação.',
  'As contas que você marcar como da empresa, com a data e o tipo das interações com elas. O texto de uma interação só aparece se você escolher compartilhar.',
];

export const ITENS_PRIVADOS = [
  'Quem são os seus contatos pessoais, as notas, aniversários e hobbies deles.',
  'O que foi dito em qualquer conversa, inclusive com a Danna e nos ensaios.',
  'A parte das suas interações que gerou valor: ela aparece só somada para a equipe toda.',
];

const quando = (iso) => {
  try {
    return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  } catch { return ''; }
};

// A pessoa decide se o gestor e o admin veem o perfil relacional dela.
// Começa desligado; set_my_org_profile_share grava a escolha.
function CompartilharPerfil() {
  const [ligado, setLigado] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    let vivo = true;
    supabase.auth.getUser().then(({ data }) => {
      const id = data?.user?.id;
      if (!id) return;
      supabase.from('profiles').select('org_share_profile').eq('id', id).maybeSingle().then(({ data: p, error }) => {
        if (!vivo) return;
        if (error) { setErro('Não foi possível carregar a sua escolha agora.'); return; }
        setLigado(Boolean(p?.org_share_profile));
      });
    });
    return () => { vivo = false; };
  }, []);

  const trocar = async () => {
    const novo = !ligado;
    setSalvando(true);
    setErro('');
    const { error } = await supabase.rpc('set_my_org_profile_share', { p_share: novo });
    setSalvando(false);
    if (error) { setErro('Não foi possível salvar. Tente de novo.'); return; }
    setLigado(novo);
  };

  if (ligado === null) return erro ? <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginTop: 8 }}>{erro}</div> : null;

  return (
    <div style={{ background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 10, padding: '10px 12px', margin: '12px 0' }}>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontFamily: font, fontSize: 12, color: C.txt, lineHeight: 1.5, cursor: 'pointer' }}>
        <input type="checkbox" checked={ligado} disabled={salvando} onChange={trocar} style={{ marginTop: 2 }} />
        <span>
          Compartilhar o meu perfil relacional com quem vê os meus dados na empresa.
          <span style={{ display: 'block', color: C.txM }}>Ajuda o gestor a preparar a conversa de 1:1 com você. Você pode desligar quando quiser.</span>
        </span>
      </label>
      {erro && <div style={{ fontFamily: font, fontSize: 12, color: C.cor, marginTop: 6 }}>{erro}</div>}
    </div>
  );
}

export default function MinhaEmpresaVe() {
  const [dado, setDado] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    supabase.rpc('get_my_org_visibility').then(({ data, error }) => {
      if (error) { setErro('Não foi possível carregar agora.'); return; }
      setDado(data);
    });
  }, []);

  if (erro) return <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginTop: 12 }}>{erro}</div>;
  if (!dado) return <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginTop: 12 }}>Carregando…</div>;

  const quem = (dado.viewers || []).map((v) => `${v.first_name || '—'} (${ROLE[v.org_role] || v.org_role})`);
  const log = dado.access_log || [];

  return (
    <div style={{ marginTop: 14, borderTop: `1px solid ${C.brd}`, paddingTop: 14 }}>
      <div style={{ fontFamily: font, fontSize: 13, color: C.txt, marginBottom: 10, lineHeight: 1.55 }}>
        {quem.length > 0 ? `Hoje podem ver os seus dados na ${dado.organization_name || 'empresa'}: ${quem.join(', ')}.` : `Hoje ninguém na ${dado.organization_name || 'empresa'} vê os seus dados.`}
      </div>
      <div style={{ fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', margin: '12px 0 6px' }}>O que eles veem</div>
      <ul style={{ margin: 0, paddingLeft: 18, fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.6 }}>
        {ITENS_VISIVEIS.map((t) => <li key={t}>{t}</li>)}
      </ul>
      <CompartilharPerfil />
      <div style={{ fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', margin: '12px 0 6px' }}>O que nunca veem</div>
      <ul style={{ margin: 0, paddingLeft: 18, fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.6 }}>
        {ITENS_PRIVADOS.map((t) => <li key={t}>{t}</li>)}
      </ul>
      <div style={{ fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', margin: '12px 0 6px' }}>Quem abriu a sua página</div>
      {log.length === 0 ? (
        <div style={{ fontFamily: font, fontSize: 12, color: C.txM }}>Ninguém abriu a sua página até agora.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {log.map((l, i) => (
            <div key={i} style={{ fontFamily: font, fontSize: 12, color: C.txM }}>
              <strong style={{ color: C.txt }}>{l.viewer}</strong> · {quando(l.at)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
