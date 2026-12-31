import React, { useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';

// No detalhe de um contato, para quem está numa empresa: marcar (ou
// desmarcar) o contato como conta da empresa. A marca é explícita, contato
// por contato, com o aviso de que a conta fica com a empresa se a pessoa
// sair. Sem empresa, este cartão não aparece.

const font = "'DM Sans'";
export const TIPOS_CONTA = [
  ['produtor', 'Produtor'],
  ['fazenda', 'Fazenda'],
  ['revenda', 'Revenda'],
  ['cooperativa', 'Cooperativa'],
  ['industria', 'Indústria'],
  ['outro', 'Outro'],
];
const ERROS = {
  org_consent_required: 'Aceite antes o aviso atualizado da sua organização.',
  account_not_found: 'Essa conta não está mais com você.',
};

export default function ContaEmpresaContato({ contact, organizationName, onChanged }) {
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState('produtor');
  const [contaExistente, setContaExistente] = useState('');
  const [minhas, setMinhas] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const vinculado = Boolean(contact?.org_account_id);

  useEffect(() => {
    if (!aberto) return;
    supabase.rpc('get_my_org_accounts').then(({ data }) => {
      setMinhas((data || []).filter((a) => !a.linked_contact_id));
    });
  }, [aberto]);

  const marcar = async () => {
    setOcupado(true);
    setErro('');
    const { error } = await supabase.rpc('mark_contact_as_org_account', {
      p_contact_id: contact.id,
      p_account_type: tipo,
      p_account_id: contaExistente || null,
    });
    setOcupado(false);
    if (error) {
      const chave = Object.keys(ERROS).find((k) => error.message?.includes(k));
      setErro(chave ? ERROS[chave] : 'Não foi possível marcar. Tente de novo.');
      return;
    }
    setAberto(false);
    onChanged?.();
  };

  const desmarcar = async () => {
    setOcupado(true);
    setErro('');
    const { error } = await supabase.rpc('unmark_contact_org_account', { p_contact_id: contact.id });
    setOcupado(false);
    if (error) { setErro('Não foi possível desmarcar. Tente de novo.'); return; }
    onChanged?.();
  };

  const empresa = organizationName || 'sua empresa';

  return (
    <div style={{ background: C.sf, border: `1px solid ${vinculado ? C.gL : C.brd}`, borderRadius: 10, padding: '12px 14px', marginBottom: 14 }}>
      {vinculado ? (
        <>
          <div style={{ fontFamily: font, fontSize: 12, fontWeight: 700, color: C.gold, marginBottom: 4 }}>🏢 Conta da empresa</div>
          <div style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.5, marginBottom: 8 }}>
            {empresa} vê este contato na carteira, com a data e o tipo de cada interação. O texto de uma interação só aparece se você marcar "compartilhar com a equipe" ao registrá-la. Se você sair da empresa, esta conta fica com ela, e o contato continua na sua rede.
          </div>
          <button onClick={desmarcar} disabled={ocupado} style={{ background: 'none', border: 'none', padding: 0, fontFamily: font, fontSize: 11, color: C.txL, cursor: 'pointer' }}>Não é conta da empresa</button>
        </>
      ) : !aberto ? (
        <button onClick={() => setAberto(true)} style={{ background: 'none', border: 'none', padding: 0, fontFamily: font, fontSize: 12, color: C.gold, cursor: 'pointer' }}>🏢 Marcar como conta da empresa</button>
      ) : (
        <>
          <div style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.5, marginBottom: 10 }}>
            Ao marcar, {empresa} passa a ver este contato na carteira, com a data e o tipo das interações. As notas pessoais dele continuam só suas. Se você sair da empresa, a conta fica com ela.
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
            {minhas.length > 0 && (
              <select value={contaExistente} onChange={(e) => setContaExistente(e.target.value)} style={{ background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '6px 8px', fontFamily: font, fontSize: 12, color: C.txt }}>
                <option value="">Criar uma conta nova</option>
                {minhas.map((a) => <option key={a.account_id} value={a.account_id}>Ligar a: {a.name}</option>)}
              </select>
            )}
            {!contaExistente && (
              <select value={tipo} onChange={(e) => setTipo(e.target.value)} style={{ background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '6px 8px', fontFamily: font, fontSize: 12, color: C.txt }}>
                {TIPOS_CONTA.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            )}
            <button onClick={marcar} disabled={ocupado} style={{ background: C.gold, color: C.bg, border: 'none', borderRadius: 8, padding: '7px 12px', fontFamily: font, fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: ocupado ? 0.5 : 1 }}>Marcar</button>
            <button onClick={() => setAberto(false)} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 12, color: C.txM, cursor: 'pointer' }}>Cancelar</button>
          </div>
        </>
      )}
      {erro && <div style={{ fontFamily: font, fontSize: 12, color: C.cor, marginTop: 6 }}>{erro}</div>}
    </div>
  );
}
