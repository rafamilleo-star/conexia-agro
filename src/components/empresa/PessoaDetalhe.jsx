import React, { useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';
import { DIMENSION_LABELS, DIM_KEYS } from '../../../shared/orgTeamStats.js';
import AcoesPessoa from './AcoesPessoa';

// "Entender" da aba Empresa: a página de uma pessoa para o admin ou o
// gestor acima dela. Vem de get_member_detail(), que confere no banco se
// quem abre pode ver essa pessoa e grava a abertura (a pessoa vê o
// histórico em Perfil). Só estados e contagens: nada de contato, nota ou
// conversa.

const font = "'DM Sans'";
const COR = { evoluindo: C.grn, estavel: C.amb, perdendo_intensidade: C.cor, sem_dados: C.txL };
const NOME_ESTADO = { evoluindo: 'Evoluindo', estavel: 'Estável', perdendo_intensidade: 'Perdendo intensidade', sem_dados: 'Sem dados suficientes' };
const PASSOS_POR_SEMANA = { 1: 4, 2: 3, 3: 3, 4: 3 };
const TITULO_SEMANA = { 1: 'Mapear contatos', 2: 'Reativar relações', 3: 'Gerar valor', 4: 'Criar sistema' };
const titulo = { fontFamily: font, fontSize: 11, fontWeight: 600, color: C.txL, textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 10 };
const bloco = { background: C.sf, border: `1px solid ${C.brd}`, borderRadius: 12, padding: 16, marginBottom: 14 };

export default function PessoaDetalhe({ memberId, onClose }) {
  const [dado, setDado] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    let vivo = true;
    setDado(null);
    setErro('');
    supabase.rpc('get_member_detail', { p_member_id: memberId }).then(({ data, error }) => {
      if (!vivo) return;
      if (error) { setErro('Não foi possível abrir esta pessoa.'); return; }
      setDado(data);
    });
    return () => { vivo = false; };
  }, [memberId]);

  const semanas = dado?.weeks || [];
  const atividade = dado?.activity || [];
  const maxAtiv = Math.max(1, ...atividade.map((a) => a.interactions || 0));
  const plano = dado?.plan;

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 150, background: 'rgba(0,0,0,.7)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflowY: 'auto' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: C.card, border: `1px solid ${C.brdH}`, borderRadius: 16, width: '100%', maxWidth: 640, padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
          <div>
            <h3 style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 24, fontWeight: 700, color: C.txt, margin: 0 }}>{dado?.first_name || '…'}</h3>
            {dado && (
              <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginTop: 4 }}>
                {[dado.org_role === 'gestor' ? 'Gestor' : null, dado.reports_to_name ? `responde a ${dado.reports_to_name}` : null].filter(Boolean).join(' · ')}
                {/* O perfil relacional só chega aqui quando a própria pessoa
                    escolheu compartilhar (profiles.org_share_profile). */}
                {dado.profile_name && (
                  <div style={{ marginTop: 4 }}>Perfil relacional, compartilhado por {dado.first_name || 'a pessoa'}: <strong style={{ color: C.txt }}>{dado.profile_name}</strong></div>
                )}
              </div>
            )}
          </div>
          <button onClick={onClose} aria-label="Fechar" style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 20, color: C.txM, cursor: 'pointer' }}>×</button>
        </div>

        {erro && <div style={{ fontFamily: font, fontSize: 13, color: C.cor }}>{erro}</div>}
        {!dado && !erro && <div style={{ fontFamily: font, fontSize: 13, color: C.txM }}>Carregando…</div>}

        {dado && (
          <>
            <div style={bloco}>
              <div style={titulo}>Dimensões nas últimas {semanas.length || 8} semanas</div>
              {semanas.length === 0 ? (
                <div style={{ fontFamily: font, fontSize: 13, color: C.txM }}>{dado.onboarding_completed ? 'Ainda não há leitura semanal.' : 'O cadastro ainda não foi concluído.'}</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ borderCollapse: 'collapse', fontFamily: font, fontSize: 12 }}>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'left', color: C.txL, fontWeight: 500, padding: '4px 10px 4px 0' }} />
                        {semanas.map((w) => <th key={w.week} style={{ color: C.txL, fontWeight: 500, padding: '4px 6px' }}>sem. {w.week}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {DIM_KEYS.map((d) => (
                        <tr key={d}>
                          <td style={{ color: C.txM, padding: '4px 10px 4px 0', whiteSpace: 'nowrap' }}>{DIMENSION_LABELS[d]}</td>
                          {semanas.map((w) => {
                            const st = w.states?.[d] || 'sem_dados';
                            return (
                              <td key={w.week} style={{ padding: '4px 6px', textAlign: 'center' }} title={NOME_ESTADO[st]}>
                                <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: COR[st] || C.txL }} />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 8 }}>
                    {Object.entries(NOME_ESTADO).map(([k, l]) => (
                      <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 5, fontFamily: font, fontSize: 11, color: C.txM }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: COR[k] }} />{l}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={bloco}>
              <div style={titulo}>Ritmo de registro por semana</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 80 }}>
                {atividade.map((a) => (
                  <div key={a.weeks_ago} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }} title={`${a.interactions} interações em ${a.active_days} dias`}>
                    <div style={{ fontFamily: font, fontSize: 10, color: C.txM }}>{a.interactions}</div>
                    <div style={{ width: '100%', maxWidth: 28, height: Math.max(2, Math.round(50 * (a.interactions || 0) / maxAtiv)), background: a.interactions ? C.gold : C.brd, borderRadius: 3 }} />
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: font, fontSize: 10, color: C.txL, marginTop: 4 }}>
                <span>8 semanas atrás</span><span>últimos 7 dias</span>
              </div>
            </div>

            <div style={bloco}>
              <div style={titulo}>Plano de 4 semanas</div>
              {!plano ? (
                <div style={{ fontFamily: font, fontSize: 13, color: C.txM, lineHeight: 1.55 }}>
                  O andamento do plano aparece depois que {dado.first_name || 'a pessoa'} aceitar o aviso atualizado da empresa, que passou a citar o plano.
                </div>
              ) : (
                <>
                  <div style={{ fontFamily: font, fontSize: 13, color: C.txt, marginBottom: 10 }}>
                    {plano.started ? `Está na semana ${plano.current_week} de 4.` : 'Ainda não começou o plano.'}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
                    {[1, 2, 3, 4].map((s) => {
                      const feitos = Math.min(PASSOS_POR_SEMANA[s], plano.steps_by_week?.[String(s)] || 0);
                      const meta = (plano.metas_by_week || []).includes(s);
                      return (
                        <div key={s} style={{ background: C.card, border: `1px solid ${s === plano.current_week ? C.gL : C.brd}`, borderRadius: 10, padding: 10 }}>
                          <div style={{ fontFamily: font, fontSize: 11, color: C.txL }}>Semana {s}</div>
                          <div style={{ fontFamily: font, fontSize: 12, color: C.txt, fontWeight: 600, margin: '2px 0 6px' }}>{TITULO_SEMANA[s]}</div>
                          <div style={{ fontFamily: font, fontSize: 12, color: C.txM }}>{feitos} de {PASSOS_POR_SEMANA[s]} passos{meta ? ' · meta cumprida' : ''}</div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <AcoesPessoa memberId={memberId} detalhe={dado} />

            <div style={{ fontFamily: font, fontSize: 11, color: C.txL, lineHeight: 1.5 }}>
              Esta abertura ficou registrada, e {dado.first_name || 'a pessoa'} pode ver no próprio Perfil quem abriu a página dela e quando. Contatos, notas e conversas nunca aparecem aqui.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
