import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ReferenceDot, Legend
} from 'recharts';
import { supabase } from '../utils/supabase';
import { C } from '../utils/theme';

// Viabilidade financeira da CONÉXIA (somente admin, aba Métricas).
// Topo: números reais do banco, com filtro de período e de origem do cadastro.
// Meio: ponto de equilíbrio com os custos do mês.
// Fim: simulação de cenário, que começa no número real de pagantes.
// Contas de teste do admin ficam fora de tudo, como no resto da aba.

const font = "'DM Sans',sans-serif";
const serif = "'Cormorant Garamond',serif";
const TEST_PRICE = 'price_pro_monthly_test';

const reais = n => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(n) || 0);
const numero = n => new Intl.NumberFormat('pt-BR').format(Number(n) || 0);
const pct = n => (Number.isFinite(n) ? (n * 100).toFixed(1).replace('.', ',') + '%' : '—');

const PERIODOS = [
  { id: '7', label: '7 dias', dias: 7 },
  { id: '30', label: '30 dias', dias: 30 },
  { id: '90', label: '90 dias', dias: 90 },
  { id: '365', label: '12 meses', dias: 365 },
  { id: 'tudo', label: 'Tudo', dias: null },
];

// Custos fixos conhecidos (mesmos do painel anterior): Vercel US$ 19,79 a R$ 5,50 + Google Cloud R$ 0,78.
const FIXO_PADRAO = 109.63;

function lerLocal(chave, padrao) {
  try {
    const v = localStorage.getItem(chave);
    if (v === null || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0) return padrao;
    return Number(v);
  } catch { return padrao; }
}
function salvarLocal(chave, valor) {
  try { localStorage.setItem(chave, String(valor)); } catch { /* sem armazenamento */ }
}

// Data em São Paulo (UTC-3), como no resto das métricas.
const diaSP = iso => { const d = new Date(iso); d.setUTCHours(d.getUTCHours() - 3); return d.toISOString().slice(0, 10); };
const mesSP = iso => diaSP(iso).slice(0, 7);
const semanaSP = iso => {
  const d = new Date(diaSP(iso) + 'T12:00:00Z');
  const dia = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - dia + 1);
  return d.toISOString().slice(0, 10);
};
const rotuloDia = k => { const [, m, d] = k.split('-'); return d + '/' + m; };
const rotuloMes = k => {
  const [a, m] = k.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' }).replace('.', '');
};

async function token() {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

// ── peças visuais no padrão da aba Métricas ──
const Kicker = ({ children, color = C.gold }) => (
  <div style={{ fontFamily: font, fontSize: 11, fontWeight: 600, color, textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 10 }}>{children}</div>
);

function Kpi({ label, value, hint, tone }) {
  const cor = tone === 'pos' ? C.grn : tone === 'neg' ? C.cor : C.txt;
  return (
    <div style={{ background: tone === 'neg' ? C.corD : C.card, border: `1px solid ${tone === 'neg' ? C.cor + '40' : C.brd}`, borderRadius: 12, padding: '16px 18px', minWidth: 0 }}>
      <div style={{ fontFamily: font, fontSize: 12, color: C.txM, marginBottom: 6 }}>{label}</div>
      <div style={{ fontFamily: font, fontSize: 26, fontWeight: 700, color: cor, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {hint && <div style={{ fontFamily: font, fontSize: 11, color: C.txL, marginTop: 6, lineHeight: 1.45 }}>{hint}</div>}
    </div>
  );
}

function Chips({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {options.map(o => {
        const ativo = o.id === value;
        return (
          <button key={o.id} type="button" onClick={() => onChange(o.id)} aria-pressed={ativo}
            style={{
              fontFamily: font, fontSize: 12, fontWeight: 600, cursor: 'pointer', borderRadius: 8, padding: '7px 12px',
              background: ativo ? C.gD : C.sf, color: ativo ? C.gold : C.txM, border: `1px solid ${ativo ? C.gB : C.brd}`
            }}>{o.label}</button>
        );
      })}
    </div>
  );
}

function Campo({ id, label, value, onChange, step = 1, prefix }) {
  return (
    <label htmlFor={id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: C.sf, border: `1px solid ${C.brd}`, borderRadius: 10, padding: '10px 12px', fontFamily: font, fontSize: 12, color: C.txM }}>
      <span>{label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {prefix && <span style={{ color: C.txL }}>{prefix}</span>}
        <input id={id} type="number" inputMode="decimal" min="0" step={step} value={value}
          onChange={e => onChange(e.target.value)}
          style={{ width: 92, background: C.bg, color: C.txt, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '7px 8px', fontFamily: font, fontSize: 13, textAlign: 'right' }} />
      </span>
    </label>
  );
}

function Slider({ id, label, value, display, min, max, step, onChange, ends }) {
  return (
    <div style={{ marginTop: 18 }}>
      <label htmlFor={id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontFamily: font, fontSize: 13, color: C.txt, fontWeight: 600 }}>
        <span>{label}</span><span style={{ color: C.gold, fontVariantNumeric: 'tabular-nums' }}>{display}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))}
        style={{ width: '100%', margin: '12px 0 2px', accentColor: C.gold, cursor: 'pointer' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: font, fontSize: 11, color: C.txL }}>
        {ends.map(e => <span key={e}>{e}</span>)}
      </div>
    </div>
  );
}

