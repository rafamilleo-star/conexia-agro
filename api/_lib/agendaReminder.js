// api/_lib/agendaReminder.js
// Aviso das 8h no WhatsApp com as tarefas de hoje da aba Agenda (tasks_agenda).
// Roda dentro do whatsapp-reminder-cron (mesmo horário, 11:00 UTC = 08:00 em
// São Paulo), então não cria cron novo.
//
// Custo: a Meta cobra por mensagem de modelo. Para gastar o mínimo:
//   - só envia nos dias em que há tarefa com prazo de HOJE (atrasadas entram
//     só como contagem, para não repetir o mesmo aviso todo dia);
//   - se a pessoa escreveu à CONÉXIA nas últimas 23 horas, a janela de
//     atendimento está aberta e o aviso vai como texto livre (mensagem de
//     serviço, que cai na franquia gratuita mensal da Meta);
//   - fora da janela, vai pelo modelo aprovado (AGENDA_REMINDER_TEMPLATE_NAME,
//     padrão conexia_lembrete_agenda), que chega sempre.
//
// Este aviso não conta no limite de 1 mensagem automática por dia (ver
// dailyLimitReached), porque é um lembrete que a própria pessoa pediu ao
// anotar a tarefa, e não um empurrão da CONÉXIA.

import { sendProactiveNotification } from './relationshipAssistant/sendProactiveNotification.js';
import { templateParam } from './relationshipAssistant/messages.js';
import { supabaseRest as sb } from './relationshipAssistant/notificationLog.js';

const TZ = 'America/Sao_Paulo';
const WINDOW_HOURS = 23; // margem de 1 hora antes de a janela de 24h fechar

export const AGENDA_TEMPLATE_NAME_DEFAULT = 'conexia_lembrete_agenda';
export const AGENDA_BUTTON_PAYLOAD = 'VER_AGENDA_HOJE';
export const AGENDA_BUTTON_TEXT = 'Ver agenda';
export const AGENDA_SCOPE_MARK = 'agenda';

// Motivos que não são erro de infraestrutura. Qualquer outro (texto de erro
// da Meta, por exemplo) vira agenda_not_sent, que também não é infra.
const MOTIVOS_CONHECIDOS = new Set([
  'no_whatsapp_number', 'notifications_disabled', 'no_opt_in', 'quiet_hours',
  'forbidden_tone_blocked', 'already_sent', 'whatsapp_access_denied',
]);

export function agendaTemplateName() {
  const name = String(process.env.AGENDA_REMINDER_TEMPLATE_NAME ?? AGENDA_TEMPLATE_NAME_DEFAULT).trim();
  return name && name.toLowerCase() !== 'off' ? name : null;
}

