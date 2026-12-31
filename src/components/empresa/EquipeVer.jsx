import React, { useMemo, useState } from 'react';
import { C } from '../../utils/theme';
import {
  DIMENSION_LABELS,
  attentionScore,
  computeArchetypeRiskFlags,
  computeSystemicDropPatterns,
  computeTeamAlerts,
  computeTeamStats,
  matchesFilter,
} from '../../../shared/orgTeamStats.js';

// "Ver" da aba Empresa: por onde começar. Lista ordenada por atenção, com
// filtros e alertas clicáveis, ritmo da semana e padrões da equipe.
// Usa só o que o gestor já recebe de get_org_team_overview (estados e
// contagens) e de get_org_team_activity (contagens de registro). Filtrar
// e ordenar não expõe nada novo: só reorganiza o que já está na tela.

const font = "'DM Sans'";
const card = { background: C.card, border: `1px solid ${C.brd}`, borderRadius: 12, padding: 18, marginBottom: 20 };
const titulo = { fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 10 };

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function passaFiltro(m, filtro, atividade) {
  if (!filtro) return true;
  if (filtro.kind === 'declining') return (m.declining_dimensions || []).includes(filtro.dim);
  if (filtro.kind === 'no_activity_7d') return (atividade[m.member_id]?.interactions_7d ?? 0) === 0;
  return matchesFilter(m, filtro);
}

function notaAtencao(m, atividade) {
  let nota = attentionScore(m);
  nota += (m.declining_dimensions || []).length * 8;
  if ((atividade[m.member_id]?.interactions_7d ?? 0) === 0) nota += 4;
  return nota;
}