const Linha = ({ label, value, strong, tone, tag }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 0', borderBottom: `1px solid ${C.brd}`, fontFamily: font, fontSize: 13 }}>
    <span style={{ color: strong ? C.txt : C.txM, fontWeight: strong ? 700 : 400 }}>
      {label}{tag && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: C.amb, border: `1px solid ${C.amb}55`, borderRadius: 6, padding: '2px 5px' }}>{tag}</span>}
    </span>
    <b style={{ color: tone === 'pos' ? C.grn : tone === 'neg' ? C.cor : C.txt, fontVariantNumeric: 'tabular-nums' }}>{value}</b>
  </div>
);

const caixa = { background: C.card, border: `1px solid ${C.brd}`, borderRadius: 12, padding: 18, minWidth: 0 };
const tooltipStyle = { background: C.sf, border: `1px solid ${C.gB}`, borderRadius: 8, color: C.txt, fontFamily: font, fontSize: 12 };

export default function FinancialViabilityPanel({ testerEmails = [] }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [busy, setBusy] = useState(true);
  const [origens, setOrigens] = useState(null); // { canalPorId, gastoPorMes } ou null
  const [avisoOrigem, setAvisoOrigem] = useState('');

  const [periodo, setPeriodo] = useState('tudo');
  const [origem, setOrigem] = useState('todas');

  const [preco, setPreco] = useState(() => lerLocal('conexia_fin_price', 39.9));
  const [fixo, setFixo] = useState(() => lerLocal('conexia_fin_fixed', FIXO_PADRAO));
  const [incluirMidia, setIncluirMidia] = useState(true);

  // premissas do cenário
  const [n, setN] = useState(null);
  const [variavel, setVariavel] = useState(2);
  const [coachShare, setCoachShare] = useState(30);
  const [coach, setCoach] = useState(20);
  const [taxasOn, setTaxasOn] = useState(false);
  const [taxas, setTaxas] = useState(10);

  async function carregar() {
    setBusy(true); setErro('');
    try {
      const [{ data: profs, error: pe }, { data: subs, error: se }] = await Promise.all([
        supabase.from('profiles').select('id,user_id,email,created_at,is_pro,pro_access_source'),
        supabase.from('stripe_subscriptions').select('user_id,status,stripe_price_id,created_at'),
      ]);
      if (pe || se) throw (pe || se);
      const testes = new Set(testerEmails.map(e => String(e).toLowerCase()));
      const testerIds = new Set((profs || []).filter(p => testes.has(String(p.email || '').toLowerCase())).flatMap(p => [p.id, p.user_id]).filter(Boolean));
      // Uma pessoa por conta: perfis duplicados da mesma conta contam uma vez.
      const porConta = new Map();
      for (const p of profs || []) {
        if (testes.has(String(p.email || '').toLowerCase())) continue;
        const conta = p.user_id || p.id;
        const atual = porConta.get(conta);
        if (!atual || (p.is_pro && !atual.is_pro) || (p.created_at && atual.created_at && p.created_at < atual.created_at && p.is_pro === atual.is_pro)) {
          porConta.set(conta, { ...p, conta, is_pro: Boolean(p.is_pro || atual?.is_pro) });
        }
      }
      const pagantes = new Map();
      for (const s of subs || []) {
        if (testerIds.has(s.user_id) || s.status !== 'active' || s.stripe_price_id === TEST_PRICE) continue;
        if (!pagantes.has(s.user_id) || s.created_at < pagantes.get(s.user_id)) pagantes.set(s.user_id, s.created_at);
      }
      const pessoas = [...porConta.values()].map(p => {
        const pagoDesde = pagantes.get(p.conta) || pagantes.get(p.id) || null;
        return { ids: [p.id, p.user_id].filter(Boolean), criado: p.created_at, pro: Boolean(p.is_pro) || Boolean(pagoDesde), pagoDesde };
      });
      setDados({ pessoas, lidoEm: new Date() });
      setN(cur => (cur === null ? Math.min(1000, pessoas.filter(x => x.pagoDesde).length) : cur));
    } catch (e) {
      setErro(e?.message || 'Não consegui ler os dados financeiros.');
    }
    setBusy(false);

    // Origem e gasto em mídia vêm do servidor (só admin). Se falhar, o resto continua.
    try {
      const t = await token();
      if (!t) throw new Error('sem sessão');
      const r = await fetch('/api/signup-attribution?detalhe=1', { cache: 'no-store', headers: { Authorization: 'Bearer ' + t } });
      const j = await r.json();
      if (!r.ok || !Array.isArray(j.canalPorUsuario)) throw new Error(j.error || 'sem detalhe');
      const canalPorId = {};
      j.canalPorUsuario.forEach(u => { if (u && u.id) canalPorId[u.id] = u.canal; });
      setOrigens({ canalPorId, gastoPorMes: j.gastoPorMes || {} });
      setAvisoOrigem('');
    } catch {
      setOrigens(null);
      setAvisoOrigem('O filtro de origem e o gasto em mídia não carregaram agora. Os demais números estão completos.');
    }
  }

  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const canalDe = p => {
    if (!origens) return null;
    for (const id of p.ids) if (origens.canalPorId[id]) return origens.canalPorId[id];
    return 'Sem marcação (antes da medição)';
  };

  const opcoesOrigem = useMemo(() => {
    if (!dados || !origens) return [{ id: 'todas', label: 'Todas' }];
    const cont = {};
    dados.pessoas.forEach(p => { const c = canalDe(p); cont[c] = (cont[c] || 0) + 1; });
    return [{ id: 'todas', label: 'Todas' }, ...Object.entries(cont).sort((a, b) => b[1] - a[1]).map(([c, q]) => ({ id: c, label: `${c} (${q})` }))];
  }, [dados, origens]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = Math.max(0, Number(preco) || 0);
  const f = Math.max(0, Number(fixo) || 0);
  const mesAtual = mesSP(new Date().toISOString());
  const midiaMes = origens && Object.prototype.hasOwnProperty.call(origens.gastoPorMes, mesAtual) ? Number(origens.gastoPorMes[mesAtual]) || 0 : null;
  const custoFixoMes = f + (incluirMidia && midiaMes ? midiaMes : 0);
  const share = coachShare / 100, fee = taxasOn ? Math.min(100, taxas) / 100 : 0;
  const comissaoUnit = p * share * coach / 100, taxaUnit = p * fee;
  const sobraUnit = p - variavel - comissaoUnit - taxaUnit;
  const equilibrio = sobraUnit > 0 ? Math.ceil(custoFixoMes / sobraUnit) : Infinity;

  // ── recorte real pelos filtros ──
  const real = useMemo(() => {
    if (!dados) return null;
    const per = PERIODOS.find(x => x.id === periodo);
    const desde = per.dias ? Date.now() - per.dias * 86400000 : null;
    const daOrigem = dados.pessoas.filter(x => origem === 'todas' || canalDe(x) === origem);
    const doPeriodo = daOrigem.filter(x => !desde || new Date(x.criado).getTime() >= desde);
    const pagantesBase = dados.pessoas.filter(x => x.pagoDesde).length;
    const pagantes = doPeriodo.filter(x => x.pagoDesde).length;
    const liberado = doPeriodo.filter(x => x.pro).length;

    // evolução acumulada (toda a base da origem escolhida), mostrada dentro do período
    const grao = !per.dias || per.dias > 120 ? 'mes' : per.dias > 31 ? 'semana' : 'dia';
    const chave = grao === 'mes' ? mesSP : grao === 'semana' ? semanaSP : diaSP;
    const rot = grao === 'mes' ? rotuloMes : rotuloDia;
    const eventos = [];
    daOrigem.forEach(x => {
      eventos.push({ k: chave(x.criado), tipo: 'cad' });
      if (x.pro) eventos.push({ k: chave(x.criado), tipo: 'lib' });
      if (x.pagoDesde) eventos.push({ k: chave(x.pagoDesde), tipo: 'pag' });
    });
    const chaves = new Set(eventos.map(e => e.k));
    // garante um ponto por intervalo do período (dias e semanas sem cadastro também aparecem)
    if (desde) {
      for (let t = desde; t <= Date.now(); t += 86400000) chaves.add(chave(new Date(t).toISOString()));
    }
    chaves.add(chave(new Date().toISOString()));
    const ordenadas = [...chaves].sort();
    let cad = 0, lib = 0, pag = 0;
    const inicio = desde ? chave(new Date(desde).toISOString()) : null;
    const serie = [];
    for (const k of ordenadas) {
      eventos.forEach(e => { if (e.k === k) { if (e.tipo === 'cad') cad++; else if (e.tipo === 'lib') lib++; else pag++; } });
      if (!inicio || k >= inicio) serie.push({ k, rotulo: rot(k), cadastros: cad, liberado: lib, pagantes: pag });
    }
    return {
      cadastros: doPeriodo.length, base: dados.pessoas.length, liberado, pagantes, pagantesBase,
      conversao: doPeriodo.length ? pagantes / doPeriodo.length : NaN,
      serie, grao, filtrado: periodo !== 'tudo' || origem !== 'todas'
    };
  }, [dados, origens, periodo, origem]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── cenário ──
  const ns = n ?? 0;
  const cen = useMemo(() => {
    const rev = ns * p, comm = rev * share * coach / 100, fees = rev * fee, cost = custoFixoMes + ns * variavel + comm + fees, profit = rev - cost;
    return { rev, comm, fees, cost, profit, margin: rev ? profit / rev : NaN, unit: ns ? cost / ns : NaN, perProfit: ns ? profit / ns : NaN };
  }, [ns, p, share, coach, fee, custoFixoMes, variavel]);
  const curva = useMemo(() => {
    const max = Math.max(200, Math.min(1000, Math.ceil((Math.max(ns, Number.isFinite(equilibrio) ? equilibrio : 0) * 2) / 50) * 50));
    const passo = Math.max(1, Math.round(max / 50));
    const pts = [];
    for (let i = 0; i <= max; i += passo) {
      const rev = i * p, cost = custoFixoMes + i * variavel + rev * share * coach / 100 + rev * fee;
      pts.push({ n: i, receita: Math.round(rev), custos: Math.round(cost), resultado: Math.round(rev - cost) });
    }
    return { pts, max };
  }, [ns, equilibrio, p, custoFixoMes, variavel, share, coach, fee]);

  function exportar() {
    const linhas = [
      ['Indicador', 'Valor'],
      ['Filtro de período', PERIODOS.find(x => x.id === periodo).label],
      ['Filtro de origem', origem === 'todas' ? 'Todas' : origem],
      ['Cadastros no filtro', real ? real.cadastros : ''],
      ['PRO liberado no filtro', real ? real.liberado : ''],
      ['PRO pagantes no filtro', real ? real.pagantes : ''],
      ['PRO pagantes na base', real ? real.pagantesBase : ''],
      ['Custos fixos do mês (R$)', custoFixoMes],
      ['Ponto de equilíbrio (assinantes)', Number.isFinite(equilibrio) ? equilibrio : 'sem equilíbrio'],
      ['Pagantes no cenário', ns],
      ['Preço PRO (R$)', p],
      ['Receita no cenário (R$)', cen.rev],
      ['Custos no cenário (R$)', cen.cost],
      ['Resultado no cenário (R$)', cen.profit],
      ['Custo variável por assinante (R$)', variavel],
      ['Clientes vindos de coaches (%)', coachShare],
      ['Comissão do coach (%)', coach],
      ['Taxas simuladas (%)', fee * 100],
      ['Observação', 'O cenário é simulação; não representa resultado contábil'],
    ];
    const csv = '﻿' + linhas.map(r => r.map(x => '"' + String(x).replaceAll('"', '""') + '"').join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'conexia_viabilidade.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const faltam = real && Number.isFinite(equilibrio) ? Math.max(0, equilibrio - real.pagantesBase) : null;
  const progresso = real && Number.isFinite(equilibrio) && equilibrio > 0 ? Math.min(100, (100 * real.pagantesBase) / equilibrio) : 0;
  const rotuloGrao = real ? { mes: 'por mês', semana: 'por semana', dia: 'por dia' }[real.grao] : '';

  return (
    <section style={{ marginTop: 35, paddingTop: 25, borderTop: `1px solid ${C.gL}`, color: C.txt, fontFamily: font }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 18 }}>
        <div>
          <Kicker>Financeiro</Kicker>
          <h3 style={{ fontSize: 23, margin: '0 0 6px', fontFamily: serif, fontWeight: 700 }}>Viabilidade financeira</h3>
          <p style={{ fontSize: 12, color: C.txM, margin: 0 }}>Primeiro o que é real, depois o que falta para pagar os custos e, por último, a simulação.</p>
        </div>
        <button type="button" onClick={carregar} disabled={busy}
          style={{ background: C.gold, color: '#101010', border: 0, borderRadius: 9, padding: '11px 16px', fontWeight: 700, cursor: 'pointer', fontFamily: font }}>
          {busy ? 'Consultando...' : 'Atualizar'}
        </button>
      </div>

      {erro && <p role="alert" style={{ color: C.cor, background: C.corD, border: `1px solid ${C.cor}40`, borderRadius: 10, padding: 12, fontSize: 13 }}>{erro}</p>}

      {/* ── 1. Hoje, com dados reais ── */}
      <div style={{ ...caixa, padding: 14, marginBottom: 14, display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: C.txM, minWidth: 62 }}>Período</span>
          <Chips label="Período" options={PERIODOS} value={periodo} onChange={setPeriodo} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: C.txM, minWidth: 62 }}>Origem</span>
          {origens ? (
            <select value={origem} onChange={e => setOrigem(e.target.value)} aria-label="Origem do cadastro"
              style={{ background: C.sf, color: C.txt, border: `1px solid ${C.brd}`, borderRadius: 8, padding: '8px 10px', fontFamily: font, fontSize: 12, maxWidth: '100%' }}>
              {opcoesOrigem.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          ) : <span style={{ fontSize: 12, color: C.txL }}>{avisoOrigem || 'Carregando origens...'}</span>}
        </div>
      </div>

      <Kicker>Hoje, com dados reais</Kicker>
      {real && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 12 }}>
            <Kpi label={periodo === 'tudo' ? 'Cadastros' : 'Cadastros no período'} value={numero(real.cadastros)}
              hint={real.filtrado ? `de ${numero(real.base)} na base toda` : 'Contas reais, sem as de teste'} />
            <Kpi label="PRO liberado" value={numero(real.liberado)} hint="Inclui convites e concessões, que não pagam" />
            <Kpi label="PRO pagantes" value={numero(real.pagantes)} tone={real.pagantes ? 'pos' : 'neg'}
              hint={real.filtrado ? `${numero(real.pagantesBase)} na base toda` : 'Assinaturas ativas no Stripe'} />
            <Kpi label="Receita PRO / mês" value={reais(real.pagantes * p)} tone={real.pagantes ? 'pos' : 'neg'}
              hint={`${numero(real.pagantes)} × ${reais(p)}, sem conciliar com o Stripe`} />
            <Kpi label="Conversão em pagante" value={pct(real.conversao)} hint="Pagantes ÷ cadastros do filtro" />
          </div>

          <div style={{ ...caixa, marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <strong style={{ fontSize: 14 }}>Evolução acumulada {rotuloGrao}</strong>
              <span style={{ fontSize: 11, color: C.txL }}>Linha pontilhada: ponto de equilíbrio em pagantes</span>
            </div>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={real.serie} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={C.brd} strokeDasharray="3 3" />
                  <XAxis dataKey="rotulo" tick={{ fill: C.txL, fontSize: 10 }} minTickGap={14} />
                  <YAxis tick={{ fill: C.txL, fontSize: 10 }} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: C.gold }} />
                  <Legend wrapperStyle={{ fontFamily: font, fontSize: 11, color: C.txM }} />
                  {Number.isFinite(equilibrio) && <ReferenceLine y={equilibrio} stroke={C.gold} strokeDasharray="5 5" />}
                  <Line type="monotone" dataKey="cadastros" name="Cadastros" stroke={C.blu} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="liberado" name="PRO liberado" stroke={C.txM} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="pagantes" name="PRO pagantes" stroke={C.grn} strokeWidth={3} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      {/* ── 2. Ponto de equilíbrio ── */}
      <div style={{ ...caixa, marginBottom: 14, border: `1px solid ${C.gL}` }}>
        <Kicker>Ponto de equilíbrio</Kicker>
        <div style={{ fontFamily: serif, fontSize: 26, fontWeight: 700, lineHeight: 1.2, marginBottom: 6 }}>
          {Number.isFinite(equilibrio)
            ? <>Com <span style={{ color: C.gold }}>{numero(equilibrio)} {equilibrio === 1 ? 'assinante PRO' : 'assinantes PRO'}</span>, a CONÉXIA paga os próprios custos.</>
            : 'Com as premissas de hoje, a CONÉXIA não chega ao ponto de equilíbrio.'}
        </div>
        <div style={{ fontSize: 13, color: C.txM, lineHeight: 1.5 }}>
          {!Number.isFinite(equilibrio)
            ? 'O custo variável, a comissão e as taxas consomem todo o preço do PRO. Ajuste as premissas na simulação.'
            : !real ? 'Carregando os pagantes de hoje...'
              : faltam > 0 ? `Hoje ${real.pagantesBase === 1 ? 'é 1 pagante' : `são ${numero(real.pagantesBase)} pagantes`}, então faltam ${numero(faltam)}.`
                : 'Os pagantes de hoje já cobrem os custos do mês.'}
          {real && real.filtrado && ' A meta vale para a empresa toda, sem os filtros.'}
        </div>
        <div style={{ height: 10, borderRadius: 6, background: C.sf, overflow: 'hidden', margin: '14px 0 6px' }}>
          <div style={{ width: `${progresso}%`, height: '100%', background: C.gold, transition: 'width .25s' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: C.txL, marginBottom: 14 }}>
          <span>{real ? `${numero(real.pagantesBase)} ${real.pagantesBase === 1 ? 'pagante hoje' : 'pagantes hoje'}` : '—'}</span>
          <span>{Number.isFinite(equilibrio) ? `meta: ${numero(equilibrio)}` : 'sem meta'}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10 }}>
          <Campo id="fin-preco" label="Preço PRO mensal" prefix="R$" step={0.1} value={preco}
            onChange={v => { setPreco(v); if (Number(v) > 0) salvarLocal('conexia_fin_price', v); }} />
          <Campo id="fin-fixo" label="Custos fixos / mês" prefix="R$" value={fixo}
            onChange={v => { setFixo(v); if (Number(v) >= 0 && v !== '') salvarLocal('conexia_fin_fixed', v); }} />
        </div>
        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 12, fontSize: 12, color: C.txM }}>
          <span>
            Somar o gasto em mídia (Google Ads) deste mês:{' '}
            <b style={{ color: C.txt }}>{midiaMes === null ? 'não informado' : reais(midiaMes)}</b>
          </span>
          <input type="checkbox" checked={incluirMidia} onChange={e => setIncluirMidia(e.target.checked)} style={{ accentColor: C.gold, width: 18, height: 18 }} />
        </label>
        {Number.isFinite(equilibrio) && (
          <p style={{ fontSize: 12, color: C.txL, lineHeight: 1.55, margin: '12px 0 0', borderTop: `1px solid ${C.brd}`, paddingTop: 12 }}>
            Conta: {reais(custoFixoMes)} de custos no mês ÷ {reais(sobraUnit)} que sobram de cada assinatura de {reais(p)}, depois do custo
            variável ({reais(variavel)}, hipótese){taxaUnit ? `, da comissão média de coaches (${reais(comissaoUnit)}) e das taxas simuladas (${reais(taxaUnit)})` : ` e da comissão média de coaches (${reais(comissaoUnit)})`}.
            O gasto em mídia vem do valor salvo em "Origem dos cadastros".
          </p>
        )}
      </div>

      {/* ── 3. Simulação ── */}
      <div style={{ marginTop: 26, paddingTop: 20, borderTop: `1px dashed ${C.amb}55` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <Kicker color={C.amb}>Simulação, não é resultado</Kicker>
            <h4 style={{ fontFamily: serif, fontSize: 21, fontWeight: 700, margin: '0 0 4px' }}>E se a CONÉXIA tivesse mais pagantes?</h4>
            <p style={{ fontSize: 12, color: C.txM, margin: 0 }}>Começa no número real de pagantes. Deslize para testar; nada aqui foi apurado.</p>
          </div>
          <button type="button" onClick={exportar}
            style={{ background: 'transparent', color: C.gold, border: `1px solid ${C.gL}`, borderRadius: 9, padding: '10px 14px', fontWeight: 700, cursor: 'pointer', fontFamily: font, fontSize: 12 }}>
            Exportar CSV
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 12 }}>
          <Kpi label="Receita no cenário" value={reais(cen.rev)} />
          <Kpi label="Custo por assinante" value={ns ? reais(cen.unit) : '—'} hint="Fixos rateados, variável e comissão" />
          <Kpi label="Resultado no cenário" value={reais(cen.profit)} tone={cen.profit >= 0 ? 'pos' : 'neg'} hint="Projeção, não lucro apurado" />
          <Kpi label="Margem no cenário" value={pct(cen.margin)} tone={!cen.rev ? undefined : cen.margin >= 0 ? 'pos' : 'neg'} hint="Antes de custos não informados" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12 }}>
          <div style={caixa}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
              <strong style={{ fontSize: 14 }}>Assinantes PRO pagantes</strong>
              <span style={{ fontFamily: font, fontSize: 30, fontWeight: 700, color: C.gold, fontVariantNumeric: 'tabular-nums' }}>{numero(ns)}</span>
            </div>
            <input aria-label="Assinantes PRO pagantes no cenário" type="range" min={0} max={1000} step={1} value={ns} onChange={e => setN(Number(e.target.value))}
              style={{ width: '100%', margin: '12px 0 2px', accentColor: C.gold, cursor: 'pointer' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: C.txL }}><span>0</span><span>500</span><span>1.000</span></div>
            {real && ns !== real.pagantesBase && (
              <button type="button" onClick={() => setN(Math.min(1000, real.pagantesBase))}
                style={{ marginTop: 8, background: 'transparent', border: 0, color: C.gold, fontSize: 12, cursor: 'pointer', padding: 0, fontFamily: font }}>
                Voltar ao número real ({numero(real.pagantesBase)})
              </button>
            )}
            <Slider id="fin-var" label="Custo variável por assinante" value={variavel} display={reais(variavel)} min={0} max={20} step={0.5} onChange={setVariavel} ends={['R$ 0', 'R$ 10', 'R$ 20']} />
            <Slider id="fin-coach" label="Clientes vindos de coaches" value={coachShare} display={coachShare + '%'} min={0} max={100} step={5} onChange={setCoachShare} ends={['0%', '50%', '100%']} />
            <div style={{ marginTop: 18 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Comissão do coach</div>
              <Chips label="Comissão do coach" options={[0, 15, 20, 25].map(v => ({ id: v, label: v + '%' }))} value={coach} onChange={setCoach} />
            </div>
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 18, fontSize: 13 }}>
              <span>Incluir taxas e tributos simulados</span>
              <input type="checkbox" checked={taxasOn} onChange={e => setTaxasOn(e.target.checked)} style={{ accentColor: C.gold, width: 18, height: 18 }} />
            </label>
            {taxasOn && (
              <div style={{ marginTop: 10 }}>
                <Campo id="fin-taxas" label="Taxas + tributos (% da receita)" value={taxas} step={0.5} onChange={v => setTaxas(Math.max(0, Number(v) || 0))} />
              </div>
            )}
          </div>

          <div style={caixa}>
            <strong style={{ fontSize: 14 }}>Destino de cada assinatura</strong>
            <div style={{ marginTop: 8 }}>
              <Linha label="Preço da assinatura" value={reais(p)} />
              <Linha label="Custos do mês rateados" value={ns ? reais(custoFixoMes / ns) : '—'} />
              <Linha label="Custo variável" value={reais(variavel)} tag="HIPÓTESE" />
              <Linha label="Comissão média de coaches" value={reais(comissaoUnit)} />
              {taxaUnit > 0 && <Linha label="Taxas + tributos" value={reais(taxaUnit)} tag="HIPÓTESE" />}
              <Linha label="Resultado por assinante" value={ns ? reais(cen.perProfit) : '—'} strong tone={!ns ? undefined : cen.perProfit >= 0 ? 'pos' : 'neg'} />
            </div>
            <div style={{ marginTop: 12, background: cen.profit >= 0 ? C.grnD : C.corD, border: `1px solid ${(cen.profit >= 0 ? C.grn : C.cor)}40`, borderRadius: 10, padding: 12, fontSize: 12, color: C.txM, lineHeight: 1.55 }}>
              {!ns
                ? `Com 0 pagantes não há receita, e os ${reais(custoFixoMes)} de custos do mês ficam descobertos.`
                : `Com ${numero(ns)} pagantes, o cenário ${cen.profit >= 0 ? 'cobre' : 'ainda não cobre'} os custos incluídos.`}
              {Number.isFinite(equilibrio) ? ` O equilíbrio fica em ${numero(equilibrio)}.` : ' Com essas premissas não existe ponto de equilíbrio.'}
            </div>
          </div>
        </div>

        <div style={{ ...caixa, marginTop: 12 }}>
          <strong style={{ fontSize: 14 }}>Receita, custo e resultado conforme a base cresce</strong>
          <div style={{ width: '100%', height: 240, marginTop: 10 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={curva.pts} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={C.brd} strokeDasharray="3 3" />
                <XAxis dataKey="n" type="number" domain={[0, curva.max]} tick={{ fill: C.txL, fontSize: 10 }} />
                <YAxis tick={{ fill: C.txL, fontSize: 10 }} tickFormatter={v => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(0) + ' mil' : v)} />
                <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: C.gold }} labelFormatter={v => `${numero(v)} pagantes`} formatter={v => reais(v)} />
                <Legend wrapperStyle={{ fontFamily: font, fontSize: 11, color: C.txM }} />
                <ReferenceLine y={0} stroke={C.brdH} />
                {Number.isFinite(equilibrio) && equilibrio <= curva.max && <ReferenceLine x={equilibrio} stroke={C.gold} strokeDasharray="5 5" />}
                <Line type="monotone" dataKey="receita" name="Receita" stroke={C.blu} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="custos" name="Custos" stroke={C.amb} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="resultado" name="Resultado" stroke={C.grn} strokeWidth={3} dot={false} />
                {ns <= curva.max && <ReferenceDot x={ns} y={Math.round(cen.profit)} r={5} fill={cen.profit >= 0 ? C.grn : C.cor} stroke={C.bg} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginTop: 12 }}>
          <Kpi label="Vercel · nov/2026" value="US$ 19,79" hint="Conta identificada" />
          <Kpi label="Google Cloud · nov/2026" value="R$ 0,78" hint="Movimentação informada" />
          <Kpi label="Supabase" value="Free" hint="Plano identificado" />
        </div>

        <p style={{ fontSize: 11, color: C.txL, marginTop: 14, lineHeight: 1.6 }}>
          Os números do topo vêm do banco; a simulação serve para decidir preço e parceiros e não é lucro realizado. Os {reais(FIXO_PADRAO)} de custos
          fixos padrão são uma conversão ilustrativa da Vercel a R$ 5,50/US$ somada aos R$ 0,78 do Google, e o valor digitado fica salvo neste aparelho.
          A receita usa o preço mensal e ainda não foi conciliada com o Stripe. O custo variável começa em R$ 2 por conveniência e ainda não foi medido.
          Meta Cloud API, taxas reais do Stripe, impostos e custos dos usuários grátis seguem pendentes. A origem do cadastro passou a ser registrada
          em dezembro de 2026; contas anteriores aparecem como "Sem marcação".
        </p>
      </div>
    </section>
  );
}
