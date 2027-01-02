import React, { useMemo, useState } from 'react';
import { C } from '../../utils/theme';
import { JANELAS_COMPRA, janelaDaConta, mesSaoPaulo } from '../../../shared/janelaCompra.js';
import { passoVencido } from './prazos';
import {
  font, cartao, TituloSecao, Avatar, Sparkline, Anel, Variacao, BarraStatus, Legenda,
  EvolucaoCarteira, CalendarioJanelas, MapaCalor, COR_STATUS,
} from './graficos';

// Painel do gestor, no topo da aba Empresa. Substitui o antigo "Esta semana"
// em texto por um painel visual, na ordem das decisões:
//   1. três números grandes com tendência (cobertura contra a meta, contas
//      esfriando, ritmo da equipe);
//   2. "Agir agora": a fila do que perde dinheiro se esperar;
//   3. evolução da carteira em 12 semanas;
//   4. cobertura por pessoa;
//   5. janela de compra por cultura;
//   6. ritmo da equipe: cada pessoa por semana (8 semanas) e a equipe somada
//      por dia, como o aviso que cada pessoa aceitou promete.
// Tudo vem da carteira da empresa (get_org_accounts), da atividade somada
// (get_org_team_activity) e das séries do painel (get_org_panel_series):
// só contagens e datas, nada da rede pessoal de ninguém. Se as séries ainda
// não existirem no banco, os gráficos de tendência somem e o resto fica.

export const META_COBERTURA = 0.85;

const diasDesde = (iso, agora) => (iso ? Math.floor((agora.getTime() - new Date(iso).getTime()) / 86400000) : null);
const fDia = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '');
const isoSP = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);

const TAGS = {
  janela: { cor: C.cor, texto: 'Janela aberta' },
  janela_breve: { cor: C.amb, texto: 'Janela no próximo mês' },
  pedido: { cor: C.vio, texto: 'Pedido de atenção' },
  vencido: { cor: C.amb, texto: 'Passo vencido' },
  sem_registro: { cor: C.blu, texto: 'Sem registro em 7 dias' },
  sem_dono: { cor: C.txM, texto: 'Sem dono' },
};

function Kpi({ rotulo, children, rodape, grafico }) {
  return (
    <div style={{
      flex: '1 1 160px', minWidth: 0, background: C.bg, border: `1px solid ${C.brd}`, borderRadius: 14,
      padding: 14, display: 'flex', flexDirection: 'column', gap: 8,
    }}>
      <div style={{ fontFamily: font, fontSize: 10.5, fontWeight: 700, color: C.txL, textTransform: 'uppercase', letterSpacing: '.07em' }}>{rotulo}</div>
      {children}
      {grafico && <div style={{ marginTop: 'auto' }}>{grafico}</div>}
      {rodape && <div style={{ fontFamily: font, fontSize: 11, color: C.txM, lineHeight: 1.4 }}>{rodape}</div>}
    </div>
  );
}

function ItemAcao({ tags, titulo, dono, detalhe, onClick }) {
  const t = TAGS[tags[0]];
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', gap: 10, alignItems: 'flex-start', width: '100%', textAlign: 'left',
        background: C.bg, border: `1px solid ${C.brd}`, borderLeft: `3px solid ${t.cor}`, borderRadius: 10,
        padding: '10px 12px', cursor: onClick ? 'pointer' : 'default',
      }}
    >
      <Avatar nome={dono || null} tamanho={26} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 3 }}>
          {tags.map((k) => (
            <span key={k} style={{ fontFamily: font, fontSize: 10, fontWeight: 700, color: TAGS[k].cor, background: `${TAGS[k].cor}1f`, borderRadius: 20, padding: '2px 8px', textTransform: 'uppercase', letterSpacing: '.04em' }}>{TAGS[k].texto}</span>
          ))}
          {dono && <span style={{ fontFamily: font, fontSize: 11, color: C.txL }}>{dono}</span>}
        </div>
        <div style={{ fontFamily: font, fontSize: 13.5, fontWeight: 700, color: C.txt, lineHeight: 1.3 }}>{titulo}</div>
        {detalhe && <div style={{ fontFamily: font, fontSize: 12, color: C.txM, lineHeight: 1.45, marginTop: 2 }}>{detalhe}</div>}
      </div>
    </button>
  );
}

