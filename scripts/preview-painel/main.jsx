import React from 'react';
import { createRoot } from 'react-dom/client';
import PainelGestor from '../../src/components/empresa/PainelGestor';
import { C } from '../../src/utils/theme';
import { AGORA, MEMBERS, CONTAS, ATIVIDADE, SERIES } from './fixture';

function App() {
  const [pessoa, setPessoa] = React.useState(null);
  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '18px 12px 40px' }}>
      <div style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 11, color: C.txL, marginBottom: 4, letterSpacing: '.08em', textTransform: 'uppercase' }}>Prévia · AgroVale Insumos (dados fictícios)</div>
      <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 28, color: C.txt, marginBottom: 14 }}>Aba Empresa · painel do gestor</div>
      <PainelGestor contas={CONTAS} members={MEMBERS} activity={ATIVIDADE} series={SERIES} agora={AGORA} onOpenPerson={(m) => setPessoa(m.first_name)} />
      {pessoa && (
        <div onClick={() => setPessoa(null)} style={{ position: 'fixed', left: 12, right: 12, bottom: 16, background: C.sf, border: `1px solid ${C.gL}`, borderRadius: 12, padding: 14, fontFamily: "'DM Sans',sans-serif", fontSize: 13, color: C.txt, textAlign: 'center' }}>
          No app, aqui abre a tela de {pessoa}. Toque para fechar.
        </div>
      )}
      <div style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 11, color: C.txL, marginTop: 10, lineHeight: 1.5 }}>
        Abaixo deste painel, no app, seguem a carteira completa, a lista da equipe por atenção, o foco da semana e o comportamento da equipe, como já estão hoje.
      </div>
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
