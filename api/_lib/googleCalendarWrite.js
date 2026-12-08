import { refreshGoogleAccessToken } from './relationshipAssistant/googleCalendar.js';
import { supabaseRest as sb } from './relationshipAssistant/notificationLog.js';

const BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const TZ = 'America/Sao_Paulo';

export async function writeGoogleEvent({ userId, task, title, date, time }) {
  if (!task?.id || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) {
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
    const begin = `${date}T${time}:00-03:00`;
    const end = new Date(Date.parse(begin) + 3600000).toISOString();
    const response = await fetch(`${BASE}?sendUpdates=none`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        summary: String(title).slice(0, 250),
        description: 'Criado pela Danna no CONEXIA. Sem convites automaticos.',
        start: { dateTime: begin, timeZone: TZ },
        end: { dateTime: end, timeZone: TZ },
        extendedProperties: { private: { conexia_task_id: String(task.id) } }
      }),
      signal: AbortSignal.timeout(15000)
    });
    if (response.ok || response.status === 409) return { ok: true };
    console.error('[Danna Calendar] HTTP', response.status);
    return { ok: false, reason: [401,403].includes(response.status) ? 'reautorizar' : 'google_recusou' };
  } catch (err) {
    console.error('[Danna Calendar] erro:', err?.message);
    return { ok: false, reason: 'erro_temporario' };
  }
}
