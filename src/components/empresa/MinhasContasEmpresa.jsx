import React, { useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';

// No Perfil, para quem está numa empresa: as contas da empresa sob a sua
// responsabilidade e os pedidos de atenção do gestor.

const font = "'DM Sans'";

export default function MinhasContasEmpresa() {
  const [contas, setContas] = useState(null);

  useEffect(() => {
    supabase.rpc('get_my_org_accounts').then(({ data, error }) => setContas(error ? [] : (data || [])));
  }, []);

  if (!contas || contas.length === 0) return null;
  const pedidos = contas.filter((c) => c.attention_note);
  const semContato = contas.filter((c) => !c.linked_contact_id);

  return (
    <div style={{ marginTop: 14, borderTop: `1px solid ${C.brd}`, paddingTop: 14 }}>
      <div style={{ fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 8 }}>
        Suas contas da empresa ({contas.length})
      </div>
      {pedidos.map((c) => (
        <div key={c.account_id} style={{ background: `${C.amb}12`, border: `1px solid ${C.amb}40`, borderRadius: 8, padding: '8px 10px', marginBottom: 6, fontFamily: font, fontSize: 12, color: C.txt, lineHeight: 1.5 }}>
          <strong>{c.attention_by_name || 'Seu gestor'}</strong> pediu atenção a <strong>{c.name}</strong>: {c.attention_note}
        </div>
      ))}
      {semContato.length > 0 && (
        <div style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.5, marginTop: 6 }}>
          {semContato.length === 1 ? 'Uma conta foi passada a você e ainda não está ligada a um contato' : `${semContato.length} contas foram passadas a você e ainda não estão ligadas a um contato`}: {semContato.map((c) => c.name).join(', ')}. Para ligar, abra o contato na sua rede e use "Marcar como conta da empresa".
        </div>
      )}
    </div>
  );
}
