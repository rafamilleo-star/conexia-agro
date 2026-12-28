import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Brain, CheckCircle2, Menu, MessageCircle, Network, X } from 'lucide-react';
import logo from '../assets/brand/conexia_logo_texto-dourado_fundo-transparente.webp';
import './ConexiaMarketing.css';

// Landing pública da CONÉXIA, dez/2026: "influência sem autoridade".
// Sem telas fictícias nem conversas ilustrativas. Todo texto de perfil abaixo
// é o mesmo que o app entrega (PROFILES em src/App.jsx).

// Liga a menção à Danna no WhatsApp na página inteira.
// Deixe false até testar que o canal oficial da Meta está respondendo.
const WHATSAPP_NA_LANDING = false;

const ROLES = [
  { title: 'Agrônomo de revenda e cooperativa', line: 'A recomendação é sua. A decisão é do produtor.' },
  { title: 'Consultor independente', line: 'Ninguém assina contrato com a sua confiança. Você renova a cada safra.' },
  { title: 'Representante técnico de vendas', line: 'A carteira acompanha quem confia em você, não o mapa da empresa.' },
  { title: 'Pesquisador', line: 'O dado está certo. Falta o mercado ouvir.' },
  { title: 'Gerente de território', line: 'O time, a revenda e o parceiro não são seus. O resultado é.' },
];

const PROFILES = [
  { name: 'O Estrategista', tagline: 'Você joga xadrez relacional.' },
  { name: 'O Influenciador', tagline: 'Onde você está, as coisas acontecem.' },
  { name: 'O Conector', tagline: 'Você tece redes vivas.' },
  { name: 'O Técnico Invisível', tagline: 'Competente demais para ser ignorado. Mas é o que acontece.' },
  { name: 'O Relacional Intuitivo', tagline: 'Você sente as pessoas. Falta transformar em sistema.' },
  { name: 'O Ativador Intermitente', tagline: 'Quando ativa, é poderoso. O problema é que nem sempre ativa.' },
  { name: 'O Construtor de Confiança', tagline: 'Você constrói devagar, mas o que constrói não cai.' },
  { name: 'O Explorador de Rede', tagline: 'Você está no começo. E isso é vantagem.' },
];

const EXEMPLO = {
  name: 'O Técnico Invisível',
  desc: 'Competência inquestionável. Mas a sua rede não sabe, porque você não aparece. Confiança alta, presença baixa.',
  strengths: ['Competência reconhecida por quem convive', 'Autenticidade', 'Relações profundas'],
  risks: ['Invisibilidade profissional', 'Perde oportunidades'],
  actions: ['Participe de 1 evento do setor nos próximos 30 dias.', 'Publique 1 conteúdo técnico no LinkedIn esta semana.', 'Peça a 3 pessoas: me indica para uma conversa importante.'],
};

const DIMENSOES = ['Intenção estratégica', 'Escuta relacional', 'Presença de mercado', 'Reciprocidade ativa', 'Ritual de consistência', 'Confiança autêntica'];

const SEMANAS = [
  ['01', 'Mapear', 'Quem decide o seu resultado e onde cada relação está hoje.'],
  ['02', 'Reativar', 'As relações que pararam no meio do caminho.'],
  ['03', 'Gerar valor', 'Dar antes de pedir, com algo que a pessoa usa.'],
  ['04', 'Criar consistência', 'Uma rotina que continua quando a safra aperta.'],
];

const GRATIS = [
  'Diagnóstico completo e o seu perfil relacional',
  'As três primeiras ações do seu perfil',
  'Semana 1 do plano',
  'Até 5 pessoas na sua rede',
  ...(WHATSAPP_NA_LANDING ? ['Danna no WhatsApp: 10 dias de teste'] : []),
];

const PRO = [
  'Semanas 2 a 4 do plano',
  'Pessoas ilimitadas na sua rede',
  'Relatório completo do seu perfil em PDF',
  'Briefing antes de cada contato importante',
  'Metas de 90 dias para o seu perfil',
  ...(WHATSAPP_NA_LANDING ? ['Danna no WhatsApp, sem limite'] : []),
];

