// api/_lib/relationshipAssistant/weeklySummaryButton.js
//
// Toque em "Ver resumo" no aviso semanal (modelo aprovado pela Meta).
// O toque abre a janela de 24 horas; aqui buscamos o último resumo semanal
// que o cron guardou no notification_log para essa pessoa e devolvemos o
// texto completo, que o webhook envia como mensagem de atendimento.

import { supabaseRest as sb } from './notificationLog.js';
import {
  WEEKLY_SUMMARY_BUTTON_PAYLOAD,
  WEEKLY_SUMMARY_BUTTON_TEXT,
  WEEKLY_SUMMARY_NOT_FOUND_MESSAGE,
} from './messages.js';

// Resumos mais antigos que isso já não descrevem "esta semana".
const MAX_AGE_DAYS = 8;

export function isWeeklySummaryButton(message) {
  if (message?.type !== 'button') return false;
  const payload = String(message?.button?.payload || '').trim();
  const text = String(message?.button?.text || '').trim().toLowerCase();
  return (
    payload === WEEKLY_SUMMARY_BUTTON_PAYLOAD ||
    text === WEEKLY_SUMMARY_BUTTON_TEXT.toLowerCase()
  );
}

// Mesmas variantes de número que o whatsapp-webhook.js usa para achar o
// perfil (com e sem o 9 depois do DDD, no Brasil).
export function phoneVariants(raw) {
  const num = String(raw || '').replace(/\D/g, '');
  if (!num) return [];
  const set = new Set([num]);
  const cc = num.slice(0, 2), ddd = num.slice(2, 4), rest = num.slice(4);
  if (cc === '55') {
    if (rest.length === 9 && rest[0] === '9') set.add(cc + ddd + rest.slice(1));
    if (rest.length === 8) set.add(cc + ddd + '9' + rest);
  }
  for (const v of [...set]) set.add(`+${v}`);
  return [...set];
}

export async function latestWeeklySummaryText(from, now = Date.now()) {
  const variants = phoneVariants(from);
  if (!variants.length) return null;

  const profiles = await sb(
    `profiles?whatsapp=in.(${variants.map(encodeURIComponent).join(',')})&select=id&limit=1`
  );
  const userId = profiles?.[0]?.id;
  if (!userId) return null;

  const sinceISO = new Date(now - MAX_AGE_DAYS * 86400000).toISOString();
  const rows = await sb(
    `notification_log?user_id=eq.${userId}` +
    `&notification_type=eq.WEEKLY_RELATIONSHIP_SUMMARY` +
    `&status=in.(sent,delivered,read)` +
    `&created_at=gte.${encodeURIComponent(sinceISO)}` +
    `&select=content&order=created_at.desc&limit=1`
  );
  const content = rows?.[0]?.content;
  return content && String(content).trim() ? String(content) : null;
}

export async function replyToWeeklySummaryButton(from, sendReply) {
  let text = null;
  try {
    text = await latestWeeklySummaryText(from);
  } catch (err) {
    console.error('[weekly-summary-button] falha ao buscar o resumo:', err?.message);
  }
  await sendReply(from, text || WEEKLY_SUMMARY_NOT_FOUND_MESSAGE);
  return Boolean(text);
}
