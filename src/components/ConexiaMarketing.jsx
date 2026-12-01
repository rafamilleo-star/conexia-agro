import React, { useState } from 'react';
import {
  ArrowRight, ArrowUpRight, BarChart3, Brain, CalendarDays,
  CheckCircle2, ChevronLeft, ChevronRight, HelpCircle, Layers,
  Menu, Network, Search, ShieldCheck, Sparkles, Target, Users, X,
} from 'lucide-react';
import logo from '../assets/brand/conexia_logo_texto-dourado_fundo-transparente.webp';
import './ConexiaMarketing.css';

const FEATURES = [
  { icon: Brain, title: 'Inteligência relacional', text: 'Entenda seu perfil e transforme conhecimento sobre a rede em decisões conscientes.' },
  { icon: Network, title: 'Sua rede organizada', text: 'Centralize pessoas, contextos e interações sem transformar relacionamentos em uma lista fria.' },
  { icon: Target, title: 'Prioridades com contexto', text: 'Identifique conexões que merecem atenção e prepare seus próximos movimentos.' },
  { icon: CalendarDays, title: 'Consistência no dia a dia', text: 'Registre interações e desenvolva o hábito de cultivar relações ao longo do tempo.' },
];
const SCREENS = [
  {
    id: 'inicio', label: 'Painel inicial', icon: Target, title: 'Seu próximo movimento, com clareza',
    summary: 'A Home reúne a pessoa que merece sua atenção e ações relevantes para o seu momento.',
    steps: ['Confira a conexão prioritária do momento.', 'Leia o contexto e a recomendação.', 'Abra a pessoa ou prepare uma interação.'],
  },
  {
    id: 'teia', label: 'Minha Teia', icon: Network, title: 'Visualize as relações de outro jeito',
    summary: 'A Teia organiza visualmente sua rede para ajudar a compreender os vínculos existentes.',
    steps: ['Explore sua rede de conexões.', 'Observe os agrupamentos e relações.', 'Selecione uma pessoa para conhecer melhor o contexto.'],
  },
  {
    id: 'diagnostico', label: 'Diagnóstico', icon: Brain, title: 'Descubra seu perfil relacional',
    summary: 'Um diagnóstico estruturado ajuda a reconhecer forças e oportunidades de evolução.',
    steps: ['Responda às perguntas do diagnóstico.', 'Explore as dimensões do seu perfil.', 'Use as recomendações para iniciar seu plano.'],
  },
  {
    id: 'agenda', label: 'Agenda e ações', icon: CalendarDays, title: 'Transforme intenção em hábito',
    summary: 'Uma rotina de acompanhamento para manter relações profissionais relevantes e ativas.',
    steps: ['Revise as próximas ações.', 'Planeje um contato com propósito.', 'Registre o que aconteceu e acompanhe a evolução.'],
  },
];
const PROCESS = [
  { n: '01', title: 'Diagnóstico', text: 'Entenda seu perfil e seu momento relacional.' },
  { n: '02', title: 'Rede', text: 'Organize suas pessoas e visualize conexões.' },
  { n: '03', title: 'Ação', text: 'Receba prioridades e prepare conversas relevantes.' },
  { n: '04', title: 'Evolução', text: 'Construa consistência e acompanhe seu desenvolvimento.' },
];

