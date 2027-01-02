// api/meta-whatsapp-webhook.js
// CONÉXIA — WhatsApp Meta Cloud API v26.0
// Mantém toda a inteligência existente no whatsapp-webhook.js
// e troca somente a camada de transporte para Meta Cloud API.

import { handleIncomingMessage, handleSharedContactData, handleIncomingPhoto } from './whatsapp-webhook.js';
import { supabaseRest as updateNotification } from './_lib/relationshipAssistant/notificationLog.js';
import { isWeeklySummaryButton, replyToWeeklySummaryButton } from './_lib/relationshipAssistant/weeklySummaryButton.js';
import { isAgendaButton } from './_lib/agendaReminder.js';
import {
  getMetaWhatsAppConfig,
  assertMetaWhatsAppConfig,
} from './_lib/metaWhatsAppConfig.js';

const META_CONFIG = getMetaWhatsAppConfig();
const META_WHATSAPP_TOKEN = META_CONFIG.accessToken;
const META_PHONE_NUMBER_ID = META_CONFIG.phoneNumberId;
const META_WEBHOOK_VERIFY_TOKEN = META_CONFIG.webhookVerifyToken;
const META_GRAPH_API_VERSION = META_CONFIG.graphApiVersion;

const GEMINI_KEY =
  process.env.GEMINI_API_KEY;

// ---------------------------------------------------------
// ENVIO DE MENSAGEM PELA META CLOUD API
// ---------------------------------------------------------

async function sendWhatsappMeta(
  number,
  text,
  phoneNumberId = META_PHONE_NUMBER_ID
) {
  if (!META_WHATSAPP_TOKEN) {
    throw new Error('META_WHATSAPP_TOKEN não configurado');
  }

  if (!phoneNumberId) {
    throw new Error(
      'META_PHONE_NUMBER_ID não configurado e metadata.phone_number_id ausente'
    );
  }

  const to = String(number || '')
    .replace(/\D/g, '');

  if (!to) {
    throw new Error('Número de destino inválido');
  }

  console.log(
    '[META WHATSAPP] Enviando resposta',
    'destino=****' + to.slice(-4),
    'phoneNumberId=' + phoneNumberId
  );

  const response = await fetch(
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${phoneNumberId}/messages`,
    {
      method: 'POST',

      headers: {
        Authorization:
          `Bearer ${META_WHATSAPP_TOKEN}`,

        'Content-Type':
          'application/json',
      },

      body: JSON.stringify({
        messaging_product: 'whatsapp',

        recipient_type: 'individual',

        to,

        type: 'text',

        text: {
          preview_url: false,
          body: String(text || ''),
        },
      }),
    }
  );

  const data =
    await response
      .json()
      .catch(() => ({}));

  if (!response.ok) {

    console.error(
      '[META WHATSAPP] Erro ao enviar:',
      response.status,
      JSON.stringify(data),
      'phoneNumberId=' + phoneNumberId
    );

    throw new Error(
      data?.error?.message ||
      `Meta WhatsApp HTTP ${response.status}`
    );
  }

  console.log(
    '[META WHATSAPP] Mensagem enviada:',
    data?.messages?.[0]?.id || 'sem-id'
  );

  return data;
}


// ---------------------------------------------------------
// DOWNLOAD DE MÍDIA DA META
// ---------------------------------------------------------

async function downloadMetaMedia(mediaId) {

  if (!META_WHATSAPP_TOKEN) {
    throw new Error('META_WHATSAPP_TOKEN não configurado');
  }

  const infoRes = await fetch(
    `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${mediaId}`,
    {
      headers: {
        Authorization: `Bearer ${META_WHATSAPP_TOKEN}`,
      },
    }
  );

  const info =
    await infoRes.json().catch(() => ({}));

  if (!infoRes.ok || !info?.url) {
    throw new Error(
      info?.error?.message ||
      `Falha ao obter mídia Meta HTTP ${infoRes.status}`
    );
  }

  const mediaRes =
    await fetch(
      info.url,
      {
        headers: {
          Authorization:
            `Bearer ${META_WHATSAPP_TOKEN}`,
        },
      }
    );

  if (!mediaRes.ok) {
    throw new Error(
      `Falha ao baixar mídia Meta HTTP ${mediaRes.status}`
    );
  }

  const buffer =
    Buffer.from(
      await mediaRes.arrayBuffer()
    );

  return {
    buffer,
    mimeType:
      info?.mime_type ||
      mediaRes.headers.get('content-type') ||
      'audio/ogg',
  };
}


// ---------------------------------------------------------
// TRANSCRIÇÃO DE ÁUDIO
// ---------------------------------------------------------

async function transcribeMetaAudio(mediaId) {

  if (!GEMINI_KEY) {
    throw new Error(
      'GEMINI_API_KEY não configurada'
    );
  }

  const {
    buffer,
    mimeType,
  } =
    await downloadMetaMedia(mediaId);

  if (
    buffer.length >
    15 * 1024 * 1024
  ) {
    throw new Error(
      'Áudio maior que 15 MB'
    );
  }

  const response =
    await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_KEY}`,
      {
        method: 'POST',

        headers: {
          'Content-Type':
            'application/json',
        },

        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text:
                    'Transcreva exatamente este áudio em português. ' +
                    'Retorne somente a transcrição. ' +
                    'Não explique nada. Preserve nomes, empresas, datas e números.',
                },
                {
                  inlineData: {
                    mimeType,
                    data:
                      buffer.toString('base64'),
                  },
                },
              ],
            },
          ],

          generationConfig: {
            temperature: 0,
            maxOutputTokens: 1200,

            thinkingConfig: {
              thinkingBudget: 0,
            },
          },
        }),
      }
    );

  const data =
    await response
      .json()
      .catch(() => ({}));

  if (!response.ok) {

    throw new Error(
      data?.error?.message ||
      `Gemini HTTP ${response.status}`
    );
  }

  const text =
    data
      ?.candidates
      ?.[0]
      ?.content
      ?.parts
      ?.map(
        (part) =>
          part?.text || ''
      )
      ?.join(' ')
      ?.trim();

  return text || '';
}


