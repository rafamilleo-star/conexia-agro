import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowLeft, Brain, CalendarDays, CheckCircle2, ChevronRight, MessageCircle, Mic, Network, RotateCcw, Send, Sparkles, UserPlus, ShieldCheck } from 'lucide-react';
import './ConexiaWhatsAppShowcase.css';

// Casos fictícios, escritos para demonstrar possibilidades existentes no CONÉXIA.
// Não são conversas reais, resultados ao vivo nem comprovantes de execução.
const CASES = [
  {
    id: 'cadastro', number: '01', tab: 'Novo contato', Icon: UserPlus, overline: 'VOCÊ CONHECEU ALGUÉM',
    headline: 'Um encontro não precisa virar só mais um número.',
    description: 'Acabou de conhecer alguém? Conte quem é, onde se conheceram e por que essa pessoa importa.',
    result: 'Novo contato e contexto do primeiro encontro, em um só lugar.',
    messages: [
      { who: 'user', text: 'Conheci a Mariana hoje numa feira. Ela trabalha numa cooperativa. Quero manter contato.' },
      { who: 'bot', text: 'Boa! Posso colocar a Mariana na sua rede. Você tem o telefone dela ou prefere compartilhar o contato por aqui?' },
      { who: 'user', text: 'Vou encaminhar o contato dela.' },
      { who: 'bot', text: 'Recebi os dados. Confirma que é a Mariana da cooperativa que você conheceu hoje?' },
      { who: 'user', text: 'Isso, pode cadastrar.' },
      { who: 'bot', text: 'Perfeito. O primeiro encontro fica registrado como contexto para quando vocês voltarem a conversar.' },
    ],
  },
  {
    id: 'interacao', number: '02', tab: 'Depois da reunião', Icon: CheckCircle2, overline: 'A REUNIÃO ACABOU',
    headline: 'A conversa termina. A história continua.',
    description: 'Uma mensagem rápida depois da reunião já ajuda a guardar o assunto e o que ficou combinado.',
    result: 'Histórico de relacionamento que você consegue recuperar depois.',
    messages: [
      { who: 'user', text: 'Acabei de sair da reunião com o Carlos. Falamos sobre uma possível parceria e ele pediu uma proposta.' },
      { who: 'bot', text: 'Entendi. Quer que eu registre a reunião no histórico do Carlos?' },
      { who: 'user', text: 'Sim. A conversa foi muito boa.' },
      { who: 'bot', text: 'Registro confirmado. E sobre a proposta: quer colocar uma ação na agenda para não esquecer?' },
      { who: 'user', text: 'Quero. Até sexta-feira.' },
      { who: 'bot', text: 'Certo. A ação fica associada ao Carlos, com o prazo que você informou.' },
    ],
  },
  {
    id: 'consulta', number: '03', tab: 'Lembrar de alguém', Icon: Network, overline: 'VOCÊ QUER RETOMAR O CONTATO',
    headline: 'Você lembra da pessoa. O CONÉXIA ajuda a lembrar do resto.',
    description: 'Consulte o que foi registrado sem procurar em anotações, agendas e mensagens antigas.',
    result: 'Menos tempo procurando informações; mais contexto para retomar o contato.',
    messages: [
      { who: 'user', text: 'O que eu conversei com a Mariana da última vez?' },
      { who: 'bot', text: 'Posso consultar as interações que você registrou com a Mariana. Quer um resumo?' },
      { who: 'user', text: 'Sim, e vê se ficou alguma coisa pendente.' },
      { who: 'bot', text: 'Vou conferir o histórico e as próximas ações cadastradas. Se algo não tiver sido registrado, vou deixar isso claro.' },
    ],
  },
  {
    id: 'agenda', number: '04', tab: 'Agenda', Icon: CalendarDays, overline: 'UMA PROMESSA NÃO PODE SER ESQUECIDA',
    headline: 'Combinou? Coloque na agenda antes que o dia passe.',
    description: 'Registre próximos passos e consulte as tarefas associadas às pessoas da sua rede.',
    result: 'Compromissos registrados, com prazo e relação com o contato.',
    messages: [
      { who: 'user', text: 'Preciso ligar para a Ana na próxima terça sobre a visita que combinamos.' },
      { who: 'bot', text: 'Posso colocar essa ação na agenda: ligar para Ana na terça para falar da visita. Confirma?' },
      { who: 'user', text: 'Confirmo.' },
      { who: 'bot', text: 'Pronto. A ação fica cadastrada para acompanhamento.' },
      { who: 'user', text: 'E o que mais tenho pendente nesta semana?' },
      { who: 'bot', text: 'Vou consultar suas próximas ações e organizar a lista por data.' },
    ],
  },
  {
    id: 'preparo', number: '05', tab: 'Antes da conversa', Icon: Brain, overline: 'VOCÊ TEM UM ENCONTRO IMPORTANTE',
    headline: 'Chegue para conversar sabendo onde a história parou.',
    description: 'Peça um briefing com o histórico disponível e ideias para conduzir uma conversa com mais atenção.',
    result: 'Preparação apoiada no contexto de um relacionamento real.',
    pro: true,
    messages: [
      { who: 'user', text: 'Vou encontrar o Carlos amanhã. Me ajuda a preparar a conversa?' },
      { who: 'bot', text: 'Claro. Posso usar o histórico registrado com ele para organizar os pontos importantes. Você quer focar na parceria?' },
      { who: 'user', text: 'Sim, principalmente na proposta que ficou pendente.' },
      { who: 'bot', text: 'Então vale começar retomando o que vocês combinaram, entender o momento dele e alinhar o próximo passo. Posso ajudar a estruturar as perguntas.' },
    ],
  },
  {
    id: 'analise', number: '06', tab: 'Quem procurar', Icon: Sparkles, overline: 'SUA REDE PRECISA DE ATENÇÃO',
    headline: 'Não espere perder contato para lembrar de alguém.',
    description: 'Consulte quem está há mais tempo sem interação e peça orientação para organizar suas prioridades.',
    result: 'Uma indicação fundamentada nos dados que você realmente registrou.',
    pro: true,
    messages: [
      { who: 'user', text: 'Quem da minha rede merece atenção esta semana?' },
      { who: 'bot', text: 'Vou olhar os contatos e o histórico disponíveis. Posso considerar tempo sem interação e ações pendentes.' },
      { who: 'user', text: 'Quero começar por quem já faz tempo que não falo.' },
      { who: 'bot', text: 'Certo. Vou priorizar esse critério e explicar por que cada pessoa aparece na lista.' },
    ],
  },
  {
    id: 'voz', number: '07', tab: 'Por áudio', Icon: Mic, overline: 'O DIA ESTÁ CORRIDO',
    headline: 'Se não dá para digitar, é só falar.',
    description: 'Use mensagem de voz para contar o que aconteceu ou fazer uma solicitação. O áudio é transcrito para processamento.',
    result: 'A praticidade do áudio para registrar e consultar informações.',
    messages: [
      { who: 'user', voice: true, text: 'Áudio · 0:18', transcript: 'Conversei com o Rafael depois do evento. Ele vai me apresentar um cliente e preciso retornar na quinta.' },
      { who: 'bot', text: 'Entendi sua mensagem. Você quer registrar essa conversa no histórico do Rafael e criar uma tarefa para quinta?' },
      { who: 'user', text: 'Sim, os dois.' },
      { who: 'bot', text: 'Vou organizar as duas ações com o contexto que você contou.' },
    ],
  },
];