const NODES = [
  ['O produtor', 160, 38], ['A revenda', 272, 98], ['A cooperativa', 272, 222],
  ['O consultor', 160, 282], ['A pesquisa', 48, 222], ['O time de campo', 48, 98],
];

function Roda() {
  return (
    <figure className="cx-roda">
      <svg viewBox="0 0 320 320" role="img" aria-label="Você no centro, cercado por produtor, revenda, cooperativa, consultor, pesquisa e time de campo">
        <circle cx="160" cy="160" r="122" fill="none" stroke="#5c4a2c" strokeDasharray="2 7" />
        <circle cx="160" cy="160" r="72" fill="none" stroke="#3d3322" strokeDasharray="2 6" />
        {NODES.map(([, x, y]) => <line key={`l${x}${y}`} x1="160" y1="160" x2={x} y2={y} stroke="#c9a84c" strokeOpacity=".28" strokeDasharray="3 5" />)}
        {NODES.map(([label, x, y]) => (
          <g key={label}>
            <circle cx={x} cy={y} r="7" fill="#b89a57" stroke="#1d1912" strokeWidth="3" />
            <text x={x} y={y + (y > 160 ? 24 : -15)} textAnchor="middle" fill="#d9ccb3" fontSize="11.5" fontFamily="DM Sans, Arial, sans-serif">{label}</text>
          </g>
        ))}
        <circle cx="160" cy="160" r="30" fill="#c9a84c" fillOpacity=".16" />
        <circle cx="160" cy="160" r="17" fill="#e6c879" />
        <text x="160" y="164" textAnchor="middle" fill="#17120a" fontSize="11" fontWeight="800" fontFamily="DM Sans, Arial, sans-serif">Você</text>
      </svg>
      <figcaption>Nenhum deles responde a você. <em>Todos decidem o seu resultado.</em></figcaption>
    </figure>
  );
}

