import React, { useState } from 'react';
import { ArrowRight, Brain, CalendarDays, CheckCircle2, MessageCircle, Mic, Network, Send, Sparkles, UserPlus } from 'lucide-react';
import './ConexiaWhatsAppShowcase.css';

// Conversas de demonstração: exemplos ilustrativos, sem leitura de dados reais.
const CASES = [
  { id: 'cadastrar', name: 'Cadastrar', icon: UserPlus,
    question: 'Conheci a Mariana hoje. Ela trabalha na cooperativa e combinamos de conversar semana que vem.',
    response: 'Vamos incluir a Mariana na sua rede? Posso registrar o contexto do encontro e ajudar a organizar o próximo contato. Antes, confirmamos os dados que faltam.',
    benefit: 'Uma pessoa nova deixa de ser apenas um número salvo.' },
  { id: 'registrar', name: 'Registrar', icon: CheckCircle2,
    question: 'Acabei de sair da reunião com o Carlos. Conversamos sobre uma parceria e ele pediu para eu retornar sexta.',
    response: 'Posso registrar essa conversa no histórico do Carlos e organizar uma tarefa para sexta. Assim você não perde o que ficou combinado.',
    benefit: 'O que foi conversado fica no contexto da relação.' },
  { id: 'consultar', name: 'Consultar', icon: Network,
    question: 'Quem da minha rede está há mais tempo sem conversar comigo?',
    response: 'Posso consultar os últimos registros e identificar quais relacionamentos estão há mais tempo sem interação.',
    benefit: 'A informação aparece quando você precisa, sem procurar contato por contato.' },
  { id: 'agenda', name: 'Agenda', icon: CalendarDays,
    question: 'Quais são minhas próximas ações? E lembra de ligar para a Ana na sexta.',
    response: 'Posso consultar suas tarefas e registrar a próxima ação com a Ana. O envio do lembrete depende da configuração do serviço.',
    benefit: 'Combinou? Colocou na agenda. Acompanhe o que precisa acontecer.' },
  { id: 'preparar', name: 'Preparar', icon: Brain,
    question: 'Tenho uma conversa importante com a Ana amanhã. O que já discutimos e como posso me preparar?',
    response: 'Posso recuperar o histórico disponível da Ana e ajudar a organizar uma abordagem para essa conversa.',
    benefit: 'Chegue mais preparado à conversa, com o contexto que você registrou.' },
  { id: 'analisar', name: 'Analisar', icon: Sparkles,
    question: 'Quais relacionamentos merecem minha atenção nesta semana?',
    response: 'Posso analisar os registros da sua rede e apontar contatos que podem merecer atenção, com base nas informações disponíveis.',
    benefit: 'Menos esquecimento. Mais clareza sobre o próximo passo.' },
];

export default function ConexiaWhatsAppShowcase({ onSignup }) {
  const [selected, setSelected] = useState(0);
  const item = CASES[selected];
  return (
    <section id="whatsapp-demo" className="cxwa-section" aria-labelledby="cxwa-title">
      <div className="cx-container cxwa-shell">
        <div className="cxwa-intro">
          <div className="cxwa-overline"><MessageCircle size={16}/> O WHATSAPP É A PORTA DE ENTRADA</div>
          <h2 id="cxwa-title">Você já sabe usar o WhatsApp. <em>Agora use esse hábito a favor dos seus relacionamentos.</em></h2>
          <p>Conheceu alguém? Cadastra. Saiu de uma reunião? Registra. Precisa lembrar de uma conversa ou organizar a semana? Pergunta. O CONÉXIA leva tarefas do dia a dia para um canal que você já conhece.</p>
        </div>
        <div className="cxwa-stage">
          <div className="cxwa-phone-column">
            <div className="cxwa-phone" aria-label="Demonstração editorial de conversa do CONÉXIA no WhatsApp">
              <div className="cxwa-island" aria-hidden="true"/>
              <div className="cxwa-status" aria-hidden="true"><span>9:41</span><span>●●● ▰</span></div>
              <div className="cxwa-chat-header"><div className="cxwa-logo">C</div><div><strong>CONÉXIA</strong><small>Assistente relacional</small></div><MessageCircle size={18}/></div>
              <div className="cxwa-chat-body" key={item.id}>
                <div className="cxwa-date">HOJE</div>
                <div className="cxwa-bubble cxwa-user">{item.question}<small>9:41 ✓✓</small></div>
                <div className="cxwa-bubble cxwa-bot">{item.response}<small>9:41</small></div>
              </div>
              <div className="cxwa-input"><span>Mensagem</span><Send size={16}/></div>
              <div className="cxwa-homebar" aria-hidden="true"/>
            </div>
            <span className="cxwa-disclaimer">Exemplo ilustrativo. Não é uma conversa real nem acesso ao seu WhatsApp.</span>
          </div>
          <div className="cxwa-explore">
            <span className="cxwa-small-title">ESCOLHA UMA SITUAÇÃO</span>
            <div className="cxwa-case-grid" role="group" aria-label="Demonstrações de uso do WhatsApp">
              {CASES.map((c, i) => {
                const Icon = c.icon;
                return <button key={c.id} type="button" className={'cxwa-case' + (selected === i ? ' is-active' : '')} onClick={() => setSelected(i)} aria-pressed={selected === i}><Icon size={20}/><span>{c.name}</span></button>;
              })}
            </div>
            <div className="cxwa-selected"><span>NA PRÁTICA</span><p>{item.benefit}</p></div>
            <div className="cxwa-extra"><Mic size={19}/><p>Prefere falar? A integração Meta também permite receber mensagens de voz e transcrevê-las para processar solicitações.</p></div>
            <button className="cxwa-cta" type="button" onClick={onSignup}>Começar com o CONÉXIA <ArrowRight size={18}/></button>
            <small className="cxwa-terms">Alguns recursos dependem de conta vinculada, permissões e plano contratado. As respostas variam conforme os dados cadastrados.</small>
          </div>
        </div>
        <div className="cxwa-bottomline"><strong>O WhatsApp é a porta de entrada.</strong> O CONÉXIA guarda o contexto, organiza sua rede e oferece mais profundidade no aplicativo.</div>
      </div>
    </section>
  );
}
