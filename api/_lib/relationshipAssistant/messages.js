// api/_lib/relationshipAssistant/messages.js
//
// Templates de mensagem para o Assistente de Inteligência Relacional.
// Regra dura, sem exceção: nunca tom de cobrança, nunca citar "dias sem
// acessar", nunca inferir rotina/cargo/família/saúde sem dado explícito.
// Nunca incluir relationshipContext/notes privadas no texto.

function greet(firstName) {
  return firstName ? `, ${firstName}` : '';
}

export function onboardingReminderMessage(firstName, step /* 'first' | 'second' */) {
  if (step === 'second') {
    return `Oi${greet(firstName)}! Posso te fazer uma pergunta?\n\nQuantas vezes você já pensou em falar com alguém importante, mas a correria passou na frente?\n\nFoi justamente para ajudar nesses momentos que nasceu o CONÉXIA. Seu cadastro continua salvo.`;
  }
  return `Ei${greet(firstName)}! Você chegou tão perto. Bora continuar?\n\nAqui você consegue organizar quem realmente importa, lembrar das histórias e interações e perceber quem merece sua atenção neste momento.\n\nSeu cadastro está salvo. É só continuar de onde parou.`;
}

// Etapa diferente do onboarding: aqui a pessoa JÁ terminou o cadastro (nome,
// WhatsApp, empresa etc.) — falta só o assessment relacional que gera o
// perfil/arquétipo. Mensagem não repete "seu cadastro está salvo" porque
// isso já não é verdade nessa etapa; seria inventar/confundir o que falta.
export function assessmentReminderMessage(firstName, step /* 'first' | 'second' */) {
  if (step === 'second') {
    return `Oi${greet(firstName)}! Só faltam algumas perguntas rápidas pra eu te mostrar seu perfil relacional completo.\n\nLeva poucos minutos, e a partir dele eu já consigo te ajudar de verdade com sugestões pra sua rede.`;
  }
  return `Ei${greet(firstName)}! Seu cadastro no CONÉXIA já está pronto — falta só um passo: as perguntas que revelam seu perfil relacional.\n\nBora terminar? É rápido, e é a partir daí que eu passo a te dar sugestões personalizadas de verdade.`;
}

export function inactivityCheckInMessage(firstName) {
  return `E aí${greet(firstName)}, como você está?\n\nPassei para lembrar que você é importante para nós — e também para te incentivar a não deixar de lado quem é importante para você.\n\nPosso te ajudar a escolher sua próxima ação?`;
}

export function weeklySummaryOpeningMessage(firstName) {
  return `Bom dia${greet(firstName)}! Como você está?\n\nBora começar a semana?\n\nPreparei um resumo das suas relações para te ajudar a focar no que realmente importa.`;
}

// items: array de até 3 strings já formatadas (ex.: "Carlos está próximo da
// frequência que você definiu."). suggestion: 1 frase, ou null.
// Seções sem conteúdo não são renderizadas: nada de título seguido de vazio.
export function weeklySummaryBodyMessage({ firstName, weekInteractionsCount, items, suggestion, ocultosPorFeedback = false }) {
  const temItens = Array.isArray(items) && items.length > 0;
  if (!temItens && !weekInteractionsCount) {
    return `Essa semana ainda está leve por aqui.\n\nQue tal escolher uma pessoa importante e começar com uma mensagem simples: "Como você está?"`;
  }
  const partes = [];
  if (weekInteractionsCount) {
    partes.push(`Nos últimos 7 dias você registrou ${weekInteractionsCount} interaç${weekInteractionsCount === 1 ? 'ão' : 'ões'} importante${weekInteractionsCount === 1 ? '' : 's'}.`);
  }
  if (temItens) {
    const lista = items.slice(0, 10).map((item, i) => `${i + 1}. ${item}`).join('\n');
    const restantes = items.length - 10;
    const rodape = restantes > 0
      ? `\n\ne mais ${restantes} ${restantes === 1 ? 'pessoa fora do ritmo' : 'pessoas fora do ritmo'}. Abra o app para ver todas.`
      : '';
    partes.push(`Para esta semana:\n\n${lista}${rodape}`);
  } else {
    partes.push(ocultosPorFeedback
      ? 'Os pontos desta semana já foram vistos ou dispensados por você.'
      : 'Nada novo pede atenção nesta semana.');
  }
  if (suggestion) partes.push(`Minha sugestão para hoje: ${suggestion}`);
  return partes.join('\n\n');
}

