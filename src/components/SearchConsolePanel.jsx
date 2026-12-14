import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { supabase } from '../utils/supabase';

const gold = '#C9A84C';
const muted = '#A6A29A';
const surface = '#17171B';
const border = '1px solid rgba(201,168,76,.24)';
const font = "'DM Sans',sans-serif";

const number = n =>
  new Intl.NumberFormat('pt-BR').format(Number(n) || 0);

function Kpi({ label, value }) {
  return (
    <div style={{
      background: surface,
      border,
      borderRadius: 13,
      padding: '18px 16px',
      minWidth: 0
    }}>
      <div style={{
        color: muted,
        fontSize: 12,
        marginBottom: 9
      }}>{label}</div>
      <strong style={{
        color: gold,
        fontSize: 'clamp(22px,3vw,30px)'
      }}>{value}</strong>
    </div>
  );
}

function Ranking({ title, rows }) {
  return (
    <div style={{
      background: surface,
      border,
      borderRadius: 14,
      padding: 18,
      minWidth: 0
    }}>
      <h4 style={{
        color: '#F2ECE0',
        margin: '0 0 15px',
        fontSize: 16
      }}>{title}</h4>
      {!rows.length ? (
        <p style={{ color: muted, fontSize: 13 }}>
          Ainda não há dados disponíveis.
        </p>
      ) : rows.slice(0, 10).map((r, i) => (
        <div key={i} style={{
          borderBottom: '1px solid #353028',
          padding: '10px 0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'start',
          gap: 12
        }}>
          <span style={{
            color: '#E7E1D5',
            fontSize: 12,
            overflowWrap: 'anywhere',
            minWidth: 0
          }}>{r.keys?.[0] || '—'}</span>
          <span style={{
            color: gold,
            fontSize: 12,
            whiteSpace: 'nowrap'
          }}>{number(r.clicks)} cliques</span>
        </div>
      ))}
    </div>
  );
}

export default function SearchConsolePanel() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  async function refresh() {
    setBusy(true);
    setError('');
    try {
      const { data: auth, error: authError } =
        await supabase.auth.getSession();

      if (authError || !auth?.session?.access_token) {
        throw new Error('Sessão expirada. Entre novamente.');
      }

      const response = await fetch(
        '/api/search-console-metrics',
        {
          cache: 'no-store',
          headers: {
            Authorization:
              'Bearer ' + auth.session.access_token
          }
        }
      );

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Falha na consulta');
      }
      setData(result);
    } catch (err) {
      setError(err.message || 'Falha ao carregar.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  const hasData = Boolean(data?.hasData);
  const summary = data?.summary || {};
  const daily = [...(data?.daily || [])]
    .sort((a, b) =>
      String(a.keys?.[0]).localeCompare(
        String(b.keys?.[0])
      )
    )
    .map(row => ({
      date: (row.keys?.[0] || '').slice(5),
      clicks: Number(row.clicks) || 0,
      impressions: Number(row.impressions) || 0
    }));

  return (
    <section style={{
      marginTop: 35,
      paddingTop: 25,
      borderTop: border,
      color: '#EDE9E0',
      fontFamily: font
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 12,
        alignItems: 'center',
        flexWrap: 'wrap',
        marginBottom: 18
      }}>
        <div>
          <div style={{
            fontSize: 11,
            color: gold,
            fontWeight: 700,
            letterSpacing: '.12em'
          }}>AQUISIÇÃO ORGÂNICA</div>
          <h3 style={{
            fontSize: 23,
            margin: '7px 0',
            fontFamily: "'Cormorant Garamond',serif"
          }}>Google Search Console</h3>
          <p style={{
            fontSize: 12,
            color: muted,
            margin: 0
          }}>
            Desempenho do site nas buscas do Google
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={busy}
          style={{
            background: gold,
            color: '#101010',
            border: 0,
            borderRadius: 9,
            padding: '12px 17px',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          {busy ? 'Consultando...' : 'Atualizar dados'}
        </button>
      </div>

      {error && <p role="alert" style={{
        color: '#F1B4A6',
        border: '1px solid #8B453A',
        borderRadius: 9,
        padding: 14
      }}>{error}</p>}

      {busy && !data && <p style={{ color: muted }}>
        Carregando indicadores do Google...
      </p>}

      {data && (
        <>
          <div style={{
            color: muted,
            fontSize: 11,
            marginBottom: 16,
            overflowWrap: 'anywhere'
          }}>
            Propriedade: {data.site} ·
            Período: {data.period?.start} a {data.period?.end}
            {Array.isArray(data.propertyTotals) && data.propertyTotals.length > 1 && (
              <div style={{ marginTop: 4 }}>
                Propriedades lidas: {data.propertyTotals
                  .map(p => `${p.site} (${number(p.impressions)} impressões)`)
                  .join(' · ')}
              </div>
            )}
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fit,minmax(145px,1fr))',
            gap: 12
          }}>
            <Kpi label="Cliques" value={
              hasData ? number(summary.clicks) : '—'
            } />
            <Kpi label="Impressões" value={
              hasData ? number(summary.impressions) : '—'
            } />
            <Kpi label="CTR" value={
              hasData
                ? ((summary.ctr || 0) * 100)
                    .toFixed(2).replace('.', ',') + '%'
                : '—'
            } />
            <Kpi label="Posição média" value={
              hasData && summary.impressions
                ? Number(summary.position)
                    .toFixed(1).replace('.', ',')
                : '—'
            } />
          </div>

          <div style={{
            background: surface,
            border,
            borderRadius: 15,
            padding: 20,
            marginTop: 17
          }}>
            <h4 style={{
              fontSize: 16,
              margin: '0 0 15px'
            }}>Evolução orgânica</h4>

            {!hasData ? (
              <div style={{
                minHeight: 175,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                textAlign: 'center',
                color: muted,
                fontSize: 13,
                lineHeight: 1.6,
                padding: 18
              }}>
                O Google não registrou nenhuma
                impressão do site nesse período.
                O gráfico aparece quando o site
                começar a aparecer nas buscas.
              </div>
            ) : (
              <div style={{ width: '100%', height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={daily}>
                    <CartesianGrid
                      stroke="#393329"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: muted, fontSize: 10 }}
                    />
                    <YAxis
                      tick={{ fill: muted, fontSize: 10 }}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: '#24221E',
                        borderColor: gold,
                        color: '#FFF'
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="impressions"
                      name="Impressões"
                      stroke="#8D8062"
                      fill="#8D8062"
                      fillOpacity={0.14}
                    />
                    <Area
                      type="monotone"
                      dataKey="clicks"
                      name="Cliques"
                      stroke={gold}
                      fill={gold}
                      fillOpacity={0.20}
                      strokeWidth={3}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fit,minmax(260px,1fr))',
            gap: 15,
            marginTop: 17
          }}>
            <Ranking
              title="Pesquisas que geram visitas"
              rows={data.queries || []}
            />
            <Ranking
              title="Páginas encontradas no Google"
              rows={data.pages || []}
            />
          </div>

          <p style={{
            color: muted,
            fontSize: 11,
            marginTop: 14
          }}>
            Dados oficiais do Google Search Console.
            A atualização ocorre ao abrir o painel
            ou selecionar Atualizar dados.
          </p>
        </>
      )}
    </section>
  );
}
