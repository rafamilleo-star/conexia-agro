import React, { useState } from 'react';
import { C } from '../../utils/theme';

// Peças visuais do painel do gestor (aba Empresa), todas em SVG puro com
// viewBox, para caberem na largura do iPhone sem rolar para o lado.
// Cores da paleta escura do app (as mesmas do painel de viabilidade).

export const font = "'DM Sans',sans-serif";

export const COR_STATUS = { em_dia: C.grn, atencao: C.amb, esfriando: C.cor };
export const NOME_STATUS = { em_dia: 'Em dia', atencao: 'Atenção', esfriando: 'Esfriando' };

export const cartao = {
  background: `linear-gradient(180deg, ${C.card} 0%, #111 100%)`,
  border: `1px solid ${C.brd}`,
  borderRadius: 16,
  padding: 16,
  marginBottom: 16,
  boxShadow: '0 8px 24px rgba(0,0,0,.35)',
};

export function TituloSecao({ children, detalhe, direita }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
      <div>
        <div style={{ fontFamily: font, fontSize: 15, fontWeight: 700, color: C.txt, letterSpacing: '-.01em' }}>{children}</div>
        {detalhe && <div style={{ fontFamily: font, fontSize: 11, color: C.txL, marginTop: 2 }}>{detalhe}</div>}
      </div>
      {direita}
    </div>
  );
}

// Iniciais num círculo colorido: a cor sai do nome, então a mesma pessoa
// tem sempre a mesma cor em todos os gráficos.
const PALETA_PESSOA = [C.gold, C.blu, C.teal, C.vio, '#D9825B', '#7FB069', '#C86FA0', '#6FA8C8', '#B5A642', '#8E7CC3'];
export function corPessoa(nome) {
  const s = String(nome || '?');
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PALETA_PESSOA[h % PALETA_PESSOA.length];
}
export function Avatar({ nome, tamanho = 24 }) {
  const cor = nome ? corPessoa(nome) : C.txL;
  const ini = nome ? nome.trim().slice(0, 1).toUpperCase() : '?';
  return (
    <span style={{
      width: tamanho, height: tamanho, borderRadius: '50%', flexShrink: 0,
      background: `${cor}26`, border: `1px solid ${cor}80`, color: cor,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: font, fontSize: Math.round(tamanho * 0.46), fontWeight: 700,
    }}>{ini}</span>
  );
}

