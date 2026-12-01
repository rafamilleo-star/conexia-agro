import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowLeft, Brain, CalendarDays, CheckCircle2, ChevronRight, MessageCircle, Mic, Network, RotateCcw, Send, Sparkles, UserPlus, ShieldCheck, Image as ImageIcon, Users as ContactRound } from 'lucide-react';
import './ConexiaWhatsAppShowcase.css';

// Casos fictícios, escritos para demonstrar possibilidades existentes no CONÉXIA.
// Não são conversas reais, resultados ao vivo nem comprovantes de execução.
// Nomes, empresas, datas e históricos inteiramente fictícios. Exemplos de RESULTADOS,
// não logs reais nem garantia de sucesso em todas as condições de uso.
const CASES = [
  {
    id: 'briefing', number: '01', tab: 'Sobre uma pessoa', Icon: Brain, overline: 'PREPARAÇÃO COM INFORMAÇÕES CONCRETAS',
    headline: 'Perguntou sobre alguém? Receba o que já está registrado.',
    description: 'Em vez de responder “posso consultar”, o assistente usa o histórico disponível para apresentar fatos, pendências e uma sugestão de abordagem.',
    result: 'Histórico + assunto + pendência + uma pergunta útil para a próxima conversa.', pro: true,
    messages: [
      { who: 'user', text: 'Tenho reunião com a Lívia amanhã. Me atualiza sobre ela.' },
      { who: 'bot', text: 'Lívia Nogueira · Cooperativa Aurora · coordenação comercial.\n\nÚltima conversa registrada: 18/11. Vocês falaram sobre treinamento da equipe e uma possível ação conjunta.\n\nFicou combinado: você enviaria uma proposta com duas opções de formato. Ainda consta como pendente.' },
      { who: 'user', text: 'Como você sugere que eu comece a reunião?' },
      { who: 'bot', text: 'Comece retomando o interesse no treinamento. Confirme quem participará antes de apresentar os formatos.\n\nPergunta sugerida: “Lívia, vocês já conseguiram definir quais equipes participariam da ação?”\n\nEssas recomendações usam apenas o histórico fictício desta demonstração.' },
    ],
  },
  {
    id: 'print', number: '02', tab: 'Print da conversa', Icon: MessageCircle, overline: 'DO PRINT AO CADASTRO, COM CONFIRMAÇÃO',
    headline: 'Recebeu uma conversa importante? Encaminhe o print.',
    description: 'No PRO, imagens podem ser analisadas para sugerir dados de cadastro, verificar possíveis duplicidades e perguntar se a conversa deve virar interação ou tarefa.',
    result: 'Dados aproveitados da imagem, confirmação antes de salvar e menos digitação.', pro: true,
    messages: [
      { who: 'user', image: true, text: 'Print de conversa', imageName: 'Conversa ilustrativa · Pedro / Equipe Comercial', imageText: '“Vamos conversar na quinta sobre a visita à unidade?”' },
      { who: 'bot', text: 'No print encontrei: Pedro, equipe comercial e um convite para conversar na quinta. Não identifiquei um telefone com segurança.\n\nExiste um Pedro parecido na sua rede fictícia. É a mesma pessoa?' },
      { who: 'user', text: 'Não. É um contato novo. Pode cadastrar com os dados encontrados.' },
      { who: 'bot', text: 'Contato novo confirmado: Pedro, equipe comercial. Não preenchi o telefone porque ele não apareceu com clareza.\n\nA conversa sobre a visita deve virar uma interação ou uma tarefa na agenda?' },
      { who: 'user', text: 'Tarefa. Preciso confirmar a visita na quinta.' },
      { who: 'bot', text: 'Tarefa registrada na agenda do CONÉXIA: “Confirmar visita com Pedro”, quinta-feira. O contexto da conversa foi mantido no exemplo.' },
    ],
  },
  {
    id: 'audio', number: '03', tab: 'Mandar áudio', Icon: Mic, overline: 'SEM PARAR PARA DIGITAR',
    headline: 'Acabou a reunião? Conte por áudio e siga seu dia.',
    description: 'A integração Meta recebe o áudio, transcreve a solicitação e usa o conteúdo para registrar informações ou preparar ações, conforme permissões e confirmação.',
    result: 'Uma fala rápida se transforma em histórico e tarefa, sem exigir formulário.',
    messages: [
      { who: 'user', voice: true, text: 'Áudio · 0:21', transcript: 'Conversei com a Camila agora. Ela gostou do projeto, pediu um resumo por e-mail e disse para ligarmos na terça.' },
      { who: 'bot', text: 'Entendi: reunião com Camila sobre o projeto, interesse positivo e dois próximos passos.\n\n1. Enviar um resumo por e-mail.\n2. Ligar na terça.\n\nConfirma que devo registrar a interação e essas tarefas?' },
      { who: 'user', text: 'Sim, registra tudo.' },
      { who: 'bot', text: 'Interação registrada no histórico de Camila: “Projeto apresentado, retorno positivo”.\n\nTarefas adicionadas à agenda do CONÉXIA: enviar resumo e ligar na terça.' },
    ],
  },
  {
    id: 'google', number: '04', tab: 'Google Calendar', Icon: CalendarDays, overline: 'SUA AGENDA CONECTADA À SUA REDE',
    headline: 'A reunião está no Google. O contexto está no CONÉXIA.',
    description: 'Com autorização, a integração lê eventos do Google Calendar e pode identificar participantes e oportunidades de relacionamento. A agenda de tarefas do CONÉXIA é separada: não estamos prometendo criar eventos automaticamente no Google.',
    result: 'Eventos do Google ajudam a reconhecer encontros; o CONÉXIA guarda o histórico relacional.',
    messages: [
      { who: 'user', text: 'Quero me preparar para a reunião com o Guilherme que aparece no meu Google Calendar.' },
      { who: 'bot', text: 'Evento ilustrativo encontrado no calendário conectado: “Alinhamento de parceria”, quarta-feira, 10h. Participante: Guilherme.\n\nNo histórico do CONÉXIA: última conversa sobre uma visita técnica e envio de materiais.' },
      { who: 'user', text: 'O que ficou pendente com ele?' },
      { who: 'bot', text: 'No histórico fictício constam dois pontos: enviar um resumo da visita e confirmar a data da demonstração.\n\nSugestão: comece confirmando o recebimento dos materiais e depois avance para a data.\n\nO CONÉXIA lê eventos autorizados do Google; essa consulta não cria nem altera eventos.' },
    ],
  },
  {
    id: 'prioridades', number: '05', tab: 'Quem procurar', Icon: Sparkles, overline: 'UMA LISTA QUE EXPLICA O MOTIVO',
    headline: 'Saiba quem procurar — e por que essa pessoa apareceu.',
    description: 'Consulte registros de interação e pendências. O resultado deve trazer pessoas e razões específicas, sem respostas vagas ou dados inventados.',
    result: 'Prioridades acompanhadas de motivo, último registro e próxima ação.', pro: true,
    messages: [
      { who: 'user', text: 'Quais são minhas próximas interações prioritárias?' },
      { who: 'bot', text: 'Com base nos registros fictícios desta demonstração:\n\n1. Camila — último contato em 12/11; você combinou enviar um resumo e ainda há tarefa aberta.\n\n2. Guilherme — reunião registrada no calendário para quarta; há materiais pendentes no histórico.\n\n3. Lívia — há uma proposta de treinamento ainda não concluída.' },
      { who: 'user', text: 'Por onde eu começo hoje?' },
      { who: 'bot', text: 'Começaria por Camila: a promessa do resumo depende de você. Depois, prepararia os materiais para Guilherme e confirmaria o alinhamento com Lívia.\n\nPrioridade sugerida, não garantia de resultado.' },
    ],
  },
  {
    id: 'contato', number: '06', tab: 'Compartilhar contato', Icon: UserPlus, overline: 'NOVAS PESSOAS, SEM CADASTRO MANUAL',
    headline: 'Compartilhe um contato. O CONÉXIA confere antes de gravar.',
    description: 'O WhatsApp pode encaminhar um contato para análise e cadastro. Possíveis registros repetidos são verificados antes de adicionar uma nova pessoa.',
    result: 'Confirmação, deduplicação e contexto de onde vocês se conheceram.',
    messages: [
      { who: 'user', sharedContact: true, text: 'Contato compartilhado', contactName: 'Isabela Martins', contactDetail: 'Telefone ilustrativo oculto' },
      { who: 'bot', text: 'Recebi o contato de Isabela Martins. Não encontrei uma correspondência exata nesta rede fictícia.\n\nQuer adicioná-la? Como vocês se conheceram?' },
      { who: 'user', text: 'Sim. Nos conhecemos num encontro de negócios e ela trabalha com expansão comercial.' },
      { who: 'bot', text: 'Isabela Martins adicionada à rede. Contexto registrado: encontro de negócios; atuação em expansão comercial.\n\nVocê pode complementar as informações depois.' },
    ],
  },
  {
    id: 'interacao', number: '07', tab: 'Registrar conversa', Icon: CheckCircle2, overline: 'LEMBRAR DO QUE REALMENTE ACONTECEU',
    headline: 'A conversa acabou. O combinado não desaparece.',
    description: 'Registre uma reunião ou ligação e transforme o que ficou combinado em acompanhamento dentro da agenda do CONÉXIA.',
    result: 'Uma conversa vira contexto recuperável e uma ação com prazo.',
    messages: [
      { who: 'user', text: 'Conversei com a Isabela hoje. Ela quer que eu apresente o projeto para a equipe dela.' },
      { who: 'bot', text: 'Interação anotada para Isabela: apresentação do projeto à equipe comercial. Quer registrar quando precisa enviar o material?' },
      { who: 'user', text: 'Até sexta.' },
      { who: 'bot', text: 'Tarefa adicionada à agenda do CONÉXIA: enviar apresentação para Isabela até sexta-feira.\n\nNa próxima consulta, você verá a conversa e essa pendência juntas.' },
    ],
  },
  {
    id: 'agenda', number: '08', tab: 'Minhas tarefas', Icon: CalendarDays, overline: 'CONSULTA QUE ENTREGA A LISTA',
    headline: 'Pergunte o que falta fazer. Veja tarefas, não promessas.',
    description: 'A agenda interna permite criar, consultar e concluir tarefas pelo WhatsApp. As notificações dependem da configuração e das permissões.',
    result: 'Tarefas, prazos e estado de acompanhamento em uma conversa.',
    messages: [
      { who: 'user', text: 'Quais tarefas estão abertas esta semana?' },
      { who: 'bot', text: 'Sua agenda fictícia tem três tarefas abertas:\n\n• Enviar resumo para Camila — hoje.\n• Preparar materiais para Guilherme — quarta.\n• Enviar proposta para Lívia — sexta.' },
      { who: 'user', text: 'Já enviei o resumo para Camila. Marca como feito.' },
      { who: 'bot', text: 'Tarefa “Enviar resumo para Camila” marcada como concluída no CONÉXIA. Permanecem duas abertas.' },
    ],
  },
  {
    id: 'sem-dados', number: '09', tab: 'Sem inventar', Icon: ShieldCheck, overline: 'CONFIANÇA ANTES DE TUDO',
    headline: 'Se não há registro, a resposta precisa deixar isso claro.',
    description: 'O assistente deve distinguir informação cadastrada de suposição. O usuário decide o que adicionar à sua memória relacional.',
    result: 'Transparência sobre os limites do histórico disponível.',
    messages: [
      { who: 'user', text: 'O que eu combinei com a Bianca na última reunião?' },
      { who: 'bot', text: 'Não encontrei uma interação registrada com Bianca na sua rede fictícia. Por isso não consigo confirmar o que vocês combinaram.' },
      { who: 'user', text: 'Falamos de um projeto piloto e prometi retornar na próxima semana.' },
      { who: 'bot', text: 'Agora tenho o contexto que você informou: projeto piloto e retorno na próxima semana.\n\nQuer registrar a conversa e colocar o retorno na agenda?' },
    ],
  },
];

