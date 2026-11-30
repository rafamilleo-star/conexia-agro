
'use strict';

// CONEXIA — Correcao do rastreamento WhatsApp
// Preserva os arquivos existentes.
// Registra os status reais retornados pela Meta.

const fs = require('node:fs');
const path = require('node:path');

function replaceOnce(source, before, after, label) {
  if (source.includes(after)) return source;

  const first = source.indexOf(before);

  if (
    first < 0 ||
    source.indexOf(before, first + 1) !== -1
  ) {
    throw new Error(
      `Trecho ausente ou ambiguo em ${label}.`
    );
  }

  return (
    source.slice(0, first) +
    after +
    source.slice(first + before.length)
  );
}

const webhookFile = path.resolve(
  'api/meta-whatsapp-webhook.js'
);

const logFile = path.resolve(
  'api/_lib/relationshipAssistant/notificationLog.js'
);

let webhook = fs.readFileSync(webhookFile, 'utf8');
let log = fs.readFileSync(logFile, 'utf8');

// 1. Importar acesso ao registro de notificacoes.

webhook = replaceOnce(
  webhook,
  "import { handleIncomingMessage, handleSharedContactData, handleIncomingPhoto } from './whatsapp-webhook.js';",
  "import { handleIncomingMessage, handleSharedContactData, handleIncomingPhoto } from './whatsapp-webhook.js';\nimport { supabaseRest as updateNotification } from './_lib/relationshipAssistant/notificationLog.js';",
  'import webhook'
);

// 2. Processar os status enviados pela Meta.

const anchor = `        // Eventos de status também chegam aqui.
        // Se não houver messages, simplesmente ignora.
        if (!messages.length) {
          continue;
        }`;

const replacement = `        // Registrar confirmacoes de entrega da Meta.
        const deliveryEvents =
          Array.isArray(value.statuses)
            ? value.statuses
            : [];

        for (const event of deliveryEvents) {
          const providerId =
            typeof event?.id === 'string'
              ? event.id
              : '';

          const state = event?.status;

          if (
            !providerId ||
            !['sent', 'delivered', 'read', 'failed']
              .includes(state)
          ) {
            continue;
          }

          try {
            const rows = await updateNotification(
              'notification_log?provider_message_id=eq.' +
              encodeURIComponent(providerId) +
              '&select=id,status&limit=1'
            );

            const row = rows?.[0];

            if (!row) continue;

            const current = row.status;

            // Nao rebaixar status mais avancados.
            if (
              current === 'read' ||
              (
                current === 'delivered' &&
                state !== 'read'
              ) ||
              (
                current === 'failed' &&
                state === 'sent'
              ) ||
              (
                state === 'sent' &&
                ['sent', 'delivered', 'read']
                  .includes(current)
              )
            ) {
              continue;
            }

            const errorText =
              state === 'failed'
                ? String(
                    event?.errors?.[0]?.message ||
                    event?.errors?.[0]?.title ||
                    'meta_delivery_failed'
                  ).slice(0, 500)
                : null;

            await updateNotification(
              'notification_log?id=eq.' + row.id,
              {
                method: 'PATCH',
                body: JSON.stringify({
                  status: state,
                  failure_reason: errorText,
                }),
              }
            );

            console.log(
              '[META DELIVERY]',
              state,
              'id-final=' + providerId.slice(-10)
            );
          } catch (err) {
            console.error(
              '[META DELIVERY] falha:',
              err?.message
            );
          }
        }

        if (!messages.length) {
          continue;
        }`;

webhook = replaceOnce(
  webhook,
  anchor,
  replacement,
  'webhook delivery events'
);

// 3. Preservar a protecao contra duplicidades.

log = replaceOnce(
  log,
  '&status=eq.sent&select=id&limit=1',
  '&status=in.(sent,delivered,read)&select=id&limit=1',
  'alreadySent'
);

log = replaceOnce(
  log,
  '&status=eq.sent&sent_at=gte.',
  '&status=in.(sent,delivered,read)&sent_at=gte.',
  'dailyLimitReached'
);

// 4. Salvar somente depois das validacoes.

fs.writeFileSync(webhookFile, webhook);
fs.writeFileSync(logFile, log);

console.log(
  'CONEXIA: correcao aplicada em dois arquivos.'
);