// ---------------------------------------------------------
// WEBHOOK
// ---------------------------------------------------------

export default async function handler(req, res) {

  try {
    assertMetaWhatsAppConfig(META_CONFIG);

    // -----------------------------------------------------
    // META WEBHOOK VERIFICATION
    // -----------------------------------------------------

    if (req.method === 'GET') {

      const mode =
        req.query?.['hub.mode'];

      const token =
        req.query?.['hub.verify_token'];

      const challenge =
        req.query?.['hub.challenge'];

      if (
        mode === 'subscribe' &&
        META_WEBHOOK_VERIFY_TOKEN &&
        token === META_WEBHOOK_VERIFY_TOKEN
      ) {

        console.log(
          '[META WHATSAPP] Webhook verificado'
        );

        return res
          .status(200)
          .send(challenge);
      }

      console.error(
        '[META WHATSAPP] Falha na verificação do webhook'
      );

      return res
        .status(403)
        .send('Forbidden');
    }

    // -----------------------------------------------------
    // SOMENTE POST
    // -----------------------------------------------------

    if (req.method !== 'POST') {

      return res
        .status(405)
        .json({
          ok: false,
          error: 'Method not allowed',
        });
    }

    const body =
      req.body || {};

    // Eventos que não são do WhatsApp Business
    if (
      body.object !==
      'whatsapp_business_account'
    ) {

      return res
        .status(200)
        .json({
          ok: true,
        });
    }

    const entries =
      Array.isArray(body.entry)
        ? body.entry
        : [];

    for (const entry of entries) {

      const changes =
        Array.isArray(entry?.changes)
          ? entry.changes
          : [];

      for (const change of changes) {

        if (
          change?.field !==
          'messages'
        ) {
          continue;
        }

        const value =
          change?.value || {};

        // -------------------------------------------------
        // CORREÇÃO PRINCIPAL
        //
        // O próprio webhook informa qual número Meta recebeu
        // a mensagem.
        //
        // A resposta DEVE sair por esse mesmo phone_number_id.
        // -------------------------------------------------

        const incomingPhoneNumberId =
          value?.metadata?.phone_number_id ||
          META_PHONE_NUMBER_ID;

        console.log(
          '[META WHATSAPP] Número Meta recebido:',
          incomingPhoneNumberId
        );

        const sendReplyFromIncomingNumber =
          (number, text) =>
            sendWhatsappMeta(
              number,
              text,
              incomingPhoneNumberId
            );

        const messages =
          Array.isArray(value.messages)
            ? value.messages
            : [];

        // Registrar confirmacoes de entrega da Meta.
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
        }

        for (const message of messages) {

          const from =
            String(
              message?.from || ''
            )
              .replace(/\D/g, '');

          const messageId =
            message?.id
              ? `meta:${message.id}`
              : null;

          if (!from) {
            continue;
          }

          console.log(
            '[META WHATSAPP] Mensagem recebida:',
            '****' + from.slice(-4),
            messageId
          );

          // -----------------------------------------------
          // TEXTO
          // -----------------------------------------------

          if (
            message.type ===
            'text'
          ) {

            const text =
              message
                ?.text
                ?.body
                ?.trim();

            if (!text) {
              continue;
            }

            await handleIncomingMessage(
              from,
              text,
              sendReplyFromIncomingNumber,
              messageId
            );

            continue;
          }

          // -----------------------------------------------
          // BOTÃO
          // -----------------------------------------------

          if (
            message.type ===
            'button'
          ) {

            // Toque em "Ver resumo" no aviso semanal: responde com o
            // resumo completo guardado pelo cron.
            if (isWeeklySummaryButton(message)) {
              await replyToWeeklySummaryButton(
                from,
                sendReplyFromIncomingNumber
              );
              continue;
            }

            // Toque em "Ver agenda" no aviso das 8h: responde com a lista de
            // tarefas abertas, pelo mesmo caminho do comando "agenda".
            if (isAgendaButton(message)) {
              await handleIncomingMessage(
                from,
                'agenda',
                sendReplyFromIncomingNumber,
                messageId
              );
              continue;
            }

            const text =
              message?.button?.text ||
              message?.button?.payload ||
              '';

            if (text) {

              await handleIncomingMessage(
                from,
                text,
                sendReplyFromIncomingNumber,
                messageId
              );
            }

            continue;
          }

          // -----------------------------------------------
          // LISTA / BOTÃO INTERATIVO
          // -----------------------------------------------

          if (
            message.type ===
            'interactive'
          ) {

            const interactive =
              message.interactive || {};

            const text =
              interactive
                ?.button_reply
                ?.title ||

              interactive
                ?.button_reply
                ?.id ||

              interactive
                ?.list_reply
                ?.title ||

              interactive
                ?.list_reply
                ?.id ||

              '';

            if (text) {

              await handleIncomingMessage(
                from,
                text,
                sendReplyFromIncomingNumber,
                messageId
              );
            }

            continue;
          }

          if (message.type === 'image') {
            await handleIncomingPhoto(from, () => downloadMetaMedia(message.image.id), sendReplyFromIncomingNumber, messageId);
            continue;
          }

          // -----------------------------------------------
          // CONTATO COMPARTILHADO
          // -----------------------------------------------

          if (
            message.type ===
            'contacts'
          ) {

            const sharedContacts =
              Array.isArray(
                message?.contacts
              )
                ? message.contacts
                : [];

            if (
              !sharedContacts.length
            ) {

              await sendReplyFromIncomingNumber(
                from,
                'Recebi o contato, mas não consegui ler os dados. Tenta compartilhar novamente.'
              );

              continue;
            }

            await handleSharedContactData(
              from,
              sharedContacts,
              sendReplyFromIncomingNumber,
              messageId
            );

            continue;
          }


          // -----------------------------------------------
          // ÁUDIO
          // -----------------------------------------------

          if (
            message.type ===
            'audio'
          ) {

            const mediaId =
              message?.audio?.id;

            if (!mediaId) {

              await sendReplyFromIncomingNumber(
                from,
                'Recebi seu áudio, mas não consegui acessar o arquivo. Tenta enviar novamente.'
              );

              continue;
            }

            try {

              const transcript =
                await transcribeMetaAudio(
                  mediaId
                );

              if (!transcript) {

                await sendReplyFromIncomingNumber(
                  from,
                  'Ouvi seu áudio, mas não consegui entender. Pode tentar novamente?'
                );

                continue;
              }

              console.log(
                '[META WHATSAPP] Áudio transcrito:',
                transcript.slice(0, 180)
              );

              await handleIncomingMessage(
                from,
                transcript,
                sendReplyFromIncomingNumber,
                messageId
              );

            } catch (error) {

              console.error(
                '[META WHATSAPP] Erro no áudio:',
                error
              );

              await sendReplyFromIncomingNumber(
                from,
                'Recebi seu áudio, mas tive um problema para transcrever agora. Tenta novamente em instantes.'
              );
            }

            continue;
          }


          // -----------------------------------------------
          // OUTROS TIPOS
          // -----------------------------------------------

          console.log(
            '[META WHATSAPP] Tipo ainda não tratado:',
            message.type
          );
        }
      }
    }

    return res
      .status(200)
      .json({
        ok: true,
      });

  } catch (error) {

    console.error(
      '[META WHATSAPP] Erro no webhook:',
      error
    );

    return res
      .status(500)
      .json({
        ok: false,
        error:
          error?.message ||
          'Internal error',
      });
  }
}
