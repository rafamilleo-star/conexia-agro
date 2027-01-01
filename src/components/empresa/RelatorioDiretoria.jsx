import React, { useEffect, useState } from 'react';
import { supabase } from '../../utils/supabase';
import { C } from '../../utils/theme';

// "Acompanhar": relatório mensal para a diretoria, só para o admin. Mostra
// o antes e o depois desde o primeiro mês da empresa no app, com números
// somados da equipe toda (get_org_monthly_report): nenhum nome, conta ou
// pessoa. Pode ser impresso ou salvo em PDF pelo navegador.

const font = "'DM Sans'";
const MES = (d) => new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
const pct = (a, b) => (b > 0 ? Math.round((100 * a) / b) : null);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Mês corrente no fuso de São Paulo (AAAA-MM), para marcar o mês ainda em
// andamento e deixá-lo fora do "antes e depois".
const MES_ATUAL = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);

function linhas(meses) {
  const atual = MES_ATUAL();
  return meses.map((m) => ({
    mes: MES(m.month) + (String(m.month).slice(0, 7) === atual ? ' (em andamento)' : ''),
    emAndamento: String(m.month).slice(0, 7) === atual,
    pessoas: m.people_in_org,
    ativas: m.people_active,
    ritmo: pct(m.people_active, m.people_in_org),
    interacoes: m.interactions,
    contas: m.accounts_total,
    cobertura: pct(m.accounts_touched, m.accounts_total),
    evoluindo: m.pct_evoluindo,
  }));
}

const fmt = (v, sufixo = '') => (v === null || v === undefined ? '—' : `${v}${sufixo}`);

// Compara o primeiro mês com o último mês fechado: o mês em andamento
// começa zerado e faria a equipe parecer parada no dia 1º.
function ultimoFechado(l) {
  const fechados = l.filter((x) => !x.emAndamento);
  return fechados.length ? fechados[fechados.length - 1] : l[l.length - 1];
}

function comparacao(l) {
  if (l.length < 2) return [];
  const a = l[0];
  const b = ultimoFechado(l);
  if (a === b) return [];
  return [
    ['Pessoas com registro no mês', fmt(a.ativas), fmt(b.ativas)],
    ['Ritmo da equipe', fmt(a.ritmo, '%'), fmt(b.ritmo, '%')],
    ['Interações registradas', fmt(a.interacoes), fmt(b.interacoes)],
    ['Contas da empresa', fmt(a.contas), fmt(b.contas)],
    ['Cobertura da carteira no mês', fmt(a.cobertura, '%'), fmt(b.cobertura, '%')],
    ['Leituras semanais evoluindo', fmt(a.evoluindo, '%'), fmt(b.evoluindo, '%')],
  ];
}

