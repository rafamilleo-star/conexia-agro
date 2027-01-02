// api/_lib/smallTalk.js
//
// Conversa social no WhatsApp ("Oi", "Ótimo", "Obrigado", "👍", "Tudo bem e você?").
// Não é erro nem pedido: o assistente responde curto, mostra o que fazer a
// seguir com um exemplo pronto, e não gasta uma chamada de IA com isso.
//
// Só vale quando a mensagem INTEIRA é social. "Ótimo, falei com a Ana hoje"
// continua indo para a análise normal.

function limpar(text) {
  return String(text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Cada bloco é uma expressão completa; a mensagem precisa ser formada só por elas.
const AGRADECE = ['muito obrigad[oa]', 'obrigad[oa]', 'obg', 'brigad[oa]', 'valeu', 'vlw', 'agradeco', 'grat[oa]'];
const PERGUNTA = ['(?:e )?como (?:voce|vc) (?:esta|ta|vai)', 'como vai', 'e (?:voce|vc|ai)', 'e contigo'];
const ESTADO = ['(?:tudo|td) (?:bem|bom|certo|otimo|joia)', '(?:estou |to |tou )?(?:muito )?bem', 'estou (?:otim[oa]|bem)'];
const SAUDA = ['oi+', 'ola+', 'opa', 'e ai', 'hey', 'bom dia', 'boa tarde', 'boa noite'];
const CONFIRMA = ['otim[oa]', 'ok(?:ay)?', 'blz', 'beleza', 'legal', 'perfeit[oa]', 'excelente', 'show(?: de bola)?', 'top', 'maravilha', 'massa', 'bacana', 'certo', 'combinado', 'entendi', 'joia', 'bora', 'boa', 'muito bom', 'gostei', 'sim', 'parabens', 'que bom', 'kk+', '(?:ha)+'];
const ENCHIMENTO = ['conexia', 'danna', 'pessoal', 'mesmo', 'demais', 'por aqui', 'gracas a deus'];

const soCom = (...listas) => new RegExp(`^(?:(?:${listas.flat().join('|')})(?: |$))+$`);
const contem = (lista) => new RegExp(`(?:^| )(?:${lista.join('|')})(?: |$)`);

const TUDO_SOCIAL = soCom(AGRADECE, PERGUNTA, ESTADO, SAUDA, CONFIRMA, ENCHIMENTO);
const SO_ENCHIMENTO = soCom(ENCHIMENTO);

// Devolve 'agradecimento' | 'como_vai' | 'saudacao' | 'confirmacao' | null.
export function detectSmallTalk(text) {
  const bruto = String(text || '').trim();
  if (!bruto || bruto.length > 60) return null;
  const t = limpar(bruto);
  // Só emoji ("👍", "🙏❤️").
  if (!t) return /\p{Extended_Pictographic}/u.test(bruto) ? 'confirmacao' : null;
  if (!TUDO_SOCIAL.test(t) || SO_ENCHIMENTO.test(t)) return null;
  if (contem(AGRADECE).test(t)) return 'agradecimento';
  if (contem(PERGUNTA).test(t) || contem(ESTADO).test(t)) return 'como_vai';
  if (contem(SAUDA).test(t)) return 'saudacao';
  return 'confirmacao';
}

// "Ajuda", "menu", "o que você faz?": abre o menu completo sem depender da IA.
export function isHelpRequest(text) {
  return /^(?:(?:me )?ajuda(?: ai)?|help|menu|comandos|(?:o )?que (?:voce|vc) faz|como (?:funciona|(?:eu )?uso)(?: isso)?)$/.test(limpar(text));
}

// Exemplo com alguém da própria rede: o contato parado há mais tempo.
export function exampleContactName(contacts) {
  const lista = (contacts || []).filter((c) => String(c?.name || '').trim());
  if (!lista.length) return null;
  const quando = (c) => (c.last_interaction_at ? new Date(c.last_interaction_at).getTime() : 0);
  return [...lista].sort((a, b) => quando(a) - quando(b))[0].name.trim().split(/\s+/)[0];
}

function exemplos(contacts) {
  const nome = exampleContactName(contacts);
  if (!nome) return '• "Cadastra a Maria, gerente da cooperativa"';
  return `• "Falei com ${nome} hoje, foi positivo"\n• "Me lembra de ligar para ${nome} sexta"\n• "Minhas próximas ações"`;
}

const MENU = '\n\nPara ver tudo o que eu faço, manda "ajuda".';

export function smallTalkReply(kind, { firstName, contacts } = {}) {
  const oi = firstName ? `, ${firstName}` : '';
  const nome = exampleContactName(contacts);
  const proximo = nome
    ? `Quando falar com alguém, me conta em uma frase, tipo "Falei com ${nome} hoje", que eu registro.`
    : 'Para começar, me manda alguém da sua rede, tipo "Cadastra a Maria, gerente da cooperativa".';
  if (kind === 'agradecimento') return `Por nada${oi}! 🤝 ${proximo}${MENU}`;
  if (kind === 'confirmacao') return `👍 ${proximo}${MENU}`;
  const abre = kind === 'como_vai' ? `Tudo certo por aqui${oi}!` : `Oi${oi}!`;
  return `${abre} Eu cuido da memória da sua rede. Me manda uma frase como:\n\n${exemplos(contacts)}${MENU}`;
}

// Última saída, quando nem a IA entendeu: sem culpar a pessoa e com exemplos dela.
export function notUnderstoodReply({ contacts } = {}) {
  return `Essa eu não consigo responder por aqui. Eu registro conversas, lembretes e contatos da sua rede. Tenta assim:\n\n${exemplos(contacts)}${MENU}`;
}
