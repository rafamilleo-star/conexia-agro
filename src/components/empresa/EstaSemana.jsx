import React, { useMemo } from 'react';
import { C } from '../../utils/theme';
import { janelaDaConta } from '../../../shared/janelaCompra.js';
import { passoVencido } from './CarteiraEmpresa';

// "Esta semana", no topo da aba Empresa: o que o gestor perde se não agir
// agora. Três números que ele já entende (cobertura da carteira, contas
// esfriando, ritmo) e quatro listas curtas: contas paradas na janela de
// compra, próximos passos vencidos, pedidos de atenção e quem ficou sem
// registro. Tudo vem da carteira da empresa e da atividade somada; nada da
// rede pessoal.

const font = "'DM Sans'";
const card = { background: C.card, border: `1px solid ${C.brd}`, borderRadius: 12, padding: 18, marginBottom: 20 };
const titulo = { fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 10 };
const MAX = 5;

const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : null);
const fDia = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '');

function Numero({ label, value, sub, accent }) {
  return (
    <div style={{ flex: '1 1 150px', minWidth: 150 }}>
      <div style={{ fontFamily: font, fontSize: 10, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>{label}</div>
      <div style={{ fontFamily: font, fontSize: 26, fontWeight: 700, color: accent || C.txt, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontFamily: font, fontSize: 11, color: C.txM, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

function Lista({ rotulo, itens, vazio }) {
  return (
    <div style={{ flex: '1 1 260px', minWidth: 240 }}>
      <div style={{ fontFamily: font, fontSize: 12, fontWeight: 700, color: C.txt, marginBottom: 6 }}>{rotulo}</div>
      {itens.length === 0 ? (
        <div style={{ fontFamily: font, fontSize: 12, color: C.txL }}>{vazio}</div>
      ) : (
        <div style={{ display: 'grid', gap: 4 }}>
          {itens.slice(0, MAX).map((t, i) => (
            <div key={i} style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.5 }}>{t}</div>
          ))}
          {itens.length > MAX && <div style={{ fontFamily: font, fontSize: 11, color: C.txL }}>e mais {itens.length - MAX} na carteira abaixo</div>}
        </div>
      )}
    </div>
  );
}

export default function EstaSemana({ contas, members, activity, onOpenPerson }) {
  const dados = useMemo(() => {
    const lista = contas || [];
    const total = lista.length;
    const emDia = lista.filter((c) => c.status === 'em_dia').length;
    const esfriando = lista.filter((c) => c.status === 'esfriando').length;

    const naJanela = lista
      .filter((c) => c.status !== 'em_dia')
      .map((c) => ({ c, j: janelaDaConta(c.main_culture) }))
      .filter((x) => x.j)
      .sort((a, b) => Number(b.j.agora) - Number(a.j.agora) || (diasDesde(b.c.last_interaction_at) ?? 9999) - (diasDesde(a.c.last_interaction_at) ?? 9999));

    const vencidos = lista.filter(passoVencido).sort((a, b) => String(a.next_action_date).localeCompare(String(b.next_action_date)));
    const pedidos = lista.filter((c) => c.attention_note);

    const ativ = {};
    (activity || []).forEach((a) => { ativ[a.member_id] = a; });
    const pessoas = members || [];
    const semRegistro = activity ? pessoas.filter((m) => (ativ[m.member_id]?.interactions_7d ?? 0) === 0) : [];

    return { total, emDia, esfriando, naJanela, vencidos, pedidos, pessoas, semRegistro };
  }, [contas, members, activity]);

  if (!contas) return null;

  const { total, emDia, esfriando, naJanela, vencidos, pedidos, pessoas, semRegistro } = dados;
  const dono = (c) => (c.owner_name ? c.owner_name : 'sem dono');
  const ultimo = (c) => {
    const d = diasDesde(c.last_interaction_at);
    return d === null ? 'sem interação registrada' : `último contato há ${d} dias`;
  };

  return (
    <div style={card}>
      <div style={titulo}>Esta semana</div>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
        <Numero
          label="Cobertura da carteira"
          value={total ? `${Math.round((100 * emDia) / total)}%` : '—'}
          sub={total ? `${emDia} de ${total} contas com contato em 30 dias` : 'nenhuma conta na carteira ainda'}
          accent={C.grn}
        />
        <Numero label="Contas esfriando" value={esfriando} sub="60 dias ou mais sem contato" accent={esfriando ? C.cor : undefined} />
        {activity && (
          <Numero
            label="Ritmo da semana"
            value={`${pessoas.length - semRegistro.length} de ${pessoas.length}`}
            sub="pessoas com registro nos últimos 7 dias"
            accent={semRegistro.length ? C.amb : undefined}
          />
        )}
      </div>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        <Lista
          rotulo="Paradas na janela de compra"
          vazio="Nenhuma conta parada na janela de compra deste mês ou do próximo."
          itens={naJanela.map(({ c, j }) => (
            <span><strong style={{ color: C.cor }}>{c.name}</strong> · {dono(c)} · {ultimo(c)} · {j.agora ? 'janela aberta' : 'janela abre no próximo mês'}: {j.rotulo}</span>
          ))}
        />
        <Lista
          rotulo="Próximos passos vencidos"
          vazio="Nenhum próximo passo vencido."
          itens={vencidos.map((c) => (
            <span><strong style={{ color: C.txt }}>{c.name}</strong> · {dono(c)} · {c.next_action} (era para {fDia(c.next_action_date)})</span>
          ))}
        />
        <Lista
          rotulo="Pedidos de atenção"
          vazio="Nenhum pedido de atenção aberto."
          itens={pedidos.map((c) => (
            <span><strong style={{ color: C.txt }}>{c.name}</strong> · {dono(c)} · {c.attention_note}</span>
          ))}
        />
        {activity && (
          <Lista
            rotulo="Sem registro em 7 dias"
            vazio="Todo mundo registrou algo nos últimos 7 dias."
            itens={semRegistro.map((m) => (
              <button onClick={() => onOpenPerson?.(m)} style={{ background: 'none', border: 'none', padding: 0, fontFamily: font, fontSize: 12, color: C.gold, cursor: 'pointer', textAlign: 'left' }}>
                {m.first_name || '—'}
              </button>
            ))}
          />
        )}
      </div>
      <div style={{ fontFamily: font, fontSize: 11, color: C.txL, marginTop: 14, lineHeight: 1.5 }}>
        Janela de compra: calendário padrão do Centro-Sul, pela cultura principal de cada conta (soja jun–set, milho safrinha nov–jan, milho verão jun–set, algodão set–dez, trigo mar–mai, feijão jul–ago e nov–dez).
      </div>
    </div>
  );
}