export default function RelatorioDiretoria({ organizationId, organizationName, onClose }) {
  const [meses, setMeses] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    supabase.rpc('get_org_monthly_report', { p_organization_id: organizationId }).then(({ data, error }) => {
      if (error) { setErro('Não foi possível montar o relatório.'); return; }
      setMeses(data || []);
    });
  }, [organizationId]);

  const l = linhas(meses || []);
  const comp = comparacao(l);
  const hoje = new Date().toLocaleDateString('pt-BR');

  const imprimir = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    const tabela = `<table><thead><tr><th>Mês</th><th>Pessoas</th><th>Com registro</th><th>Ritmo</th><th>Interações</th><th>Contas</th><th>Cobertura</th><th>Evoluindo</th></tr></thead><tbody>${l.map((x) => `<tr><td>${esc(x.mes)}</td><td>${fmt(x.pessoas)}</td><td>${fmt(x.ativas)}</td><td>${fmt(x.ritmo, '%')}</td><td>${fmt(x.interacoes)}</td><td>${fmt(x.contas)}</td><td>${fmt(x.cobertura, '%')}</td><td>${fmt(x.evoluindo, '%')}</td></tr>`).join('')}</tbody></table>`;
    const compHtml = comp.length ? `<h2>Antes e depois</h2><table><thead><tr><th></th><th>${esc(l[0].mes)}</th><th>${esc(ultimoFechado(l).mes)}</th></tr></thead><tbody>${comp.map((c) => `<tr><td>${esc(c[0])}</td><td>${esc(c[1])}</td><td>${esc(c[2])}</td></tr>`).join('')}</tbody></table>` : '';
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório CONÉXIA · ${esc(organizationName || '')}</title><style>body{font-family:Arial,sans-serif;color:#222;margin:32px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 8px}p{font-size:12px;color:#555}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}th{background:#f3efe4}</style></head><body><h1>Relatório da equipe · ${esc(organizationName || 'Empresa')}</h1><p>Gerado em ${esc(hoje)} pela CONÉXIA. Números somados da equipe toda; nenhum dado individual.</p>${compHtml}<h2>Mês a mês</h2>${tabela}<p>Ritmo: pessoas com ao menos uma interação no mês sobre as pessoas na empresa. Cobertura: contas da empresa com interação no mês sobre o total de contas. Evoluindo: parte das leituras semanais das 6 dimensões em "evoluindo", calculada só com 3 pessoas ou mais.</p></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 150, background: 'rgba(0,0,0,.7)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflowY: 'auto' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: C.card, border: `1px solid ${C.brdH}`, borderRadius: 16, width: '100%', maxWidth: 760, padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 8 }}>
          <h3 style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 24, fontWeight: 700, color: C.txt, margin: 0 }}>Relatório para a diretoria</h3>
          <button onClick={onClose} aria-label="Fechar" style={{ background: 'none', border: 'none', fontFamily: font, fontSize: 20, color: C.txM, cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginBottom: 16, lineHeight: 1.5 }}>
          Números somados da equipe toda, mês a mês, desde o primeiro mês da empresa no app (até 12 meses). Nenhum nome, conta ou pessoa aparece.
        </div>
        {erro && <div style={{ fontFamily: font, fontSize: 13, color: C.cor }}>{erro}</div>}
        {!meses && !erro && <div style={{ fontFamily: font, fontSize: 13, color: C.txM }}>Carregando…</div>}
        {meses && (
          <>
            {comp.length > 0 && (
              <div style={{ overflowX: 'auto', marginBottom: 16 }}>
                <table style={{ borderCollapse: 'collapse', width: '100%', fontFamily: font, fontSize: 12, color: C.txt }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', padding: 6, color: C.txL }}>Antes e depois</th>
                      <th style={{ textAlign: 'left', padding: 6, color: C.txL }}>{l[0].mes}</th>
                      <th style={{ textAlign: 'left', padding: 6, color: C.txL }}>{ultimoFechado(l).mes}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comp.map((c) => (
                      <tr key={c[0]} style={{ borderTop: `1px solid ${C.brd}` }}>
                        <td style={{ padding: 6, color: C.txM }}>{c[0]}</td>
                        <td style={{ padding: 6 }}>{c[1]}</td>
                        <td style={{ padding: 6, fontWeight: 700 }}>{c[2]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', fontFamily: font, fontSize: 12, color: C.txt }}>
                <thead>
                  <tr>
                    {['Mês', 'Pessoas', 'Com registro', 'Ritmo', 'Interações', 'Contas', 'Cobertura', 'Evoluindo'].map((h) => (
                      <th key={h} style={{ textAlign: 'left', padding: 6, color: C.txL, whiteSpace: 'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {l.map((x) => (
                    <tr key={x.mes} style={{ borderTop: `1px solid ${C.brd}` }}>
                      <td style={{ padding: 6, whiteSpace: 'nowrap' }}>{x.mes}</td>
                      <td style={{ padding: 6 }}>{fmt(x.pessoas)}</td>
                      <td style={{ padding: 6 }}>{fmt(x.ativas)}</td>
                      <td style={{ padding: 6 }}>{fmt(x.ritmo, '%')}</td>
                      <td style={{ padding: 6 }}>{fmt(x.interacoes)}</td>
                      <td style={{ padding: 6 }}>{fmt(x.contas)}</td>
                      <td style={{ padding: 6 }}>{fmt(x.cobertura, '%')}</td>
                      <td style={{ padding: 6 }}>{fmt(x.evoluindo, '%')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button onClick={imprimir} style={{ background: C.gold, color: C.bg, border: 'none', borderRadius: 8, padding: '8px 14px', fontFamily: font, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Imprimir ou salvar em PDF</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