export default function PainelGestor({ contas, members, activity, series, onOpenPerson, agora: agoraProp, meta = META_COBERTURA }) {
  const [todas, setTodas] = useState(false);
  const agora = agoraProp || new Date();

  const d = useMemo(() => {
    const lista = contas || [];
    const total = lista.length;
    const porStatus = { em_dia: 0, atencao: 0, esfriando: 0 };
    lista.forEach((c) => { porStatus[c.status] = (porStatus[c.status] || 0) + 1; });

    const pessoas = members || [];
    const ativ = {};
    (activity || []).forEach((a) => { ativ[a.member_id] = a; });
    const semRegistro = activity ? pessoas.filter((m) => (ativ[m.member_id]?.interactions_7d ?? 0) === 0) : [];
    const porId = {};
    pessoas.forEach((m) => { porId[m.member_id] = m; });

    // Fila "Agir agora", da perda mais próxima para a mais distante.
    const fila = [];
    lista.forEach((c) => {
      const j = c.status !== 'em_dia' ? janelaDaConta(c.main_culture, agora) : null;
      const dias = diasDesde(c.last_interaction_at, agora);
      const ultimo = dias === null ? 'sem contato registrado' : `último contato há ${dias} dias`;
      // Uma linha por conta: as etiquetas se somam e o peso é o do motivo
      // mais urgente.
      const tags = [];
      const linhas = [];
      let peso = 0;
      if (j) { tags.push(j.agora ? 'janela' : 'janela_breve'); peso = Math.max(peso, (j.agora ? 100 : 60) + (dias ?? 999) / 10); linhas.push(`${j.rotulo} · ${ultimo}`); }
      if (c.attention_note) { tags.push('pedido'); peso = Math.max(peso, 90); linhas.push(c.attention_note); }
      if (passoVencido(c)) { tags.push('vencido'); peso = Math.max(peso, 70); linhas.push(`${c.next_action} (era para ${fDia(c.next_action_date)})`); }
      if (!c.owner_id) { tags.push('sem_dono'); peso = Math.max(peso, 40); if (!j) linhas.push(`${c.main_culture || 'cultura não informada'} · ${ultimo}`); }
      if (tags.length) fila.push({ peso, tags, c, detalhe: linhas.join(' · ') });
    });
    semRegistro.forEach((m) => {
      const a = ativ[m.member_id];
      fila.push({ peso: 50, tags: ['sem_registro'], m, detalhe: a?.last_activity_on ? `último registro em ${fDia(a.last_activity_on)}` : 'nenhum registro ainda' });
    });
    fila.sort((a, b) => b.peso - a.peso);

    // Cobertura por pessoa (dona da conta), quem precisa de ajuda primeiro.
    const grupos = {};
    lista.forEach((c) => {
      const k = c.owner_id || 'sem_dono';
      if (!grupos[k]) grupos[k] = { id: k, nome: c.owner_id ? (c.owner_name || porId[c.owner_id]?.first_name || '—') : 'Sem dono', em_dia: 0, atencao: 0, esfriando: 0, total: 0 };
      grupos[k][c.status] += 1;
      grupos[k].total += 1;
    });
    pessoas.forEach((m) => {
      if (!grupos[m.member_id]) grupos[m.member_id] = { id: m.member_id, nome: m.first_name || '—', em_dia: 0, atencao: 0, esfriando: 0, total: 0 };
    });
    const cobertura = Object.values(grupos)
      .map((g) => ({ ...g, pct: g.total ? g.em_dia / g.total : null }))
      .sort((a, b) => (a.id === 'sem_dono') - (b.id === 'sem_dono') || (a.pct ?? 2) - (b.pct ?? 2) || b.total - a.total);

    // Janela de compra por cultura.
    const mes = mesSaoPaulo(agora);
    const janelas = JANELAS_COMPRA.map((j) => {
      const daCultura = lista.filter((c) => j.termos.some((t) => String(c.main_culture || '').toLowerCase().includes(t)));
      return {
        chave: j.chave,
        nome: j.rotulo.split(' (')[0].replace(/^./, (x) => x.toUpperCase()),
        meses: j.meses,
        aberta: j.meses.includes(mes),
        contas: daCultura.length,
        paradas: daCultura.filter((c) => c.status !== 'em_dia').length,
      };
    });

    return { total, porStatus, pessoas, semRegistro, fila, cobertura, janelas, mes };
  }, [contas, members, activity, agora]);

  const semanas = series?.weeks || [];
  const serie = (f) => semanas.map(f);
  const ha4 = semanas.length >= 5 ? semanas[semanas.length - 5] : null;
  const ult = semanas[semanas.length - 1];

  // Mapa de calor: semanas por pessoa e, se o banco mandar, a equipe somada
  // por dia nos últimos 28 dias.
  const mapa = useMemo(() => {
    if (!series?.person_weeks?.length) return null;
    const semanasMapa = [...new Set(series.person_weeks.map((x) => String(x.week_end).slice(0, 10)))].sort();
    const contagem = {};
    series.person_weeks.forEach((x) => { contagem[`${x.member_id}|${String(x.week_end).slice(0, 10)}`] = x.n; });
    const porDia = {};
    (series.team_daily || []).forEach((x) => { porDia[String(x.day).slice(0, 10)] = x.n; });
    const equipeDias = series.team_daily?.length
      ? Array.from({ length: 28 }, (_, k) => {
        const iso = isoSP(new Date(agora.getTime() - (27 - k) * 86400000));
        return { iso, n: porDia[iso] || 0 };
      })
      : null;
    // Quem parou de registrar nas últimas semanas vem primeiro, mesmo que
    // tenha um histórico longo; depois, quem tem menos semanas com registro.
    const recentes = semanasMapa.slice(-3);
    const nRec = (m) => recentes.filter((w) => contagem[`${m.member_id}|${w}`]).length;
    const ativas = (m) => semanasMapa.filter((w) => contagem[`${m.member_id}|${w}`]).length;
    const ordem = [...(members || [])].sort((x, y) => nRec(x) - nRec(y) || ativas(x) - ativas(y));
    return { semanas: semanasMapa, contagem, equipeDias, ordem };
  }, [series, members, agora]);

  if (!contas) return null;

  const { total, porStatus, pessoas, semRegistro, fila, cobertura, janelas, mes } = d;
  const pct = total ? porStatus.em_dia / total : 0;
  const pctTxt = `${Math.round(pct * 100)}%`;
  const corCob = pct >= meta ? C.grn : pct >= meta - 0.15 ? C.amb : C.cor;
  const ativos = pessoas.length - semRegistro.length;
  const visiveis = todas ? fila : fila.slice(0, 5);

  const pctSemana = (w) => (w.accounts ? Math.round((100 * w.covered) / w.accounts) : 0);

  return (
    <div>
      <div style={{ ...cartao, background: `radial-gradient(120% 90% at 0% 0%, ${C.gD} 0%, ${C.card} 55%, #101010 100%)`, border: `1px solid ${C.gL}` }}>
        <TituloSecao detalhe={`Carteira da empresa hoje, ${agora.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', timeZone: 'America/Sao_Paulo' })}`}>
          Esta semana
        </TituloSecao>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Kpi
            rotulo="Cobertura da carteira"
            rodape={total ? `${porStatus.em_dia} de ${total} contas com contato em 30 dias · meta ${Math.round(meta * 100)}%` : 'nenhuma conta na carteira ainda'}
            grafico={semanas.length > 1 && <Sparkline valores={serie(pctSemana)} cor={corCob} min={0} max={100} />}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Anel valor={pct} meta={meta} cor={corCob} tamanho={62}>
                <span style={{ fontFamily: font, fontSize: 15, fontWeight: 800, color: C.txt }}>{pctTxt}</span>
              </Anel>
              <div>
                {ha4 && ult && <Variacao delta={pctSemana(ult) - pctSemana(ha4)} sufixo=" p.p." rotulo=" em 4 sem." />}
                <div style={{ fontFamily: font, fontSize: 11, color: C.txL, marginTop: 6 }}>
                  {pct >= meta ? 'Acima da meta' : `Faltam ${Math.max(0, Math.ceil(meta * total) - porStatus.em_dia)} contas para a meta`}
                </div>
              </div>
            </div>
          </Kpi>

          <Kpi
            rotulo="Contas esfriando"
            rodape="60 dias ou mais sem contato"
            grafico={semanas.length > 1 && <Sparkline valores={serie((w) => w.cooling)} cor={C.cor} min={0} />}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontFamily: font, fontSize: 38, fontWeight: 800, color: porStatus.esfriando ? C.cor : C.txt, lineHeight: 1 }}>{porStatus.esfriando}</span>
              {ha4 && ult && <Variacao delta={ult.cooling - ha4.cooling} melhorQuandoSobe={false} rotulo=" em 4 sem." />}
            </div>
            <div style={{ fontFamily: font, fontSize: 11, color: C.amb }}>{porStatus.atencao} em atenção (30 a 60 dias)</div>
          </Kpi>

          {activity && (
            <Kpi
              rotulo="Ritmo da equipe"
              rodape="pessoas com registro nos últimos 7 dias"
              grafico={semanas.length > 1 && (
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 34 }}>
                  {semanas.map((w, k) => (
                    <div key={k} title={`${w.active_people} pessoas · ${w.interactions} registros`} style={{
                      flex: 1, borderRadius: 2,
                      height: `${Math.max(8, (100 * w.active_people) / Math.max(1, series.people || pessoas.length))}%`,
                      background: k === semanas.length - 1 ? C.gold : `${C.gold}66`,
                    }} />
                  ))}
                </div>
              )}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontFamily: font, fontSize: 38, fontWeight: 800, color: semRegistro.length ? C.amb : C.grn, lineHeight: 1 }}>
                  {ativos}<span style={{ fontSize: 18, color: C.txL, fontWeight: 600 }}>/{pessoas.length}</span>
                </span>
                {ha4 && ult && <Variacao delta={ult.active_people - ha4.active_people} rotulo={Math.abs(ult.active_people - ha4.active_people) === 1 ? ' pessoa em 4 sem.' : ' pessoas em 4 sem.'} />}
              </div>
              <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                {pessoas.map((m) => {
                  const off = semRegistro.includes(m);
                  return <span key={m.member_id} title={m.first_name} style={{ width: 10, height: 10, borderRadius: '50%', background: off ? 'transparent' : C.grn, border: `1.5px solid ${off ? C.cor : C.grn}` }} />;
                })}
              </div>
            </Kpi>
          )}
        </div>

        {total > 0 && (
          <div style={{ marginTop: 14 }}>
            <BarraStatus {...porStatus} altura={12} />
            <Legenda itens={[[COR_STATUS.em_dia, `${porStatus.em_dia} em dia`], [COR_STATUS.atencao, `${porStatus.atencao} atenção`], [COR_STATUS.esfriando, `${porStatus.esfriando} esfriando`]]} />
          </div>
        )}
      </div>

      <div style={cartao}>
        <TituloSecao
          detalhe="Da perda mais próxima para a mais distante"
          direita={fila.length > 0 && <span style={{ fontFamily: font, fontSize: 12, fontWeight: 800, color: C.bg, background: C.gold, borderRadius: 20, padding: '3px 10px' }}>{fila.length}</span>}
        >
          Agir agora
        </TituloSecao>
        {fila.length === 0 ? (
          <div style={{ fontFamily: font, fontSize: 13, color: C.grn }}>Nada pendente: carteira em dia e todo mundo registrando.</div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {visiveis.map((it, k) => (it.m ? (
              <ItemAcao key={`m${k}`} tags={it.tags} titulo={`${it.m.first_name || '—'} está sem registro`} dono={it.m.first_name} detalhe={it.detalhe} onClick={() => onOpenPerson?.(it.m)} />
            ) : (
              <ItemAcao key={`c${k}`} tags={it.tags} titulo={it.c.name} dono={it.c.owner_name || null} detalhe={it.detalhe} />
            )))}
            {fila.length > 5 && (
              <button onClick={() => setTodas(!todas)} style={{ background: 'none', border: `1px dashed ${C.brdH}`, borderRadius: 10, padding: 9, fontFamily: font, fontSize: 12, fontWeight: 600, color: C.gold, cursor: 'pointer' }}>
                {todas ? 'Mostrar só as 5 primeiras' : `Ver todas as ${fila.length}`}
              </button>
            )}
          </div>
        )}
      </div>

      {semanas.length > 1 && (
        <div style={cartao}>
          <TituloSecao detalhe={`Últimas ${semanas.length} semanas · toque no gráfico para ver cada semana`}>Evolução da carteira</TituloSecao>
          <EvolucaoCarteira semanas={semanas} meta={meta} />
        </div>
      )}

      <div style={cartao}>
        <TituloSecao detalhe="Contas de cada pessoa por situação · quem precisa de ajuda primeiro">Cobertura por pessoa</TituloSecao>
        <div style={{ display: 'grid', gap: 10 }}>
          {cobertura.map((g) => {
            const m = pessoas.find((p) => p.member_id === g.id);
            const pc = g.pct == null ? null : Math.round(g.pct * 100);
            const cor = pc == null ? C.txL : pc >= meta * 100 ? C.grn : pc >= 50 ? C.amb : C.cor;
            return (
              <button
                key={g.id}
                onClick={m ? () => onOpenPerson?.(m) : undefined}
                style={{ display: 'grid', gridTemplateColumns: '26px minmax(64px, 90px) 1fr 52px', alignItems: 'center', gap: 8, background: 'none', border: 'none', padding: 0, cursor: m ? 'pointer' : 'default', textAlign: 'left' }}
              >
                <Avatar nome={g.id === 'sem_dono' ? null : g.nome} tamanho={24} />
                <span style={{ fontFamily: font, fontSize: 12.5, color: C.txt, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.nome}</span>
                <BarraStatus em_dia={g.em_dia} atencao={g.atencao} esfriando={g.esfriando} altura={10} />
                <span style={{ fontFamily: font, fontSize: 12, textAlign: 'right', lineHeight: 1.15 }}>
                  <span style={{ color: cor, fontWeight: 800 }}>{pc == null ? '—' : `${pc}%`}</span>
                  <span style={{ display: 'block', color: C.txL, fontSize: 10 }}>{g.em_dia}/{g.total}</span>
                </span>
              </button>
            );
          })}
        </div>
        <Legenda itens={[[COR_STATUS.em_dia, 'Em dia'], [COR_STATUS.atencao, 'Atenção'], [COR_STATUS.esfriando, 'Esfriando']]} />
      </div>

      <div style={cartao}>
        <TituloSecao detalhe="Calendário padrão do Centro-Sul, pela cultura principal da conta">Janela de compra</TituloSecao>
        <CalendarioJanelas linhas={janelas} mesAtual={mes} />
        <div style={{ fontFamily: font, fontSize: 11, color: C.txL, marginTop: 8, lineHeight: 1.5 }}>
          Café e cana ficam de fora: o calendário de compra varia demais por região.
        </div>
      </div>

      {mapa && (
        <div style={cartao}>
          <TituloSecao detalhe={`Registros de cada pessoa por semana, nas últimas ${mapa.semanas.length} · só contagens, nada da rede pessoal`}>Ritmo da equipe</TituloSecao>
          <MapaCalor pessoas={mapa.ordem} semanas={mapa.semanas} contagem={mapa.contagem} equipeDias={mapa.equipeDias} onOpen={onOpenPerson} />
        </div>
      )}
    </div>
  );
}