function ScreenPreview({ id }) {
  return (
    <div className="cm-preview" role="img" aria-label={`Demonstração ilustrativa do módulo ${id} do CONÉXIA, sem dados de usuários`}>
      <div className="cm-preview-top"><span className="cm-preview-logo">∞ CONÉXIA</span><span className="cm-preview-top-label">VISÃO DEMONSTRATIVA</span></div>
      <div className="cm-preview-body">
        <aside className="cm-preview-side"><span>◈ Início</span><span>◎ Pessoas</span><span>⌘ Teia</span><span>◷ Agenda</span><span>◇ Diagnóstico</span></aside>
        <div className="cm-preview-main">
          {id === 'inicio' && <>
            <span className="cm-preview-eyebrow">SUA ATENÇÃO HOJE</span>
            <h4>Quem merece sua atenção?</h4>
            <div className="cm-preview-highlight"><Target size={18}/><div><b>Próxima conexão prioritária</b><small>Veja o contexto e prepare seu próximo passo</small></div><ArrowRight size={18}/></div>
            <div className="cm-mini-grid"><div>Minha rede<span>Relacionamentos</span></div><div>Meu plano<span>Próximas ações</span></div></div>
          </>}
          {id === 'teia' && <>
            <span className="cm-preview-eyebrow">MINHA REDE</span><h4>Conexões em perspectiva</h4>
            <div className="cm-web" aria-hidden="true"><svg viewBox="0 0 520 220" preserveAspectRatio="xMidYMid meet"><path d="M260 105 L95 50 M260 105 L435 55 M260 105 L130 170 M260 105 L410 174 M260 105 L265 25 M260 105 L330 192 M95 50 L265 25 M435 55 L410 174 M130 170 L330 192" stroke="#766139" strokeWidth="1.6" opacity=".75"/><circle cx="260" cy="105" r="19" fill="#c9a84c"/><circle cx="95" cy="50" r="12" fill="#b68f43"/><circle cx="435" cy="55" r="13" fill="#aa8439"/><circle cx="130" cy="170" r="13" fill="#6c9b6e"/><circle cx="410" cy="174" r="12" fill="#c9a84c"/><circle cx="265" cy="25" r="11" fill="#916d39"/><circle cx="330" cy="192" r="13" fill="#7c7a65"/></svg></div>
            <small className="cm-screen-hint">Explore a rede e selecione uma conexão</small>
          </>}
          {id === 'diagnostico' && <>
            <span className="cm-preview-eyebrow">PERFIL RELACIONAL</span><h4>Conheça seus pontos fortes</h4>
            <div className="cm-dims">{['Intenção estratégica','Escuta relacional','Presença','Reciprocidade','Consistência','Confiança'].map((label,i)=><div className="cm-dim" key={label}><span>{label}</span><i><b style={{width:`${[64,78,52,70,58,83][i]}%`}}/></i></div>)}</div>
            <small className="cm-screen-hint">Barras ilustrativas; seu diagnóstico será personalizado</small>
          </>}
          {id === 'agenda' && <>
            <span className="cm-preview-eyebrow">ROTINA RELACIONAL</span><h4>Próximos movimentos</h4>
            {['Revisar conexões prioritárias','Preparar uma conversa relevante','Registrar uma interação'].map((t,i)=><div key={t} className="cm-task"><span>{i+1}</span>{t}<CheckCircle2 size={16}/></div>)}
            <small className="cm-screen-hint">Exemplos de ações, não tarefas da sua conta</small>
          </>}
        </div>
      </div>
      <div className="cm-preview-footer">Representação demonstrativa baseada nos módulos do aplicativo. Não é uma captura de dados reais.</div>
    </div>
  );
}