function Speech({ item }) {
  return (
    <div className={'cxwa-message ' + (item.who === 'user' ? 'cxwa-outgoing' : 'cxwa-incoming')}>
      {item.voice ? (
        <><div className="cxwa-voice"><Mic size={15}/><span className="cxwa-audio-bars" aria-hidden="true">▂▄▆▃▅▇▃▆▄</span><small>{item.text}</small></div><div className="cxwa-transcript">“{item.transcript}”</div></>
      ) : item.image ? (
        <div className="cxwa-sample-media"><div className="cxwa-media-top"><ImageIcon size={15}/> {item.text}</div><div className="cxwa-sample-shot"><small>{item.imageName}</small><p>{item.imageText}</p></div><small>Imagem fictícia para demonstração</small></div>
      ) : item.sharedContact ? (
        <div className="cxwa-shared-contact"><ContactRound size={23}/><div><strong>{item.contactName}</strong><small>{item.contactDetail}</small></div></div>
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
          <p className="cxwa-intro">Texto, áudio, contato compartilhado ou print. O CONÉXIA pode transformar isso em informações úteis e responder com o histórico que você registrou. Com Google Calendar conectado, também considera reuniões autorizadas.</p>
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
            <div className="cxwa-cta-zone"><button onClick={onSignup} className="cxwa-primary-cta" type="button">Quero experimentar o CONÉXIA <ArrowRight size={17}/></button><small>Prints exigem PRO; áudio e demais recursos dependem do acesso da conta. O Google Calendar precisa ser conectado e é usado para leitura de eventos.</small></div>
          </div>
        </div>

        <div className="cxwa-ecosystem">
          <div className="cxwa-ecosystem-intro"><span>O MAIS IMPORTANTE</span><h3>Não é só conversar com um robô.</h3><p>É recuperar fatos, compromissos e contexto para chegar melhor preparado à próxima conversa.</p></div>
          <div className="cxwa-ecosystem-steps"><div><MessageCircle size={23}/><strong>Você conversa</strong><span>Por texto, áudio, print ou contato compartilhado.</span></div><ChevronRight className="cxwa-flow-arrow" size={20}/><div><Network size={23}/><strong>O CONÉXIA organiza</strong><span>Histórico, tarefas e eventos lidos do Google Calendar conectado.</span></div><ChevronRight className="cxwa-flow-arrow" size={20}/><div><Brain size={23}/><strong>Você chega preparado</strong><span>Com a Danna e os dados da sua rede.</span></div></div>
        </div>
        <div className="cxwa-trust"><ShieldCheck size={17}/><span>Exemplos fictícios: nenhuma conversa ou pessoa real foi usada. Prints dependem do PRO; Google Calendar é integrado mediante autorização para leitura de eventos, não para criação automática de compromissos. O acesso ao WhatsApp depende da conta e do plano.</span></div>
      </div>
    </section>
  );
}
