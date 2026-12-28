// api/agenda-google-event.js
// POST { taskId, time? } com Authorization: Bearer <token Supabase>.
// Leva para o Google Calendar uma tarefa criada na aba Agenda do app, do mesmo
// jeito que o WhatsApp já faz. Com horário (HH:MM) vira evento de 1 hora; sem
// horário vira evento de dia inteiro na data do prazo. Só grava tarefas do
// próprio usuário e nunca envia convites.

import { supabaseRest as sb } from './_lib/relationshipAssistant/notificationLog.js';
import { getUserIdFromAuthHeader } from './_lib/relationshipAssistant/oauthState.js';
import { writeGoogleEvent } from './_lib/googleCalendarWrite.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method not allowed' });

    const uid = await getUserIdFromAuthHeader(req.headers['authorization']);
    if (!uid) return res.status(401).json({ ok: false, reason: 'sessao_invalida' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const taskId = String(body.taskId || '');
    const time = body.time ? String(body.time) : null;
    if (!UUID.test(taskId)) return res.status(400).json({ ok: false, reason: 'tarefa_invalida' });
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return res.status(400).json({ ok: false, reason: 'horario_invalido' });

    const rows = await sb(`tasks_agenda?id=eq.${taskId}&user_id=eq.${uid}&select=id,titulo,prazo&limit=1`);
    const task = rows?.[0];
    if (!task) return res.status(404).json({ ok: false, reason: 'tarefa_nao_encontrada' });
    if (!task.prazo) return res.status(200).json({ ok: false, reason: 'sem_data' });

    const result = await writeGoogleEvent({
      userId: uid,
      task,
      title: task.titulo,
      date: task.prazo,
      time,
      allDay: !time,
      description: 'Criado na Agenda do app CONEXIA. Sem convites automaticos.',
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('[agenda-google-event] erro:', err?.message);
    return res.status(500).json({ ok: false, reason: 'erro_temporario' });
  }
}