// ---------------------------------------------------------------------------
// Resumo semanal como MODELO APROVADO pela Meta.
//
// Fora da janela de 24 horas (a pessoa não escreveu para a Danna no último
// dia), a Meta só entrega modelos aprovados; texto livre volta com o erro
// "Re-engagement message". O texto fixo do modelo fica na Meta; aqui só
// montamos as 4 variáveis, na ordem:
//
//   Bom dia, {{1}}! Seu resumo semanal do CONÉXIA está pronto.
//
//   Nos últimos 7 dias: {{2}}.
//
//   Quem pede sua atenção nesta semana: {{3}}.
//
//   Sugestão para hoje: {{4}}.
//
//   Os detalhes de cada pessoa estão no app.
//
// A Meta não aceita variável vazia, com quebra de linha, tabulação ou mais
// de 4 espaços seguidos — por isso todo valor passa por templateParam().
export const WEEKLY_SUMMARY_TEMPLATE_NAME_DEFAULT = 'conexia_resumo_semanal';

const MAX_NOMES_NO_MODELO = 5;

export function templateParam(value, fallback = '-') {
  const limpo = String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\*/g, '')
    .replace(/ {2,}/g, ' ')
    .trim()
    .replace(/[.!;:,\s]+$/, '');
  const final = limpo || fallback;
  return final.length > 240 ? `${final.slice(0, 237).trimEnd()}...` : final;
}

function nomeDoItem(item) {
  const m = String(item || '').match(/^\*([^*]+)\*/);
  return (m ? m[1] : String(item || '').split(':')[0]).trim();
}