// Linha pequena de tendência, com área suave e ponto final destacado.
export function Sparkline({ valores, cor = C.gold, altura = 34, largura = 120, min, max }) {
  const v = (valores || []).filter((x) => Number.isFinite(x));
  if (v.length < 2) return null;
  const lo = min ?? Math.min(...v);
  const hi = max ?? Math.max(...v);
  const faixa = hi - lo || 1;
  const x = (i) => (largura * i) / (v.length - 1);
  const y = (val) => 3 + (altura - 6) * (1 - (val - lo) / faixa);
  const pts = v.map((val, i) => `${x(i).toFixed(1)},${y(val).toFixed(1)}`).join(' ');
  const id = `sp${cor.replace('#', '')}${v.length}${Math.round(lo)}${Math.round(hi)}`;
  return (
    <svg viewBox={`0 0 ${largura} ${altura}`} preserveAspectRatio="none" style={{ width: '100%', height: altura, display: 'block' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={cor} stopOpacity=".35" />
          <stop offset="100%" stopColor={cor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${altura} ${pts} ${largura},${altura}`} fill={`url(#${id})`} />
      <polyline points={pts} fill="none" stroke={cor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={x(v.length - 1)} cy={y(v[v.length - 1])} r="3" fill={cor} stroke={C.bg} strokeWidth="1.5" />
    </svg>
  );
}

// Anel de progresso com marca da meta.
export function Anel({ valor, meta, cor = C.grn, tamanho = 64, espessura = 7, children }) {
  const r = (tamanho - espessura) / 2;
  const circ = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, valor || 0));
  const ang = (meta ?? 0) * 2 * Math.PI - Math.PI / 2;
  const cx = tamanho / 2;
  return (
    <div style={{ position: 'relative', width: tamanho, height: tamanho, flexShrink: 0 }}>
      <svg viewBox={`0 0 ${tamanho} ${tamanho}`} style={{ width: tamanho, height: tamanho, transform: 'rotate(0deg)' }}>
        <circle cx={cx} cy={cx} r={r} fill="none" stroke={C.w06} strokeWidth={espessura} />
        <circle
          cx={cx} cy={cx} r={r} fill="none" stroke={cor} strokeWidth={espessura} strokeLinecap="round"
          strokeDasharray={`${circ * p} ${circ}`} transform={`rotate(-90 ${cx} ${cx})`}
          style={{ transition: 'stroke-dasharray .6s ease' }}
        />
        {meta != null && (
          <line
            x1={cx + (r - espessura / 2 - 1) * Math.cos(ang)} y1={cx + (r - espessura / 2 - 1) * Math.sin(ang)}
            x2={cx + (r + espessura / 2 + 1) * Math.cos(ang)} y2={cx + (r + espessura / 2 + 1) * Math.sin(ang)}
            stroke={C.txt} strokeWidth="2" strokeLinecap="round"
          />
        )}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</div>
    </div>
  );
}

// Seta e número da variação, com a cor do que é bom ou ruim para o gestor.
export function Variacao({ delta, sufixo = '', melhorQuandoSobe = true, rotulo }) {
  if (delta == null || !Number.isFinite(delta)) return null;
  const neutro = delta === 0;
  const bom = melhorQuandoSobe ? delta > 0 : delta < 0;
  const cor = neutro ? C.txL : bom ? C.grn : C.cor;
  const seta = neutro ? '→' : delta > 0 ? '↑' : '↓';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 7px', borderRadius: 20, background: `${cor}1f`, color: cor, fontFamily: font, fontSize: 11, fontWeight: 700 }}>
      {seta} {Math.abs(delta)}{sufixo}
      {rotulo && <span style={{ color: C.txL, fontWeight: 500 }}>{rotulo}</span>}
    </span>
  );
}

// Barra empilhada de uma linha (em dia / atenção / esfriando).
export function BarraStatus({ em_dia = 0, atencao = 0, esfriando = 0, altura = 10 }) {
  const total = em_dia + atencao + esfriando;
  if (!total) return <div style={{ height: altura, borderRadius: altura, background: C.w06 }} />;
  const partes = [['em_dia', em_dia], ['atencao', atencao], ['esfriando', esfriando]].filter(([, n]) => n > 0);
  return (
    <div style={{ display: 'flex', height: altura, borderRadius: altura, overflow: 'hidden', background: C.w06, gap: 2 }}>
      {partes.map(([k, n]) => (
        <div key={k} title={`${NOME_STATUS[k]}: ${n}`} style={{ flex: n, background: COR_STATUS[k], minWidth: 4 }} />
      ))}
    </div>
  );
}

export function Legenda({ itens }) {
  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10 }}>
      {itens.map(([cor, texto, tipo]) => (
        <span key={texto} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: font, fontSize: 11, color: C.txM }}>
          {tipo === 'linha'
            ? <span style={{ width: 14, borderTop: `2px dashed ${cor}` }} />
            : <span style={{ width: 9, height: 9, borderRadius: 3, background: cor }} />}
          {texto}
        </span>
      ))}
    </div>
  );
}

