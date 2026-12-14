import React, { useEffect, useState } from 'react';
import { supabase } from '../utils/supabase';

// Cadastros por origem (Google Ads, busca orgânica, outros sites, direto),
// por palavra-chave do anúncio e por primeira página, e custo por cadastro do Google Ads.
// Os dados vêm de /api/signup-attribution (somente admin).

const gold = '#C9A84C';
const muted = '#A6A29A';
const surface = '#17171B';
const border = '1px solid rgba(201,168,76,.24)';
const font = "'DM Sans',sans-serif";

const numero = n => new Intl.NumberFormat('pt-BR').format(Number(n) || 0);
const reais = n => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(n) || 0);
const nomeMes = m => {
  const [a, b] = String(m || '').split('-').map(Number);
  if (!a || !b) return m || '';
  return new Date(Date.UTC(a, b - 1, 15)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};

async function token() {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) throw new Error('Sessão expirada. Entre novamente.');
  return data.session.access_token;
}

function Kpi({ label, value, hint }) {
  return (
    <div style={{ background: surface, border, borderRadius: 13, padding: '18px 16px', minWidth: 0 }}>
      <div style={{ color: muted, fontSize: 12, marginBottom: 9 }}>{label}</div>
      <strong style={{ color: gold, fontSize: 'clamp(22px,3vw,30px)' }}>{value}</strong>
      {hint && <div style={{ color: muted, fontSize: 11, marginTop: 8 }}>{hint}</div>}
    </div>
  );
}