function juntarNomes(nomes) {
  if (nomes.length <= 1) return nomes[0] || '';
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

export function weeklySummaryTemplateParams({ firstName, weekInteractionsCount, items, suggestion, ocultosPorFeedback = false }) {
  const n = Number(weekInteractionsCount) || 0;
  const semana = n > 0
    ? `${n} interaç${n === 1 ? 'ão importante registrada' : 'ões importantes registradas'}`
    : 'nenhuma interação registrada ainda';

  const nomes = (Array.isArray(items) ? items : []).map(nomeDoItem).filter(Boolean);
  let atencao;
  if (nomes.length > 0) {
    const visiveis = nomes.slice(0, MAX_NOMES_NO_MODELO);
    const restantes = nomes.length - visiveis.length;
    atencao = juntarNomes(visiveis);
    if (restantes > 0) atencao += ` e mais ${restantes} ${restantes === 1 ? 'pessoa' : 'pessoas'}`;
  } else if (ocultosPorFeedback) {
    atencao = 'os pontos desta semana já foram vistos ou dispensados por você';
  } else {
    atencao = 'ninguém fora do ritmo que você definiu';
  }

  const sugestao = suggestion || 'escolher uma pessoa importante e mandar um simples "Como você está?"';

  return [
    templateParam(firstName, 'tudo bem'),
    templateParam(semana),
    templateParam(atencao),
    templateParam(sugestao),
  ];
}

// reason vem do priorityEngine (shared/priorityEngine.js, via actionEngine.js)
// e NUNCA deve conter relationshipContext/notes cru — só texto seguro e
// genérico. O `reason` já vem formulado com contexto próprio, então a
// mensagem não repete informação — só apresenta quem é.
export function relationshipAttentionMessage({ firstName, contactName, reason }) {
  return `Separei uma pessoa que talvez mereça sua atenção: *${contactName}*.\n\n${reason}`;
}

export function nextBestActionMessage({ contactName, title, reason }) {
  return `${title}\n\n${reason}`;
}

// eventSummary vem direto do título do evento no calendário do usuário — não
// filtrado por IA, então mantém o texto original entre aspas em vez de
// tentar reformular (evita inventar contexto que não está no evento).
export function calendarInteractionSuggestionMessage({ firstName, contactName, eventSummary }) {
  const evento = eventSummary ? ` "${eventSummary}"` : '';
  return `Oi${greet(firstName)}! Vi no seu calendário${evento} com *${contactName}* hoje.\n\nQuer que eu registre isso como uma interação? Responde *sim* ou *não*.`;
}

// Convidado sem match em nenhum contato existente — sugere cadastrar E
// registrar a interação em uma única pergunta (sem criar tela nova).
export function calendarNewContactSuggestionMessage({ firstName, contactName, eventSummary }) {
  const evento = eventSummary ? ` "${eventSummary}"` : '';
  return `Oi${greet(firstName)}! Você teve uma reunião${evento} com *${contactName}* hoje, mas não encontrei essa pessoa na sua rede.\n\nQuer que eu já cadastre e registre essa conversa? Responde *sim* ou *não*.`;
}

// Fonte única da frase de momentum em linguagem natural — antes desta
// mudança existia só dentro de api/whatsapp-webhook.js (intent "briefing").
// Reaproveitada agora também pelo briefing automático de calendário
// (relationship-calendar-sync-cron.js), pelo mesmo motivo de
// shared/relationshipPatternDetector.js::PATTERN_NOTES: nunca escrever a
// mesma frase em dois lugares. Estados sem entrada aqui (new/insufficient_data)
// não têm frase — silêncio é o comportamento correto quando não há base pra
// afirmar nada sobre o ritmo da relação.
const MOMENTUM_BRIEFING_LINES = {
  cooling: 'O ritmo de contato com essa relação caiu em relação ao histórico de vocês.',
  strengthening: 'Vocês têm se falado com mais frequência que o normal ultimamente.',
  reactivated: 'Você está retomando essa relação depois de um tempo sem contato.',
  stable: 'O ritmo de contato com essa relação está dentro do normal para vocês.',
};

export function momentumBriefingLine(momentum) {
  return MOMENTUM_BRIEFING_LINES[momentum] || null;
}

// Briefing automático pré-encontro (Fase 1, item 6). Só usa dado real vindo
// do Context Card (shared/contextCard.js) — nunca inventa "assunto" que não
// esteja em description de uma interação real. Formato pensado pra WhatsApp:
// texto curto, sem tabela, sem link externo. Nunca envia nada ao contato —
// esta mensagem vai só para o dono da conta (ver sendProactiveNotification).
export function preMeetingBriefingMessage({ firstName, contactName, eventSummary, eventWhen, card }) {
  const linhas = [
    `📅 Você encontra *${contactName}*${eventWhen ? ` ${eventWhen}` : ''}${eventSummary ? ` — "${eventSummary}"` : ''}.`,
    '',
  ];

  linhas.push(
    card.relacao.diasSemContato !== null
      ? `Última conversa: ${card.relacao.diasSemContato === 0 ? 'hoje' : `${card.relacao.diasSemContato} dia(s) atrás`}.`
      : 'Ainda não há interação registrada com essa pessoa.'
  );

  const assuntos = (card.memoria.ultimasInteracoes || [])
    .map((i) => i.descricao)
    .filter(Boolean)
    .slice(0, 2);
  if (assuntos.length) {
    linhas.push('', 'Vocês falaram sobre:');
    for (const a of assuntos) linhas.push(`• ${a.length > 90 ? a.slice(0, 90) + '…' : a}`);
  }

  if (card.pendencias.proximaAcao) {
    linhas.push('', 'Ficou combinado:', `• ${card.pendencias.proximaAcao}`);
  }

  const momentumLine = momentumBriefingLine(card.momentum);
  if (momentumLine) linhas.push('', `Vale lembrar: ${momentumLine}`);

  linhas.push('', `Responde *briefing ${contactName}* se quiser o contexto completo antes de ir.`);

  return `Bom dia${greet(firstName)}!\n\n${linhas.join('\n')}`;
}

export const CTAS = {
  onboarding: ['Continuar cadastro', 'Retomar no CONÉXIA'],
  inactivity: ['Ver minha próxima ação', 'Quem merece atenção?', 'Cadastrar alguém importante', 'Abrir o CONÉXIA'],
  weeklySummary: ['Ver minha semana no CONÉXIA'],
  // Respostas humanas ao RELATIONSHIP_ATTENTION — cada uma ensina o motor de
  // prioridade (ver shared/alertsFeedback.js). Reconhecer essas frases no
  // classificador de intenção do webhook segue sendo um passo seguinte,
  // ainda não conectado.
  relationshipAttention: ['Vale retomar', 'Está tudo bem assim', 'Conversamos recentemente', 'Lembrar depois'],
};

// Frases proibidas — usado em testes e como checagem defensiva antes de enviar
// (nunca deixar passar tom de cobrança ou linguagem técnica de CRM/scoring).
export const FORBIDDEN_PHRASES = [
  'você está há',
  'sem acessar',
  'precisa usar o aplicativo',
  'não perder seu progresso',
  'você está atrasado',
  'não cumpriu sua meta',
  'você sumiu',
  'você ignorou',
  'você precisa',
  'deveria ter feito',
  'vínculo inativo',
  'relação fria',
  'reciprocidade caiu',
  'health score',
  'engajamento',
  'centralidade',
  'nó crítico',
];

export function containsForbiddenTone(text) {
  const lower = (text || '').toLowerCase();
  return FORBIDDEN_PHRASES.some(p => lower.includes(p));
}