const fCurta = (iso) => {
  const [, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}`;
};

// Evolução da carteira: áreas empilhadas (em dia, atenção, esfriando) nas
// últimas semanas, com a linha da meta de cobertura. Toque numa semana
// mostra os números dela.
export function EvolucaoCarteira({ semanas, meta = 0.85 }) {
  const [sel, setSel] = useState(null);
  const s = (semanas || []).map((w) => {
    const atencao = Math.max(0, w.accounts - w.covered - w.cooling);
    return { ...w, atencao };
  });
  if (s.length < 2) return null;
  const W = 340, H = 170, pad = { l: 26, r: 8, t: 10, b: 22 };
  const w = W - pad.l - pad.r, h = H - pad.t - pad.b;
  const maxN = Math.max(...s.map((x) => x.accounts), 1);
  const x = (i) => pad.l + (w * i) / (s.length - 1);
  const y = (n) => pad.t + h * (1 - n / maxN);
  const camada = (f0, f1) => {
    const topo = s.map((p, i) => `${x(i).toFixed(1)},${y(f1(p)).toFixed(1)}`);
    const base = s.map((p, i) => `${x(i).toFixed(1)},${y(f0(p)).toFixed(1)}`).reverse();
    return [...topo, ...base].join(' ');
  };
  const verde = camada(() => 0, (p) => p.covered);
  const ambar = camada((p) => p.covered, (p) => p.covered + p.atencao);
  const verm = camada((p) => p.covered + p.atencao, (p) => p.accounts);
  const metaPts = s.map((p, i) => `${x(i).toFixed(1)},${y(p.accounts * meta).toFixed(1)}`).join(' ');
  const i = sel ?? s.length - 1;
  const p = s[i];
  const pct = p.accounts ? Math.round((100 * p.covered) / p.accounts) : 0;

  return (
    <div>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 6, fontFamily: font }}>
        <div style={{ fontSize: 12, color: C.txM }}>Semana até <strong style={{ color: C.txt }}>{fCurta(p.week_end)}</strong></div>
        <div style={{ fontSize: 12, color: C.grn }}>{p.covered} em dia · {pct}%</div>
        <div style={{ fontSize: 12, color: C.amb }}>{p.atencao} atenção</div>
        <div style={{ fontSize: 12, color: C.cor }}>{p.cooling} esfriando</div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'pan-y' }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const mx = ((e.clientX - r.left) / r.width) * W;
          let best = 0; let dist = Infinity;
          s.forEach((_, k) => { const d = Math.abs(x(k) - mx); if (d < dist) { dist = d; best = k; } });
          setSel(best);
        }}
        onPointerLeave={() => setSel(null)}
      >
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(maxN * f)} y2={y(maxN * f)} stroke={C.brd} strokeWidth=".6" />
            <text x={pad.l - 5} y={y(maxN * f)} textAnchor="end" dominantBaseline="middle" fill={C.txL} fontSize="9.5" fontFamily={font}>{Math.round(maxN * f)}</text>
          </g>
        ))}
        <polygon points={verde} fill={C.grn} fillOpacity=".55" />
        <polygon points={ambar} fill={C.amb} fillOpacity=".6" />
        <polygon points={verm} fill={C.cor} fillOpacity=".65" />
        <polyline points={s.map((q, k) => `${x(k)},${y(q.covered)}`).join(' ')} fill="none" stroke={C.grn} strokeWidth="1.6" />
        <polyline points={metaPts} fill="none" stroke={C.txt} strokeWidth="1.2" strokeDasharray="4 3" opacity=".8" />
        <line x1={x(i)} x2={x(i)} y1={pad.t} y2={pad.t + h} stroke={C.txt} strokeWidth=".8" opacity=".6" />
        <circle cx={x(i)} cy={y(p.covered)} r="3.5" fill={C.grn} stroke={C.bg} strokeWidth="1.5" />
        {s.map((q, k) => (k % 2 === (s.length - 1) % 2 ? (
          <text key={k} x={x(k)} y={H - 6} textAnchor="middle" fill={k === i ? C.txt : C.txL} fontSize="9.5" fontFamily={font}>{fCurta(q.week_end)}</text>
        ) : null))}
      </svg>
      <Legenda itens={[[C.grn, 'Em dia (contato em 30 dias)'], [C.amb, 'Atenção (30 a 60 dias)'], [C.cor, 'Esfriando (60+ dias)'], [C.txt, `Meta ${Math.round(meta * 100)}%`, 'linha']]} />
    </div>
  );
}

// Calendário de compra: uma faixa por cultura, meses de jan a dez, a janela
// em dourado e a linha do mês atual. À direita, quantas contas da carteira
// têm a cultura e quantas estão paradas.
const MESES = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
export function CalendarioJanelas({ linhas, mesAtual }) {
  const colNome = 86, colConta = 60;
  return (
    <div style={{ fontFamily: font }}>
      <div style={{ display: 'grid', gridTemplateColumns: `${colNome}px repeat(12, minmax(0, 1fr)) ${colConta}px`, alignItems: 'center', rowGap: 8, columnGap: 2 }}>
        <div />
        {MESES.map((m, k) => (
          <div key={k} style={{ fontSize: 9.5, textAlign: 'center', color: k + 1 === mesAtual ? C.gold : C.txL, fontWeight: k + 1 === mesAtual ? 700 : 500 }}>{m}</div>
        ))}
        <div />
        {linhas.map((l) => (
          <React.Fragment key={l.chave}>
            <div style={{ fontSize: 11.5, color: l.aberta ? C.txt : C.txM, fontWeight: l.aberta ? 700 : 500, lineHeight: 1.2 }}>{l.nome}</div>
            {MESES.map((_, k) => {
              const mes = k + 1;
              const dentro = l.meses.includes(mes);
              const atual = mes === mesAtual;
              return (
                <div key={k} style={{ height: 16, position: 'relative', borderRadius: 3, background: dentro ? (l.aberta ? C.gold : `${C.gold}55`) : C.w06, outline: atual ? `1.5px solid ${C.txt}` : 'none', outlineOffset: -1 }} />
              );
            })}
            <div style={{ textAlign: 'right', fontSize: 11, lineHeight: 1.2 }}>
              <div style={{ color: C.txt, fontWeight: 700 }}>{l.contas} {l.contas === 1 ? 'conta' : 'contas'}</div>
              {l.paradas > 0
                ? <div style={{ color: C.cor, fontWeight: 600 }}>{l.paradas} parada{l.paradas > 1 ? 's' : ''}</div>
                : <div style={{ color: C.txL }}>{l.contas ? 'em dia' : '—'}</div>}
            </div>
          </React.Fragment>
        ))}
      </div>
      <Legenda itens={[[C.gold, 'Janela aberta agora'], [`${C.gold}55`, 'Janela em outro mês'], [C.txt, 'Mês atual (contorno)']]} />
    </div>
  );
}

// Mapa de calor do ritmo: uma linha por pessoa, uma coluna por semana (as
// últimas 8), como o aviso que cada pessoa aceitou promete. O dia a dia
// aparece só para a equipe somada, numa faixa embaixo, e só com 3 pessoas
// ou mais (o banco já não devolve a equipe por dia abaixo disso).
const tomCalor = (n, maxN) => {
  if (!n) return C.w06;
  const f = Math.min(1, n / Math.max(3, maxN * 0.7));
  const a = Math.round(55 + 200 * f).toString(16).padStart(2, '0');
  return `${C.gold}${a}`;
};

export function MapaCalor({ pessoas, semanas, contagem, equipeDias, onOpen }) {
  const maxN = Math.max(1, ...Object.values(contagem));
  const maxDia = Math.max(1, ...(equipeDias || []).map((d) => d.n));
  return (
    <div style={{ fontFamily: font }}>
      <div style={{ display: 'grid', gridTemplateColumns: `minmax(0, 92px) repeat(${semanas.length}, minmax(0, 1fr)) 34px`, gap: 3, alignItems: 'center' }}>
        <div />
        {semanas.map((w, k) => (
          <div key={w} style={{ fontSize: 9, color: k === semanas.length - 1 ? C.txt : C.txL, textAlign: 'center', whiteSpace: 'nowrap' }}>{k % 2 === (semanas.length - 1) % 2 ? fCurta(w) : ''}</div>
        ))}
        <div style={{ fontSize: 9, color: C.txL, textAlign: 'right' }}>semanas</div>
        {pessoas.map((p) => {
          const ativas = semanas.filter((w) => contagem[`${p.member_id}|${w}`]).length;
          const parou = semanas.slice(-2).every((w) => !contagem[`${p.member_id}|${w}`]);
          return (
            <React.Fragment key={p.member_id}>
              <button onClick={() => onOpen?.(p)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', padding: 0, cursor: onOpen ? 'pointer' : 'default', minWidth: 0 }}>
                <Avatar nome={p.first_name} tamanho={20} />
                <span style={{ fontSize: 12, color: parou ? C.cor : C.txM, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{p.first_name}</span>
              </button>
              {semanas.map((w) => {
                const n = contagem[`${p.member_id}|${w}`] || 0;
                return (
                  <div
                    key={w}
                    title={`${p.first_name} · semana até ${fCurta(w)}: ${n} registro${n === 1 ? '' : 's'}`}
                    style={{ height: 22, borderRadius: 4, background: tomCalor(n, maxN), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: n ? C.bg : 'transparent' }}
                  >{n || ''}</div>
                );
              })}
              <div style={{ fontSize: 11, fontWeight: 700, textAlign: 'right', color: ativas >= semanas.length - 1 ? C.grn : ativas >= semanas.length / 2 ? C.txM : C.cor }}>{ativas}/{semanas.length}</div>
            </React.Fragment>
          );
        })}
      </div>
      {equipeDias && equipeDias.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 11, color: C.txM, marginBottom: 6 }}>Equipe somada, dia a dia nos últimos 28 dias</div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${equipeDias.length}, minmax(0, 1fr))`, gap: 2, alignItems: 'end', height: 40 }}>
            {equipeDias.map((d) => (
              <div key={d.iso} title={`${fCurta(d.iso)}: ${d.n} registro${d.n === 1 ? '' : 's'} da equipe`} style={{ height: `${Math.max(6, (100 * d.n) / maxDia)}%`, borderRadius: 2, background: d.n ? C.gold : C.w06, opacity: d.n ? 0.5 + 0.5 * (d.n / maxDia) : 1 }} />
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: C.txL, marginTop: 4 }}>
            <span>{fCurta(equipeDias[0].iso)}</span><span>hoje</span>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10, fontSize: 11, color: C.txM }}>
        <span>menos</span>
        {[0, 1, 2, 4, 6].map((n) => <span key={n} style={{ width: 12, height: 12, borderRadius: 3, background: tomCalor(n, maxN) }} />)}
        <span>mais registros na semana</span>
      </div>
    </div>
  );
}