export default function ConexiaMarketing({ onSignup, onLogin, urlKey = '' }) {
  const [active, setActive] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpStep, setHelpStep] = useState(0);
  const [mobileMenu, setMobileMenu] = useState(false);
  const current = SCREENS[active];
  const openScreen = (index) => { setActive(index); setHelpStep(0); };
  const openHelp = () => { setHelpStep(0); setHelpOpen(true); };
  const closeMenu = () => setMobileMenu(false);
  const jump = (id) => { closeMenu(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const nav = [ ['produto','Produto'],['funciona','Como funciona'],['telas','Conheça o app'],['quem-somos','Quem somos'],['conteudos','Conteúdos'] ];
  return <div className="cm-site">
    <a className="cm-skip" href="#produto">Ir para o conteúdo</a>
    <header className="cm-header">
      <a className="cm-brand" href="#inicio" aria-label="CONÉXIA — início" onClick={closeMenu}><img src={logo} alt="CONÉXIA — Inteligência Relacional" /></a>
      <nav aria-label="Navegação principal" className={mobileMenu?'cm-nav cm-nav-open':'cm-nav'}>
        {nav.map(([id,text])=><a href={`#${id}`} key={id} onClick={closeMenu}>{text}</a>)}
        <button type="button" className="cm-nav-login" onClick={()=>{closeMenu(); onLogin?.();}}>Entrar</button>
      </nav>
      <div className="cm-header-actions"><button className="cm-button cm-button-small" onClick={onSignup}>Começar agora <ArrowRight size={15}/></button><button type="button" className="cm-menu" onClick={()=>setMobileMenu(!mobileMenu)} aria-label={mobileMenu?'Fechar menu':'Abrir menu'} aria-expanded={mobileMenu}>{mobileMenu?<X/>:<Menu/>}</button></div>
    </header>

    <main id="inicio">
      <section className="cm-hero cm-section" aria-labelledby="cm-main-title">
        <div className="cm-glow cm-glow-hero" aria-hidden="true"/>
        <div className="cm-wrap cm-hero-grid">
          <div className="cm-hero-text"><span className="cm-kicker"><Sparkles size={15}/> INTELIGÊNCIA RELACIONAL</span>
            <h1 id="cm-main-title">Relacionamentos importantes <em>não podem depender da memória.</em></h1>
            <p>Transforme contatos em conexões cultivadas com estratégia. Descubra seu perfil, entenda sua rede e saiba qual pode ser o próximo movimento.</p>
            <div className="cm-hero-cta"><button className="cm-button" onClick={onSignup}>Começar gratuitamente <ArrowRight size={18}/></button><button className="cm-button cm-outline" onClick={()=>jump('telas')}>Conhecer o aplicativo <ArrowUpRight size={17}/></button></div>
            <div className="cm-hero-notes"><span><CheckCircle2 size={16}/> Diagnóstico relacional</span><span><CheckCircle2 size={16}/> Sua rede com contexto</span><span><CheckCircle2 size={16}/> Próximas ações</span></div>
          </div>
          <div className="cm-hero-visual"><div className="cm-device-glow"/><ScreenPreview id="inicio"/><div className="cm-hero-floating cm-float-left"><Network size={19}/> Sua rede</div><div className="cm-hero-floating cm-float-right"><Brain size={19}/> Inteligência relacional</div></div>
        </div>
      </section>

      <section id="produto" className="cm-section cm-product" aria-labelledby="cm-product-title"><div className="cm-wrap">
        <div className="cm-intro"><span className="cm-kicker">O PRODUTO</span><h2 id="cm-product-title">Não é mais uma lista de contatos. <em>É uma forma de cuidar da sua rede.</em></h2><p>O CONÉXIA reúne diagnóstico, contexto e orientação para transformar networking em uma prática contínua.</p></div>
        <div className="cm-benefits">{FEATURES.map(({icon:Icon,title,text})=><article className="cm-benefit" key={title}><div className="cm-benefit-icon"><Icon size={24}/></div><h3>{title}</h3><p>{text}</p></article>)}</div>
      </div></section>

      <section id="telas" className="cm-section cm-showcase" aria-labelledby="cm-screens-title"><div className="cm-wrap">
        <div className="cm-intro"><span className="cm-kicker">CONHEÇA O CONÉXIA</span><h2 id="cm-screens-title">Veja o aplicativo <em>por dentro.</em></h2><p>Uma demonstração interativa dos módulos existentes, com exemplos ilustrativos e sem expor dados de usuários.</p></div>
        <div className="cm-showcase-tabs" role="tablist" aria-label="Telas do aplicativo">{SCREENS.map((s,i)=><button type="button" key={s.id} id={`cm-tab-${s.id}`} role="tab" aria-selected={active===i} aria-controls="cm-screen-panel" onClick={()=>openScreen(i)} className={active===i?'cm-showcase-tab is-active':'cm-showcase-tab'}><s.icon size={16}/>{s.label}</button>)}</div>
        <div className="cm-showcase-grid"><div id="cm-screen-panel" role="tabpanel" aria-labelledby={`cm-tab-${current.id}`}><ScreenPreview id={current.id}/></div><div className="cm-showcase-copy"><span className="cm-kicker">MÓDULO {String(active+1).padStart(2,'0')} / {String(SCREENS.length).padStart(2,'0')}</span><h3>{current.title}</h3><p>{current.summary}</p><div className="cm-showcase-list">{current.steps.map((step,i)=><div key={step}><span>{String(i+1).padStart(2,'0')}</span>{step}</div>)}</div><div className="cm-showcase-buttons"><button className="cm-button cm-outline" onClick={openHelp}><HelpCircle size={17}/> Entender esta tela</button><button aria-label="Tela anterior" type="button" className="cm-icon-btn" onClick={()=>openScreen((active+SCREENS.length-1)%SCREENS.length)}><ChevronLeft/></button><button aria-label="Próxima tela" type="button" className="cm-icon-btn" onClick={()=>openScreen((active+1)%SCREENS.length)}><ChevronRight/></button></div></div></div>
      </div></section>

      <section id="funciona" className="cm-section cm-how" aria-labelledby="cm-how-title"><div className="cm-wrap"><div className="cm-intro"><span className="cm-kicker">UM CAMINHO POSSÍVEL</span><h2 id="cm-how-title">Como <em>funciona</em></h2><p>Um percurso simples para criar mais clareza sobre seus relacionamentos profissionais.</p></div><div className="cm-steps">{PROCESS.map(s=><article className="cm-step" key={s.n}><strong>{s.n}</strong><h3>{s.title}</h3><p>{s.text}</p></article>)}</div></div></section>

      <section id="ajuda" className="cm-section cm-help" aria-labelledby="cm-help-title"><div className="cm-wrap cm-help-grid"><div><span className="cm-kicker">APRENDA NA PRÁTICA</span><h2 id="cm-help-title">Entenda cada tela, <em>passo a passo.</em></h2><p>Já deixamos a vitrine preparada para uma central de ajuda visual: escolha um módulo, abra a explicação e navegue pelas etapas. No futuro, ela poderá receber capturas reais aprovadas de cada tela.</p><ul><li><CheckCircle2/> Explicações relacionadas a cada módulo</li><li><CheckCircle2/> Orientação em etapas</li><li><CheckCircle2/> Sem dados pessoais na demonstração</li></ul><button className="cm-button" onClick={()=>{setActive(0);openHelp();}}>Experimentar ajuda visual <ArrowRight size={17}/></button></div><div className="cm-help-card"><div className="cm-help-card-head"><HelpCircle size={26}/><span>AJUDA DO CONÉXIA</span></div><h3>Entenda o painel inicial</h3><p>Saiba onde encontrar suas prioridades, compreender o contexto e iniciar suas próximas ações.</p>{SCREENS[0].steps.map((s,i)=><div className="cm-help-preview-row" key={s}><b>{i+1}</b><span>{s}</span></div>)}<div className="cm-help-card-foot">Exemplo da experiência de ajuda visual</div></div></div></section>

      <section id="quem-somos" className="cm-section cm-about" aria-labelledby="cm-about-title"><div className="cm-wrap cm-about-grid"><div><span className="cm-kicker">QUEM SOMOS</span><h2 id="cm-about-title">Tecnologia a serviço de <em>conexões humanas.</em></h2><p>O CONÉXIA é uma iniciativa de inteligência relacional criada para ajudar profissionais a desenvolver relacionamentos com mais contexto, intenção e consistência.</p><p>Não buscamos substituir o contato humano nem transformar cada conversa em uma transação. Queremos apoiar relações profissionais mais relevantes, com a tecnologia trabalhando a favor das pessoas.</p><button className="cm-button cm-outline" onClick={onSignup}>Conheça o CONÉXIA <ArrowRight size={17}/></button></div><div className="cm-manifesto"><div className="cm-manifesto-logo">∞</div><p>“Relacionamentos não são apenas contatos que você tem. São conexões que você escolhe cultivar.”</p><span>CONÉXIA · INTELIGÊNCIA RELACIONAL</span></div></div></section>

      <section id="conteudos" className="cm-section cm-articles" aria-labelledby="cm-articles-title"><div className="cm-wrap"><div className="cm-intro"><span className="cm-kicker">CONTEÚDOS E CONHECIMENTO</span><h2 id="cm-articles-title">Aprofunde sua <em>inteligência relacional.</em></h2><p>Conteúdos públicos para aprender a fortalecer conexões profissionais com estratégia.</p></div><div className="cm-article-grid"><a className="cm-article" href="/inteligencia-relacional.html"><div className="cm-article-art cm-article-art-one"><Brain size={70}/></div><div className="cm-article-body"><span>INTELIGÊNCIA RELACIONAL</span><h3>O que é inteligência relacional e como desenvolver suas conexões?</h3><p>Conceito, exemplos e atitudes práticas para aplicar na carreira.</p><b>Explorar conteúdo <ArrowUpRight size={16}/></b></div></a><a className="cm-article" href="/networking-profissional.html"><div className="cm-article-art cm-article-art-two"><Network size={76}/></div><div className="cm-article-body"><span>NETWORKING PROFISSIONAL</span><h3>Como melhorar seu networking profissional?</h3><p>Um guia prático para cultivar relacionamentos além dos encontros ocasionais.</p><b>Explorar conteúdo <ArrowUpRight size={16}/></b></div></a></div></div></section>

      <section className="cm-section cm-final" aria-labelledby="cm-final-title"><div className="cm-wrap cm-final-inner"><div><span className="cm-kicker">SEU PRÓXIMO MOVIMENTO</span><h2 id="cm-final-title">Sua rede pode ir <em>mais longe.</em></h2><p>Comece entendendo como você constrói e cultiva suas conexões.</p></div><div className="cm-final-actions"><button className="cm-button" onClick={onSignup}>Começar gratuitamente <ArrowRight size={18}/></button><button className="cm-button cm-outline" onClick={onLogin}>Já tenho conta</button></div></div></section>
    </main>

    <footer className="cm-footer"><div className="cm-wrap cm-footer-inner"><img src={logo} alt="CONÉXIA"/><div><a href="#produto">Produto</a><a href="#funciona">Como funciona</a><a href="#quem-somos">Quem somos</a><a href="#conteudos">Conteúdos</a><button onClick={onLogin}>Entrar</button></div><small>© {new Date().getFullYear()} CONÉXIA. Inteligência relacional.</small></div></footer>

    {helpOpen && <div className="cm-modal" role="presentation" onMouseDown={(e)=>{if(e.target===e.currentTarget)setHelpOpen(false)}}><div className="cm-modal-box" role="dialog" aria-modal="true" aria-labelledby="cm-dialog-title"><div className="cm-modal-head"><span><HelpCircle size={18}/> AJUDA VISUAL</span><button type="button" onClick={()=>setHelpOpen(false)} aria-label="Fechar ajuda"><X size={20}/></button></div><div className="cm-modal-grid"><ScreenPreview id={current.id}/><div className="cm-modal-copy"><span className="cm-kicker">{current.label.toUpperCase()}</span><h3 id="cm-dialog-title">{current.title}</h3><p>{current.summary}</p><div className="cm-modal-step"><b>ETAPA {helpStep+1} DE {current.steps.length}</b><p>{current.steps[helpStep]}</p></div><div className="cm-modal-actions"><button className="cm-button cm-outline" type="button" onClick={()=>setHelpStep(Math.max(0,helpStep-1))} disabled={helpStep===0}>Anterior</button><button className="cm-button" type="button" onClick={()=>helpStep===current.steps.length-1?setHelpOpen(false):setHelpStep(helpStep+1)}>{helpStep===current.steps.length-1?'Concluir':'Próxima dica'} <ArrowRight size={16}/></button></div></div></div></div></div>}
  </div>;
}
