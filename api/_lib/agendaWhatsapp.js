// api/_lib/agendaWhatsapp.js
// Comandos da Agenda pessoal pelo WhatsApp. Roda antes da análise de intenção
// (Gemini) e só age em mensagens que começam com um comando conhecido:
//   "tarefa: pagar boleto"            → cria tarefa
//   "tarefa: pagar boleto 25/11"      → cria tarefa com prazo (dd/mm ou dd/mm/aaaa)
//   "tarefa: ligar pro cliente hoje"  → prazo de hoje; "amanhã" também funciona
//   "tarefas" ou "agenda"             → lista as tarefas abertas
//   "feita: boleto"                   → marca como feita a tarefa que contém o texto
// Usa a chave de serviço do Supabase, então TODA consulta filtra por user_id.

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://goopogicgwqqovmphqrj.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
import { writeGoogleEvent } from './googleCalendarWrite.js';
const TZ = 'America/Sao_Paulo';

async function sbAgenda(path, opts = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Data de hoje no fuso de São Paulo, em YYYY-MM-DD
function hojeISO(offsetDias = 0) {
  const agora = new Date();
  const base = new Date(agora.toLocaleString('en-US', { timeZone: TZ }));
  base.setDate(base.getDate() + offsetDias);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Extrai um prazo do fim do texto. Devolve { titulo, prazo } (prazo pode ser null).
function extrairPrazo(texto) {
  let t = texto.trim();
  const palavra = semAcento(t).match(/\s+(hoje|amanha)$/);
  if (palavra) {
    const prazo = palavra[1] === 'hoje' ? hojeISO(0) : hojeISO(1);
    return { titulo: t.slice(0, t.length - palavra[0].length).trim(), prazo };
  }
  const data = t.match(/\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (data) {
    const dia = data[1].padStart(2, '0');
    const mes = data[2].padStart(2, '0');
    let ano = data[3] ? data[3] : hojeISO(0).slice(0, 4);
    if (ano.length === 2) ano = '20' + ano;
    const prazo = `${ano}-${mes}-${dia}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(prazo) || isNaN(new Date(prazo + 'T00:00:00').getTime())) {
      return { titulo: t, prazo: null };
    }
    return { titulo: t.slice(0, t.length - data[0].length).trim(), prazo };
  }
  return { titulo: t, prazo: null };
}

const formatData = (iso) => {
  if (!iso) return 'sem prazo';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

async function criarTarefa(userId, textoBruto) {
  const { titulo, prazo } = extrairPrazo(textoBruto);
  if (!titulo) return '✏️ Me diz o que é a tarefa. Exemplo: *tarefa: pagar boleto 25/11*';
  if (titulo.length > 200) return '✏️ A tarefa ficou longa demais. Tenta resumir em até 200 caracteres.';
  await sbAgenda('tasks_agenda', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, titulo, prazo, status: 'pendente', origem: 'whatsapp' }),
  });
  return `✅ Anotado na sua agenda: *${titulo}* (${formatData(prazo)}).`;
}

async function listarTarefas(userId) {
  const rows = await sbAgenda(
    `tasks_agenda?user_id=eq.${userId}&status=neq.feita&select=titulo,prazo,status&order=prazo.asc.nullslast,created_at.asc&limit=20`,
    { method: 'GET' }
  );
  if (!rows || rows.length === 0) return '📭 Sua agenda está vazia. Mande *tarefa: ...* para adicionar.';
  const hoje = hojeISO(0);
  const linhas = rows.map((r) => {
    const atrasada = r.prazo && r.prazo < hoje ? ' ⚠️ atrasada' : '';
    const emAndamento = r.status === 'em_andamento' ? ' (em andamento)' : '';
    return `• ${r.titulo} — ${formatData(r.prazo)}${atrasada}${emAndamento}`;
  });
  return `🗓️ *Suas tarefas abertas:*\n${linhas.join('\n')}\n\nPara concluir, mande *feita: parte do nome*.`;
}

async function concluirTarefa(userId, trecho) {
  const busca = semAcento(trecho);
  if (!busca) return '✏️ Diz qual tarefa concluir. Exemplo: *feita: boleto*';
  const abertas = await sbAgenda(
    `tasks_agenda?user_id=eq.${userId}&status=neq.feita&select=id,titulo&limit=200`,
    { method: 'GET' }
  );
  const achadas = (abertas || []).filter((t) => semAcento(t.titulo).includes(busca));
  if (achadas.length === 0) return `Não encontrei tarefa aberta com "${trecho}". Mande *tarefas* para ver a lista.`;
  if (achadas.length > 1) {
    return `Encontrei ${achadas.length} tarefas parecidas:\n${achadas.map((t) => `• ${t.titulo}`).join('\n')}\nMande um trecho mais específico.`;
  }
  const alvo = achadas[0];
  await sbAgenda(`tasks_agenda?id=eq.${alvo.id}&user_id=eq.${userId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'feita', updated_at: new Date().toISOString() }),
  });
  return `🎉 Concluída: *${alvo.titulo}*.`;
}

// Devolve true se a mensagem era um comando da agenda (e já foi respondida).
export async function handleAgendaCommand({ userId, text, sendReply, number }) {
  if (!SUPABASE_SERVICE_KEY) return false;
  const bruto = String(text || '').trim();
  const sem = semAcento(bruto);
  let resposta = null;
  try {
    let m;
    if ((m = bruto.match(/^tarefa\s*:\s*([\s\S]+)$/i)) || (m = bruto.match(/^tarefa\s+([\s\S]+)$/i))) {
      resposta = await criarTarefa(userId, m[1]);
    } else if (/^(minhas\s+)?tarefas$/.test(sem) || sem === 'agenda') {
      resposta = await listarTarefas(userId);
    } else if ((m = bruto.match(/^(feita|feito|concluir)\s*:?\s+([\s\S]+)$/i))) {
      resposta = await concluirTarefa(userId, m[2]);
    } else {
      return false;
    }
  } catch (e) {
    console.error('agenda whatsapp erro', e?.message);
    resposta = '⚠️ Não consegui atualizar sua agenda agora. Tenta de novo em instantes.';
  }
  await sendReply(number, resposta);
  return true;
}

// Interpreta um compromisso em texto livre, ex.:
//   "Agenda amanhã dia 25/11 às 14:30 médico Natália"
//   "agendar hoje 16:00 retorno cliente"
// Devolve { titulo, prazo, horario } ou null se não houver texto útil.
export function parseCompromisso(texto) {
  let t = String(texto || '').trim();
  let prazo = null;
  let horario = null;
  let m;

  // 1) Data explícita (dd/mm ou dd/mm/aaaa) tem prioridade e sempre sai do título.
  if ((m = t.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/))) {
    const ano = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : hojeISO(0).slice(0, 4);
    prazo = `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    t = t.replace(m[0], ' ');
  } else {
    const sem = semAcento(t);
    if (/\bamanha\b/.test(sem)) { prazo = hojeISO(1); t = t.replace(/amanh[ãa]/i, ' '); }
    else if (/\bhoje\b/.test(sem)) { prazo = hojeISO(0); t = t.replace(/hoje/i, ' '); }
  }

  // 2) Horário: 14:30, 14h30, 10h
  if ((m = t.match(/\b(\d{1,2})(?::|h)(\d{2})?\b/i))) {
    horario = `${m[1].padStart(2, '0')}:${m[2] || '00'}`;
    t = t.replace(m[0], ' ');
  }

  // 3) Sobra o assunto, sem palavras de comando e sem pontuação solta.
  t = t
    .replace(/^\s*(agenda(r)?|marca(r)?)\b/i, ' ')
    .replace(/(^|\s)(dia|às|as|para|amanh[ãa]|hoje)(?=\s|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.\-–:]+|[\s,.\-–:]+$/g, '')
    .trim();

  if (!t) return null;
  const titulo = horario ? `${t} (${horario})` : t;
  return { titulo: titulo.slice(0, 200), prazo, horario };
}

// Grava o compromisso como tarefa na aba Agenda e devolve um resumo para o WhatsApp.
export async function registrarCompromisso({ userId, texto, fallbackDate = null }) {
  const c = parseCompromisso(texto);
  if (!c) return null;
  if (!c.prazo && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDate || '')) c.prazo = fallbackDate;
  const rows = await sbAgenda('tasks_agenda', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, titulo: c.titulo, prazo: c.prazo, status: 'pendente', origem: 'whatsapp' }),
  });
  const when = c.prazo ? formatData(c.prazo) : 'sem data';
  let resumo = `✅ Anotado na sua agenda CONEXIA: *${c.titulo}* (${when}).`;
  if (c.prazo && c.horario && rows?.[0]?.id) {
    const result = await writeGoogleEvent({ userId, task: rows[0], title: c.titulo, date: c.prazo, time: c.horario });
    if (result.ok) resumo += '\n📆 Também salvo no Google Calendar.';
    else resumo += result.reason === 'reautorizar'
      ? '\n⚠️ Reautorize o Google Calendar no Perfil para liberar a gravação.'
      : '\n⚠️ Salvo no CONEXIA, mas ainda não confirmado no Google Calendar.';
  } else if (c.prazo && !c.horario) {
    resumo += '\nInforme também o horário para salvar no Google Calendar.';
  }
  return { ...c, resumo };
}
