import { refreshGoogleAccessToken } from './relationshipAssistant/googleCalendar.js';
import { supabaseRest as sb } from './relationshipAssistant/notificationLog.js';

const BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const TZ = 'America/Sao_Paulo';

// Dia seguinte em YYYY-MM-DD (o fim de um evento de dia inteiro é exclusivo).
function nextDay(date) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Grava a tarefa da Agenda como evento no Google Calendar do usuário.
// Com horário (HH:MM) cria um evento de 1 hora; com allDay e sem horário,
// cria um evento de dia inteiro. O id do evento sai do id da tarefa, então
// repetir a chamada não duplica (o Google responde 409, tratado como ok).
export async function writeGoogleEvent({ userId, task, title, date, time, allDay = false, description }) {
  const hasTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time || '');
  if (!task?.id || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || (!hasTime && !allDay)) {
    return { ok: false, reason: 'data_hora_invalida' };
  }
  const dt = new Date(`${date}T12:00:00Z`);
  if (!Number.isFinite(dt.getTime()) || dt.toISOString().slice(0, 10) !== date) {
    return { ok: false, reason: 'data_invalida' };
  }
  const id = 'c' + String(task.id).replaceAll('-', '').toLowerCase();
  if (!/^c[0-9a-f]{32}$/.test(id)) return { ok: false, reason: 'id_invalido' };
  try {
    const rows = await sb(`calendar_connections?user_id=eq.${userId}&provider=eq.google&status=eq.active&select=refresh_token&limit=1`);
    if (!rows?.[0]?.refresh_token) return { ok: false, reason: 'sem_conexao' };
    const token = await refreshGoogleAccessToken(rows[0].refresh_token);
    let start, end;
    if (hasTime) {
      const begin = `${date}T${time}:00-03:00`;
      start = { dateTime: begin, timeZone: TZ };
      end = { dateTime: new Date(Date.parse(begin) + 3600000).toISOString(), timeZone: TZ };
    } else {
      start = { date };
      end = { date: nextDay(date) };
    }
    const response = await fetch(`${BASE}?sendUpdates=none`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        summary: String(title).slice(0, 250),
        description: description || 'Criado pela Danna no CONEXIA. Sem convites automaticos.',
        start,
        end,
        extendedProperties: { private: { conexia_task_id: String(task.id) } }
      }),
      signal: AbortSignal.timeout(15000)
    });
    if (response.ok || response.status === 409) return { ok: true };
    console.error('[Danna Calendar] HTTP', response.status);
    return { ok: false, reason: [401,403].includes(response.status) ? 'reautorizar' : 'google_recusou' };
  } catch (err) {
    console.error('[Danna Calendar] erro:', err?.message);
    // Refresh token revogado ou expirado: o usuário precisa reautorizar.
    if (/invalid_grant|expired or revoked/i.test(String(err?.message || ''))) return { ok: false, reason: 'reautorizar' };
    return { ok: false, reason: 'erro_temporario' };
  }
}