function Speech({ item }) {
  return (
    <div className={'cxwa-message ' + (item.who === 'user' ? 'cxwa-outgoing' : 'cxwa-incoming')}>
      {item.voice ? (
        <><div className="cxwa-voice"><Mic size={15}/><span className="cxwa-audio-bars" aria-hidden="true">▂▄▆▃▅▇▃▆▄</span><small>{item.text}</small></div><div className="cxwa-transcript">“{item.transcript}”</div></>
      ) : <span>{item.text}</span>}
      <small className="cxwa-bubble-time">{item.who === 'user' ? '9:41 ✓✓' : '9:42'}</small>
    </div>
  );
}

export default function ConexiaWhatsAppShowcase({ onSignup }) {
  const [selected, setSelected] = useState(0);
  const [stage, setStage] = useState(3);
  const chatRef = useRef(null);
  const current = CASES[selected];
  const visible = Math.min(current.messages.length, stage);
  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [selected, visible]);
  const choose = (index) => { setSelected(index); setStage(3); };
  const forward = () => setStage(value => Math.min(current.messages.length, value + 1));
  const backward = () => setStage(value => Math.max(1, value - 1));

  return (
    <section id="whatsapp-demo" className="cxwa-section" aria-labelledby="cxwa-title">
      <div className="cx-container cxwa-container">
        <div className="cxwa-topline"><span className="cxwa-topline-rule"/> EXPERIÊNCIA CONÉXIA <span className="cxwa-topline-index">01 / O CANAL QUE VOCÊ JÁ USA</span></div>
        <div className="cxwa-headline-wrap">
          <div>
            <p className="cxwa-overline">WHATSAPP + INTELIGÊNCIA RELACIONAL</p>
            <h2 id="cxwa-title">Seu trabalho já acontece em conversas. <em>O CONÉXIA ajuda a cuidar do que vem depois.</em></h2>
          </div>
          <p className="cxwa-intro">Conheça alguém. Registre uma reunião. Lembre do que foi combinado. Prepare a próxima conversa. Você faz isso pelo WhatsApp, com mensagens que já está acostumado a enviar.</p>
        </div>

        <div className="cxwa-workspace">
          <div className="cxwa-phone-side">
            <div className="cxwa-phone-label"><span className="cxwa-live-dot"/> DEMONSTRAÇÃO INTERATIVA <span>SIMULADA</span></div>
            <div className="cxwa-device">
              <div className="cxwa-statusbar"><span>9:41</span><div className="cxwa-dynamic-island"/><span>▮▮▮ ▰</span></div>
              <div className="cxwa-appbar"><span className="cxwa-back">‹</span><div className="cxwa-brandmark">C</div><div><strong>CONÉXIA</strong><small>Assistente relacional</small></div><MessageCircle size={17}/></div>
              <div className="cxwa-chatroom" key={current.id} ref={chatRef}>
                <div className="cxwa-chat-day">HOJE</div>
                <div className="cxwa-conversation">
                  {current.messages.slice(0, visible).map((item, index) => <Speech item={item} key={current.id + index}/>) }
                </div>
              </div>
              <div className="cxwa-chat-input"><span>Mensagem</span><Send size={17}/></div>
              <div className="cxwa-home-indicator"/>
            </div>
            <p className="cxwa-sim-note">Nomes, diálogos e respostas fictícios para demonstração. Nenhuma mensagem é enviada.</p>
          </div>

          <div className="cxwa-editorial">
            <div className="cxwa-cases-caption">ESCOLHA O QUE VOCÊ PRECISA FAZER</div>
            <div className="cxwa-selector" role="group" aria-label="Situações demonstradas no WhatsApp">
              {CASES.map((item, index) => {
                const Icon = item.Icon;
                return <button key={item.id} type="button" className={'cxwa-selector-item ' + (index === selected ? 'cxwa-selected' : '')} onClick={() => choose(index)} aria-pressed={index === selected}><Icon size={17}/><span>{item.tab}</span><span className="cxwa-selector-num">{item.number}</span></button>;
              })}
            </div>
            <div className="cxwa-story-content" key={current.id}>
              <div className="cxwa-story-eyebrow">{current.overline}{current.pro && <span className="cxwa-pro-tag">RECURSO AVANÇADO</span>}</div>
              <h3>{current.headline}</h3>
              <p>{current.description}</p>
              <div className="cxwa-takeaway"><CheckCircle2 size={20}/><span>{current.result}</span></div>
            </div>
            <div className="cxwa-demo-actions">
              <div className="cxwa-step-counter"><span>{visible}</span> de {current.messages.length} mensagens</div>
              <button onClick={backward} disabled={stage <= 1} type="button" aria-label="Mensagem anterior" className="cxwa-step-btn"><ArrowLeft size={18}/></button>
              <button onClick={forward} disabled={stage >= current.messages.length} type="button" className="cxwa-next-btn">{stage >= current.messages.length ? 'Fim da conversa' : 'Continuar conversa'}<ChevronRight size={17}/></button>
              <button onClick={() => setStage(3)} type="button" aria-label="Reiniciar conversa" className="cxwa-step-btn"><RotateCcw size={16}/></button>
            </div>
            <div className="cxwa-cta-zone"><button onClick={onSignup} className="cxwa-primary-cta" type="button">Quero experimentar o CONÉXIA <ArrowRight size={17}/></button><small>Acesso ao WhatsApp sujeito à vinculação da conta, ao plano e às permissões. Lembretes dependem da configuração do serviço.</small></div>
          </div>
        </div>

        <div className="cxwa-ecosystem">
          <div className="cxwa-ecosystem-intro"><span>O MAIS IMPORTANTE</span><h3>Não é só conversar com um robô.</h3><p>É ter o contexto das suas relações organizado e disponível para quando você precisar.</p></div>
          <div className="cxwa-ecosystem-steps"><div><MessageCircle size={23}/><strong>Você conversa</strong><span>No WhatsApp, por texto ou áudio.</span></div><ChevronRight className="cxwa-flow-arrow" size={20}/><div><Network size={23}/><strong>O CONÉXIA organiza</strong><span>Contatos, histórico e tarefas.</span></div><ChevronRight className="cxwa-flow-arrow" size={20}/><div><Brain size={23}/><strong>Você chega preparado</strong><span>Com a Danna e os dados da sua rede.</span></div></div>
        </div>
        <div className="cxwa-trust"><ShieldCheck size={17}/><span>O CONÉXIA trabalha com as informações que você envia ou registra. Esta demonstração não acessa conversas pessoais nem dados reais.</span></div>
      </div>
    </section>
  );
}