export default function ConexiaMarketing({ onSignup, onLogin }) {
  // Links das páginas de conteúdo e dos anúncios (/?comecar=1) abrem direto na primeira pergunta do diagnóstico.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('comecar') === '1') onSignup();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [menuOpen, setMenuOpen] = useState(false);
  const jump = (id) => { setMenuOpen(false); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const nav = [['como-funciona', 'Como funciona'], ['perfis', 'Os 8 perfis'], ['planos', 'Planos'], ['quem-criou', 'Quem criou']];

  return <div className="cx-public">
    <a className="cx-skip" href="#inicio">Ir para o conteúdo</a>

    <header className="cx-header">
      <a href="#inicio" aria-label="CONÉXIA, início"><img src={logo} alt="CONÉXIA" /></a>
      <nav className={menuOpen ? 'cx-nav cx-nav-open' : 'cx-nav'} aria-label="Navegação principal">
        {nav.map(([id, label]) => <a key={id} href={`#${id}`} onClick={() => setMenuOpen(false)}>{label}</a>)}
        <button type="button" onClick={onLogin}>Entrar</button>
      </nav>
      <div className="cx-head-actions">
        <button className="cx-btn cx-btn-compact" onClick={onSignup}>Começar <ArrowRight size={16} /></button>
        <button className="cx-menu-toggle" onClick={() => setMenuOpen(x => !x)} aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'} aria-expanded={menuOpen}>{menuOpen ? <X /> : <Menu />}</button>
      </div>
    </header>

    <main id="inicio">
      <section className="cx-hero">
        <div className="cx-container cx-hero-layout">
          <div className="cx-hero-copy">
            <div className="cx-eyebrow"><span className="cx-gold-dot" /> INFLUÊNCIA SEM AUTORIDADE</div>
            <h1>No campo, quase ninguém responde a você. <em>E o seu resultado depende de todos eles.</em></h1>
            <p>A CONÉXIA é inteligência relacional para quem precisa influenciar sem autoridade. Descubra como você constrói confiança, pratique com um plano de 4 semanas e {WHATSAPP_NA_LANDING ? 'conte com uma assistente no WhatsApp que lembra de cada conversa por você.' : 'guarde a memória de cada relação para nunca recomeçar do zero.'}</p>
            <div className="cx-actions">
              <button className="cx-btn" onClick={onSignup}>Descobrir meu perfil relacional <ArrowRight size={17} /></button>
              <button className="cx-btn cx-btn-ghost" onClick={() => jump('como-funciona')}>Ver como funciona <ArrowUpRight size={17} /></button>
            </div>
            <p className="cx-micro">Grátis. 12 perguntas, menos de 10 minutos. Você vê o seu perfil antes de criar conta.</p>
          </div>
          <div className="cx-hero-visual"><Roda /></div>
        </div>
      </section>

      <section className="cx-why" aria-labelledby="cx-why-title">
        <div className="cx-container cx-narrow">
          <div className="cx-eyebrow">POR QUE A CONÉXIA EXISTE</div>
          <h2 id="cx-why-title">No agro, quase nada se decide <em>por hierarquia.</em></h2>
          <p>O agrônomo não manda no produtor. O consultor não manda na revenda. O técnico não manda na cooperativa. O que move cada decisão é confiança acumulada, uma conversa de cada vez. E quase sempre é isso que separa quem é ouvido de quem é só mais um.</p>
          <p className="cx-why-turn">A CONÉXIA transforma esse saber invisível em método.</p>
          <div className="cx-trio">
            <div><strong>Descobrir</strong><span>O seu jeito de influenciar, entre 8 perfis relacionais.</span></div>
            <div><strong>Praticar</strong><span>Um plano de 4 semanas para agir com intenção.</span></div>
            <div><strong>Lembrar</strong><span>A memória de cada relação, para nunca recomeçar do zero.</span></div>
          </div>
        </div>
      </section>

      <section className="cx-who" id="para-quem">
        <div className="cx-container">
          <div className="cx-eyebrow">PARA QUEM É</div>
          <h2>Para quem trabalha no meio <em>de gente que decide.</em></h2>
          <p className="cx-lead">Se o seu resultado depende de pessoas que não respondem a você, a CONÉXIA foi feita para o seu dia.</p>
          <div className="cx-roles">
            {ROLES.map(r => <div className="cx-role" key={r.title}><strong>{r.title}</strong><span>{r.line}</span></div>)}
          </div>
          <p className="cx-note">O agro é o primeiro território, não a cerca. A mesma lógica vale para qualquer pessoa cujo trabalho depende de quem não responde a ela.</p>
        </div>
      </section>

      <section className="cx-how" id="como-funciona">
        <div className="cx-container">
          <div className="cx-eyebrow">COMO FUNCIONA</div>
          <h2>Três passos. <em>Nenhum depende de cargo.</em></h2>
          <div className="cx-steps">
            <article className="cx-step">
              <span className="cx-step-num">01</span>
              <h3>Descubra o seu perfil</h3>
              <p>12 perguntas sobre seis dimensões da forma como você se relaciona. Em menos de 10 minutos, você recebe o seu perfil entre 8 perfis relacionais, com forças, riscos e três ações para começar.</p>
              <div className="cx-tags">{DIMENSOES.map(d => <span key={d}>{d}</span>)}</div>
              <small className="cx-free">Grátis</small>
            </article>
            <article className="cx-step">
              <span className="cx-step-num">02</span>
              <h3>Pratique por 4 semanas</h3>
              <p>O seu perfil vira um plano. Uma semana de cada vez, com ações pequenas e concretas.</p>
              <ol className="cx-weeks">{SEMANAS.map(([n, t, d]) => <li key={n}><b>{n}</b><div><strong>{t}</strong><span>{d}</span></div></li>)}</ol>
              <small className="cx-free">A semana 1 é grátis</small>
            </article>
            <article className="cx-step">
              <span className="cx-step-num">03</span>
              <h3>Nunca recomece do zero</h3>
              <p>Cada pessoa, cada conversa e cada combinado ficam registrados. Antes do próximo encontro, você sabe onde parou e o que ficou pendente.</p>
              {WHATSAPP_NA_LANDING && <p className="cx-step-extra"><MessageCircle size={16} /> No PRO, a Danna, sua assistente no WhatsApp, recebe áudio, texto e print e lembra por você.</p>}
              <div className="cx-step-icons"><span><Network size={16} /> Sua rede</span><span><Brain size={16} /> Briefing antes do contato</span></div>
            </article>
          </div>
        </div>
      </section>

      <section className="cx-profiles" id="perfis">
        <div className="cx-container">
          <div className="cx-eyebrow">OS 8 PERFIS RELACIONAIS</div>
          <h2>Oito jeitos de construir confiança. <em>Qual é o seu?</em></h2>
          <p className="cx-lead">Nenhum perfil é melhor que outro. Cada um tem uma força que já funciona e um risco que custa caro quando ninguém aponta.</p>
          <div className="cx-profile-grid">
            {PROFILES.map((p, i) => <div className={`cx-profile ${p.name === EXEMPLO.name ? 'cx-profile-on' : ''}`} key={p.name}><b>{String(i + 1).padStart(2, '0')}</b><strong>{p.name}</strong><span>{p.tagline}</span></div>)}
          </div>

          <div className="cx-sample">
            <div className="cx-sample-head">
              <div className="cx-eyebrow">UM PERFIL POR DENTRO</div>
              <h3>{EXEMPLO.name}</h3>
              <p>{EXEMPLO.desc}</p>
              <small>Este é o texto que a CONÉXIA entrega a quem recebe esse perfil.</small>
            </div>
            <div className="cx-sample-cols">
              <div><span>Forças</span><ul>{EXEMPLO.strengths.map(s => <li key={s}>{s}</li>)}</ul></div>
              <div><span>Riscos</span><ul>{EXEMPLO.risks.map(s => <li key={s}>{s}</li>)}</ul></div>
              <div><span>Primeiras ações</span><ul>{EXEMPLO.actions.map(s => <li key={s}>{s}</li>)}</ul></div>
            </div>
          </div>
          <div className="cx-center"><button className="cx-btn" onClick={onSignup}>Descobrir o meu <ArrowRight size={17} /></button></div>
        </div>
      </section>

      <section className="cx-plans" id="planos">
        <div className="cx-container">
          <div className="cx-eyebrow">GRÁTIS E PRO</div>
          <h2>Comece grátis. <em>Continue quando fizer sentido.</em></h2>
          <p className="cx-lead">O PRO não é mais ferramenta. É a continuação do seu perfil: as semanas 2 a 4 do plano e tudo o que ajuda você a praticar.</p>
          <div className="cx-plan-grid">
            <div className="cx-plan">
              <span className="cx-plan-name">Grátis</span>
              <div className="cx-price">R$ 0</div>
              <ul>{GRATIS.map(f => <li key={f}><CheckCircle2 size={15} />{f}</li>)}</ul>
              <button className="cx-btn cx-btn-ghost" onClick={onSignup}>Descobrir meu perfil</button>
            </div>
            <div className="cx-plan cx-plan-pro">
              <span className="cx-plan-name">PRO</span>
              <div className="cx-price">R$ 39,90<small>/mês</small></div>
              <div className="cx-price-alt">ou R$ 399 por ano</div>
              <ul>{PRO.map(f => <li key={f}><CheckCircle2 size={15} />{f}</li>)}</ul>
              <button className="cx-btn" onClick={onSignup}>Começar pelo diagnóstico</button>
            </div>
          </div>
        </div>
      </section>

      <section className="cx-founder" id="quem-criou">
        <div className="cx-container cx-founder-grid">
          <div>
            <div className="cx-eyebrow">QUEM CRIOU</div>
            <h2>Nasceu no campo, <em>antes de virar produto.</em></h2>
          </div>
          <div>
            <p>A CONÉXIA nasceu do livro <strong>"Networking, além do cafezinho"</strong>, de Rafael Milléo. Engenheiro agrônomo com MBA em marketing, ele passou a carreira entre o campo e o mercado e liderou equipes de agrônomos que viviam o mesmo desafio: ser ouvido por quem não precisava ouvir.</p>
            <p>O diagnóstico, os 8 perfis e o plano de 4 semanas organizam o que funciona nesse dia a dia. Não substituem confiança, interesse ou reciprocidade. Ajudam você a praticar com mais clareza.</p>
          </div>
        </div>
      </section>

      <section className="cx-content-section" id="conteudos">
        <div className="cx-container">
          <div className="cx-eyebrow">PARA LER COM CALMA</div>
          <h2>Conteúdos sobre <em>influência e relações.</em></h2>
          <div className="cx-content-grid">
            <a href="/perguntas-sobre-networking.html"><Network size={26} /><h3>Perguntas sobre networking</h3><p>As dúvidas mais comuns, com respostas diretas.</p><span>Ler <ArrowUpRight size={15} /></span></a>
            <a href="/perfis-relacionais.html"><Brain size={26} /><h3>Os 8 perfis relacionais</h3><p>Como cada perfil constrói confiança.</p><span>Ler <ArrowUpRight size={15} /></span></a>
            <a href="/inteligencia-relacional.html"><Brain size={26} /><h3>O que é inteligência relacional?</h3><p>O conceito e como ele aparece na carreira.</p><span>Ler <ArrowUpRight size={15} /></span></a>
            <a href="/networking-profissional.html"><Network size={26} /><h3>Como melhorar o seu networking</h3><p>Um caminho prático para relações profissionais.</p><span>Ler <ArrowUpRight size={15} /></span></a>
            <a href="/networking-no-agro.html"><Network size={26} /><h3>Networking no agro</h3><p>Como ser ouvido por produtor, revenda e cooperativa.</p><span>Ler <ArrowUpRight size={15} /></span></a>
            <a href="/influencia-sem-autoridade.html"><Brain size={26} /><h3>Influência sem autoridade</h3><p>Como influenciar sem ser o chefe.</p><span>Ler <ArrowUpRight size={15} /></span></a>
            <a href="/aplicativo-de-networking.html"><Network size={26} /><h3>Aplicativo de networking</h3><p>Como escolher o certo para o seu objetivo.</p><span>Ler <ArrowUpRight size={15} /></span></a>
            {WHATSAPP_NA_LANDING && <a href="/assistente-networking-whatsapp.html"><MessageCircle size={26} /><h3>Networking pelo WhatsApp</h3><p>Texto, áudio, print e histórico a favor das suas relações.</p><span>Ler <ArrowUpRight size={15} /></span></a>}
          </div>
        </div>
      </section>

      <section className="cx-closing">
        <div className="cx-container">
          <div className="cx-eyebrow">SEU PRÓXIMO MOVIMENTO</div>
          <h2>Influência não vem do cargo.<br /><em>Vem de quem é lembrado.</em></h2>
          <p>12 perguntas. Menos de 10 minutos. Um retrato honesto de como você constrói confiança.</p>
          <button className="cx-btn" onClick={onSignup}>Descobrir meu perfil relacional <ArrowRight size={17} /></button>
          <button className="cx-btn cx-btn-ghost" onClick={onLogin}>Já tenho conta</button>
        </div>
      </section>
    </main>

    <footer className="cx-footer">
      <div className="cx-container">
        <img src={logo} alt="CONÉXIA" />
        <span>© {new Date().getFullYear()} CONÉXIA · Influência sem autoridade</span>
        <div><a href="#como-funciona">Como funciona</a><a href="#perfis">Os 8 perfis</a><a href="#conteudos">Conteúdos</a></div>
      </div>
    </footer>
  </div>;
}