export function hojeSP(now = new Date()) {
  const base = new Date(now.toLocaleString('en-US', { timeZone: TZ }));
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const primeiroNome = (profile) =>
  String(profile?.first_name || profile?.name || '').trim().split(/\s+/)[0] || '';

// Resumo em uma linha, para a variável do modelo (sem quebra de linha).
export function resumoUmaLinha(deHoje, atrasadas) {
  const titulos = deHoje.slice(0, 2).map((t) => templateParam(t.titulo));
  let txt = titulos.join('; ');
  const resto = deHoje.length - titulos.length;
  if (resto > 0) txt += ` e mais ${resto} tarefa${resto > 1 ? 's' : ''}`;
  if (atrasadas > 0) txt += ` (${atrasadas} atrasada${atrasadas > 1 ? 's' : ''})`;
  return templateParam(txt);
}

// Texto completo, quando a janela está aberta.
export function textoLivre(nome, deHoje, atrasadas) {
  const linhas = deHoje.slice(0, 10).map((t) => `• ${t.titulo}`);
  if (deHoje.length > 10) linhas.push(`• e mais ${deHoje.length - 10}`);
  const extra = atrasadas > 0
    ? `\n\nVocê também tem ${atrasadas} tarefa${atrasadas > 1 ? 's' : ''} atrasada${atrasadas > 1 ? 's' : ''}. Mande *tarefas* para ver todas.`
    : '';
  return `🗓️ Bom dia${nome ? `, ${nome}` : ''}! Hoje na sua agenda:\n${linhas.join('\n')}${extra}\n\nPara concluir, mande *feita: parte do nome*.`;
}

async function janelaAberta(userId, now) {
  const desde = new Date(now.getTime() - WINDOW_HOURS * 3600000).toISOString();
  const rows = await sb(
    `whatsapp_processed_messages?user_id=eq.${userId}&processed_at=gte.${encodeURIComponent(desde)}&select=message_id&limit=1`
  );
  return !!rows?.length;
}

/**
 * Envia o aviso do dia para quem tem tarefa com prazo de hoje.
 * @param {object} p
 * @param {(profile:object)=>boolean} p.hasWhatsappAccess - mesma regra de acesso do cron
 * @param {(reason:string)=>void} p.onFailure
 * @returns {Promise<{ enviados: number, porModelo: number, porTexto: number }>}
 */
export async function runAgendaReminders({ hasWhatsappAccess, onFailure, now = new Date() }) {
  const out = { enviados: 0, porModelo: 0, porTexto: 0 };
  const hoje = hojeSP(now);

  const tarefas = (await sb(
    `tasks_agenda?status=neq.feita&prazo=lte.${hoje}&select=user_id,titulo,prazo&order=prazo.asc,created_at.asc&limit=2000`
  )) || [];

  const porUsuario = new Map();
  for (const t of tarefas) {
    if (!porUsuario.has(t.user_id)) porUsuario.set(t.user_id, { deHoje: [], atrasadas: 0 });
    const g = porUsuario.get(t.user_id);
    if (t.prazo === hoje) g.deHoje.push(t);
    else g.atrasadas += 1;
  }
  const alvos = [...porUsuario.entries()].filter(([, g]) => g.deHoje.length > 0);
  if (!alvos.length) return out;

  const profiles = await sb(
    `profiles?id=in.(${alvos.map(([uid]) => uid).join(',')})&select=id,whatsapp,first_name,name,is_pro,plan,pro_expires_at,whatsapp_trial_started_at,timezone,notifications_enabled,weekly_summary_enabled,whatsapp_opt_in`
  );
  const profileById = Object.fromEntries((profiles || []).map((p) => [p.id, p]));
  const modelo = agendaTemplateName();

  for (const [uid, g] of alvos) {
    const profile = profileById[uid];
    if (!hasWhatsappAccess(profile)) { onFailure('whatsapp_access_denied'); continue; }

    const nome = primeiroNome(profile);
    let aberta = false;
    try { aberta = await janelaAberta(uid, now); } catch (e) { console.error('[agenda-reminder] janela:', e.message); }

    if (!aberta && !modelo) { onFailure('agenda_template_off'); continue; }

    const texto = textoLivre(nome, g.deHoje, g.atrasadas);
    const template = aberta ? undefined : {
      name: modelo,
      language: process.env.AGENDA_REMINDER_TEMPLATE_LANGUAGE || 'pt_BR',
      bodyParams: [templateParam(nome, 'tudo bem'), resumoUmaLinha(g.deHoje, g.atrasadas)],
      quickReplyPayloads: [AGENDA_BUTTON_PAYLOAD],
    };

    const result = await sendProactiveNotification({
      profile,
      notificationType: 'NEXT_BEST_ACTION',
      scopeKey: `${AGENDA_SCOPE_MARK}:${hoje}`,
      text: texto,
      template,
      ignoreDailyLimit: true,
    });
    if (!result?.sent) {
      // Falha do aviso da agenda não derruba o cron inteiro (não é infra).
      onFailure(MOTIVOS_CONHECIDOS.has(result?.reason) ? result.reason : 'agenda_not_sent');
      continue;
    }
    out.enviados += 1;
    if (template) out.porModelo += 1; else out.porTexto += 1;
  }
  return out;
}

// Toque no botão "Ver agenda" do modelo.
export function isAgendaButton(message) {
  if (message?.type !== 'button') return false;
  const payload = String(message?.button?.payload || '').trim();
  const text = String(message?.button?.text || '').trim().toLowerCase();
  return payload === AGENDA_BUTTON_PAYLOAD || text === AGENDA_BUTTON_TEXT.toLowerCase();
}