function Lista({ title, rows, campo, vazio }) {
  return (
    <div style={{ background: surface, border, borderRadius: 14, padding: 18, minWidth: 0 }}>
      <h4 style={{ color: '#F2ECE0', margin: '0 0 15px', fontSize: 16 }}>{title}</h4>
      {!rows.length ? (
        <p style={{ color: muted, fontSize: 13, margin: 0 }}>{vazio}</p>
      ) : rows.slice(0, 15).map((r, i) => (
        <div key={i} style={{
          borderBottom: '1px solid #353028', padding: '10px 0', display: 'flex',
          justifyContent: 'space-between', alignItems: 'start', gap: 12
        }}>
          <span style={{ color: '#E7E1D5', fontSize: 12, overflowWrap: 'anywhere', minWidth: 0 }}>{r[campo] || '—'}</span>
          <span style={{ color: gold, fontSize: 12, whiteSpace: 'nowrap' }}>
            {numero(r.cadastros)} {r.cadastros === 1 ? 'cadastro' : 'cadastros'}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function SignupAttributionPanel() {
  const [mes, setMes] = useState('');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [gasto, setGasto] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');

  async function carregar(m) {
    setBusy(true); setError(''); setAviso('');
    try {
      const t = await token();
      const r = await fetch('/api/signup-attribution' + (m ? '?mes=' + encodeURIComponent(m) : ''), {
        cache: 'no-store', headers: { Authorization: 'Bearer ' + t }
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || 'Falha na consulta');
      setData(result);
      setMes(result.mes);
      setGasto(result.gastoGoogleAds === null || result.gastoGoogleAds === undefined ? '' : String(result.gastoGoogleAds).replace('.', ','));
    } catch (e) {
      setError(e.message || 'Falha ao carregar.');
    } finally {
      setBusy(false);
    }
  }

  async function salvarGasto() {
    setSalvando(true); setError(''); setAviso('');
    try {
      const t = await token();
      const r = await fetch('/api/signup-attribution', {
        method: 'POST', cache: 'no-store',
        headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mes, valor: gasto })
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || 'Não consegui salvar o gasto.');
      await carregar(mes);
      setAviso('Gasto de ' + nomeMes(mes) + ' salvo: ' + reais(result.valor) + '.');
    } catch (e) {
      setError(e.message || 'Não consegui salvar o gasto.');
    } finally {
      setSalvando(false);
    }
  }

  useEffect(() => { carregar(''); }, []);

  const meses = data?.meses?.length ? data.meses : (mes ? [mes] : []);
  const desde = data?.primeiraMarcacao
    ? new Date(data.primeiraMarcacao).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    : null;

  return (
    <section style={{ marginTop: 35, paddingTop: 25, borderTop: border, color: '#EDE9E0', fontFamily: font }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 18 }}>
        <div>
          <div style={{ fontSize: 11, color: gold, fontWeight: 700, letterSpacing: '.12em' }}>AQUISIÇÃO</div>
          <h3 style={{ fontSize: 23, margin: '7px 0', fontFamily: "'Cormorant Garamond',serif" }}>Origem dos cadastros</h3>
          <p style={{ fontSize: 12, color: muted, margin: 0 }}>
            De onde veio cada pessoa que criou conta, e quanto custou cada cadastro do Google Ads
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={mes}
            onChange={e => carregar(e.target.value)}
            disabled={busy}
            aria-label="Mês"
            style={{ background: surface, color: '#EDE9E0', border, borderRadius: 9, padding: '11px 12px', fontFamily: font }}
          >
            {meses.map(m => <option key={m} value={m}>{nomeMes(m)}</option>)}
          </select>
          <button
            type="button" onClick={() => carregar(mes)} disabled={busy}
            style={{ background: gold, color: '#101010', border: 0, borderRadius: 9, padding: '12px 17px', fontWeight: 700, cursor: 'pointer' }}
          >{busy ? 'Consultando...' : 'Atualizar'}</button>
        </div>
      </div>

      {error && <p role="alert" style={{ color: '#F1B4A6', border: '1px solid #8B453A', borderRadius: 9, padding: 12, fontSize: 13 }}>{error}</p>}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 16 }}>
            <Kpi label={'Cadastros em ' + nomeMes(data.mes)} value={numero(data.totalCadastros)} />
            <Kpi label="Cadastros do Google Ads" value={numero(data.cadastrosGoogleAds)} />
            <Kpi
              label="Custo por cadastro (Google Ads)"
              value={data.custoPorCadastroGoogleAds === null ? '—' : reais(data.custoPorCadastroGoogleAds)}
              hint={data.gastoGoogleAds === null
                ? 'Informe o gasto do mês abaixo'
                : (data.cadastrosGoogleAds ? null : 'Nenhum cadastro do Google Ads no mês')}
            />
          </div>

          <div style={{ background: surface, border, borderRadius: 14, padding: 16, marginBottom: 16, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="gasto-ads" style={{ fontSize: 13, color: '#E7E1D5' }}>
              Gasto no Google Ads em {nomeMes(data.mes)} (R$)
            </label>
            <input
              id="gasto-ads" inputMode="decimal" value={gasto} placeholder="0,00"
              onChange={e => setGasto(e.target.value)}
              style={{ background: '#0F0F12', color: '#EDE9E0', border, borderRadius: 9, padding: '10px 12px', width: 120, fontFamily: font }}
            />
            <button
              type="button" onClick={salvarGasto} disabled={salvando || gasto.trim() === ''}
              style={{ background: 'transparent', color: gold, border, borderRadius: 9, padding: '10px 14px', fontWeight: 700, cursor: 'pointer' }}
            >{salvando ? 'Salvando...' : 'Salvar gasto'}</button>
            {aviso && <span style={{ fontSize: 12, color: muted }}>{aviso}</span>}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 12 }}>
            <Lista title="Cadastros por origem" rows={data.porCanal || []} campo="canal" vazio="Nenhum cadastro neste mês." />
            <Lista title="Google Ads: cadastros por palavra-chave" rows={data.porPalavra || []} campo="palavra" vazio="Nenhum cadastro do Google Ads neste mês." />
            <Lista title="Cadastros pela primeira página visitada" rows={data.porPagina || []} campo="pagina" vazio="Nenhum cadastro com página registrada neste mês." />
          </div>

          <p style={{ fontSize: 11, color: muted, marginTop: 14, lineHeight: 1.6 }}>
            {desde ? 'A origem passou a ser registrada em ' + desde + '. ' : 'A origem passa a ser registrada a partir dos próximos cadastros. '}
            Cadastros anteriores aparecem como "Sem marcação". Os cliques de cada palavra-chave estão no Google Ads,
            e os cliques orgânicos de cada página estão no painel do Search Console abaixo.
          </p>
        </>
      )}
    </section>
  );
}