function Chip({ ativo, onClick, children, tom }) {
  const cor = tom || C.gold;
  return (
    <button
      onClick={onClick}
      style={{
        background: ativo ? `${cor}22` : C.w06,
        border: `1px solid ${ativo ? cor : C.brd}`,
        borderRadius: 20,
        padding: '6px 12px',
        fontFamily: font,
        fontSize: 12,
        color: ativo ? cor : C.txM,
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      {children}
    </button>
  );
}

export default function EquipeVer({ members, activity, declineAlerts, profileKeyByName, renderRadar, onOpenPerson }) {
  const [filtro, setFiltro] = useState(null);
  const [ordem, setOrdem] = useState('atencao');

  const atividade = useMemo(() => {
    const mapa = {};
    (activity || []).forEach((a) => { mapa[a.member_id] = a; });
    return mapa;
  }, [activity]);

  const comChave = useMemo(
    () => (members || []).map((m) => ({ ...m, profile_key: profileKeyByName?.[m.profile_name] || null })),
    [members, profileKeyByName]
  );

  const alertas = useMemo(() => {
    const stats = computeTeamStats(comChave);
    const lista = computeTeamAlerts(comChave, stats);
    const semRegistro = comChave.filter((m) => (atividade[m.member_id]?.interactions_7d ?? 0) === 0).length;
    if (activity && semRegistro > 0) {
      lista.unshift({ text: `${plural(semRegistro, 'pessoa sem', 'pessoas sem')} registro nos últimos 7 dias.`, filter: { kind: 'no_activity_7d' } });
    }
    return lista;
  }, [comChave, atividade, activity]);

  const padroes = useMemo(() => computeSystemicDropPatterns(comChave, 2), [comChave]);
  const riscos = useMemo(
    () => computeArchetypeRiskFlags(comChave).map((r) => ({ ...r, profileName: comChave.find((m) => m.member_id === r.memberId)?.profile_name })),
    [comChave]
  );

  const lista = useMemo(() => {
    const filtrados = comChave.filter((m) => passaFiltro(m, filtro, atividade));
    if (ordem === 'nome') return [...filtrados].sort((a, b) => (a.first_name || '').localeCompare(b.first_name || '', 'pt-BR'));
    return [...filtrados].sort((a, b) => notaAtencao(b, atividade) - notaAtencao(a, atividade) || (a.first_name || '').localeCompare(b.first_name || '', 'pt-BR'));
  }, [comChave, filtro, ordem, atividade]);

  if (!members || members.length === 0) return null;

  const mesmoFiltro = (f) => filtro && JSON.stringify(filtro) === JSON.stringify(f);
  const alternar = (f) => setFiltro(mesmoFiltro(f) ? null : f);
  const ativosSemana = comChave.filter((m) => (atividade[m.member_id]?.interactions_7d ?? 0) > 0).length;

  return (
    <div>
      {activity && (
        <div style={{ ...card, display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <div style={titulo}>Ritmo da semana</div>
            <div style={{ fontFamily: font, fontSize: 24, fontWeight: 700, color: C.txt, lineHeight: 1 }}>{ativosSemana} de {comChave.length}</div>
            <div style={{ fontFamily: font, fontSize: 11, color: C.txM, marginTop: 4 }}>pessoas registraram ao menos uma interação nos últimos 7 dias</div>
          </div>
        </div>
      )}

      {declineAlerts && declineAlerts.length > 0 && (
        <div style={{ background: `${C.cor}12`, border: `1px solid ${C.cor}50`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          <div style={{ fontFamily: font, fontSize: 11, fontWeight: 700, color: C.cor, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 8 }}>⚠ Queda consecutiva detectada</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
            {declineAlerts.map((a) => {
              const f = { kind: 'declining', dim: a.dimension };
              return (
                <Chip key={a.dimension} ativo={mesmoFiltro(f)} onClick={() => alternar(f)} tom={C.cor}>
                  <strong>{a.member_count}</strong> {a.member_count === 1 ? 'pessoa' : 'pessoas'} com <strong>{DIMENSION_LABELS[a.dimension] || a.dimension}</strong> perdendo intensidade há 2+ semanas seguidas · ver quem
                </Chip>
              );
            })}
          </div>
        </div>
      )}

      {(padroes.length > 0 || riscos.length > 0) && (
        <div style={card}>
          <div style={titulo}>Padrões da equipe</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {padroes.map((p) => (
              <div key={p.dim} style={{ fontFamily: font, fontSize: 13, color: C.txt, lineHeight: 1.55 }}>
                <strong>{DIMENSION_LABELS[p.dim]}</strong> perdeu intensidade para {plural(p.people.length, 'pessoa', 'pessoas')} ao mesmo tempo ({p.people.map((x) => x.firstName || '—').join(', ')}). Quando várias pessoas caem juntas na mesma dimensão, a causa costuma ser de fora, como a safra ou um evento do setor, e não o desempenho de cada uma.
              </div>
            ))}
            {riscos.map((r) => (
              <div key={`${r.memberId}-${r.dim}`} style={{ fontFamily: font, fontSize: 13, color: C.txt, lineHeight: 1.55 }}>
                <strong>{r.firstName || '—'}</strong>: <strong>{DIMENSION_LABELS[r.dim]}</strong> está perdendo intensidade, e esse é o ponto de atenção típico de {r.profileName || 'um perfil como esse'}. Vale conversar antes que vire hábito.
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <div style={titulo}>Pessoas</div>
        <label style={{ fontFamily: font, fontSize: 12, color: C.txM, display: 'flex', alignItems: 'center', gap: 6 }}>
          Ordenar
          <select value={ordem} onChange={(e) => setOrdem(e.target.value)} style={{ background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '5px 8px', fontFamily: font, fontSize: 12, color: C.txt }}>
            <option value="atencao">Quem precisa de atenção primeiro</option>
            <option value="nome">Nome</option>
          </select>
        </label>
      </div>

      {alertas.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {alertas.map((a) => (
            <Chip key={a.text} ativo={mesmoFiltro(a.filter)} onClick={() => alternar(a.filter)}>{a.text}</Chip>
          ))}
        </div>
      )}
      {filtro && (
        <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginBottom: 10 }}>
          Mostrando {plural(lista.length, 'pessoa', 'pessoas')}.{' '}
          <button onClick={() => setFiltro(null)} style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 12, color: C.gold, cursor: 'pointer', padding: 0 }}>Ver todos</button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {lista.map((m) => {
          const a = atividade[m.member_id];
          return (
            <div key={m.member_id} style={{ background: C.card, border: `1px solid ${C.brd}`, borderRadius: 12, padding: 18, display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
              {m.onboarding_completed && m.dimension_observation && renderRadar?.(m.dimension_observation)}
              <div style={{ flex: 1, minWidth: 160 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                  <div style={{ fontFamily: font, fontSize: 14, fontWeight: 700, color: C.txt }}>{m.first_name || '—'}</div>
                  <div style={{ fontFamily: font, fontSize: 11, color: C.txL }}>{m.profile_name || 'Arquétipo pendente'}</div>
                </div>
                {!m.onboarding_completed ? (
                  <div style={{ fontFamily: font, fontSize: 12, color: C.txL }}>Onboarding não concluído</div>
                ) : !m.dimension_observation ? (
                  <div style={{ fontFamily: font, fontSize: 12, color: C.txL }}>Sem leitura semanal ainda</div>
                ) : null}
                {m.declining_dimensions && m.declining_dimensions.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {m.declining_dimensions.map((dim) => (
                      <span key={dim} style={{ fontFamily: font, fontSize: 10, fontWeight: 600, color: C.cor, background: `${C.cor}15`, padding: '2px 8px', borderRadius: 20 }}>
                        ⚠ {DIMENSION_LABELS[dim] || dim} em queda há 2+ semanas
                      </span>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 8 }}>
                  <span style={{ fontFamily: font, fontSize: 12, color: C.txM }}><strong style={{ color: C.txt }}>{m.contacts_count ?? 0}</strong> contatos</span>
                  <span style={{ fontFamily: font, fontSize: 12, color: C.txM }}><strong style={{ color: C.txt }}>{m.interactions_count ?? 0}</strong> interações <span style={{ color: C.txL }}>({m.interactions_last_30d ?? 0} nos últimos 30d)</span></span>
                  {(m.contacts_cooling_count ?? 0) > 0 && (
                    <span style={{ fontFamily: font, fontSize: 12, color: C.cor }}>{m.contacts_cooling_count} esfriando (60d+)</span>
                  )}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 4 }}>
                  {a && (
                    <span style={{ fontFamily: font, fontSize: 12, color: a.interactions_7d === 0 ? C.amb : C.txM }}>
                      <strong style={{ color: a.interactions_7d === 0 ? C.amb : C.txt }}>{a.interactions_7d}</strong> na semana · {plural(a.active_days_28d, 'dia', 'dias')} com registro em 4 semanas
                    </span>
                  )}
                  <span style={{ fontFamily: font, fontSize: 12, color: (m.weeks_with_data ?? 0) <= 2 ? C.amb : C.txM }}>
                    dado há <strong style={{ color: (m.weeks_with_data ?? 0) <= 2 ? C.amb : C.txt }}>{m.weeks_with_data ?? 0}</strong> {(m.weeks_with_data ?? 0) === 1 ? 'semana' : 'semanas'}
                  </span>
                </div>
              </div>
              {onOpenPerson && (
                <button onClick={() => onOpenPerson(m)} style={{ background: C.w06, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '8px 14px', fontFamily: font, fontSize: 12, fontWeight: 600, color: C.gold, cursor: 'pointer', flexShrink: 0 }}>
                  Abrir
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
