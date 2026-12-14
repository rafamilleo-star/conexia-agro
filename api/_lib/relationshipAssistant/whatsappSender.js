// api/_lib/relationshipAssistant/whatsappSender.js
//
// Ponto único de envio de WhatsApp para o CONÉXIA.
// Provedores:
//   WHATSAPP_PROVIDER=webhook -> legacy desabilitado para envio outbound
//   WHATSAPP_PROVIDER=meta    -> Meta WhatsApp Cloud API

import {
  getMetaWhatsAppConfig,
  assertMetaWhatsAppConfig,
} from '../metaWhatsAppConfig.js';

const TWILIO_ACCOUNT_SID =
  process.env.TWILIO_ACCOUNT_SID;

const TWILIO_AUTH_TOKEN =
  process.env.TWILIO_AUTH_TOKEN;

const TWILIO_WHATSAPP_NUMBER =
  process.env.TWILIO_WHATSAPP_NUMBER ||
  'whatsapp:+14155238886';

const EVO_URL = (
  process.env.EVOLUTION_API_URL ||
  'https://evolution-api-production-0c6a.up.railway.app'
).replace(/\/$/, '');

const EVO_KEY =
  process.env.EVOLUTION_API_KEY;

const EVO_INSTANCE =
  process.env.EVOLUTION_INSTANCE ||
  'conexia';

const WHATSAPP_PROVIDER = String(
  process.env.WHATSAPP_PROVIDER || 'meta'
).trim().toLowerCase() || 'meta';


// =========================================================
// META WHATSAPP CLOUD API
// =========================================================

const META_CONFIG = getMetaWhatsAppConfig();

const META_WHATSAPP_TOKEN =
  META_CONFIG.accessToken;

const META_PHONE_NUMBER_ID =
  META_CONFIG.phoneNumberId;

const META_GRAPH_API_VERSION =
  META_CONFIG.graphApiVersion;

function metaConfigurationError() {
  try {
    assertMetaWhatsAppConfig(META_CONFIG);
    return null;
  } catch (error) {
    return error.message;
  }
}


// =========================================================
// NORMALIZAÇÃO DE NÚMERO
// =========================================================

function toE164(number) {

  const n =
    String(number || '')
      .trim();

  return n.startsWith('+')
    ? n
    : `+${n}`;
}


function toDigits(number) {

  return String(number || '')
    .replace(/\D/g, '');
}


// =========================================================
// TWILIO
// =========================================================

async function sendViaTwilio(
  number,
  text
) {

  if (
    !TWILIO_ACCOUNT_SID ||
    !TWILIO_AUTH_TOKEN
  ) {

    return {
      ok: false,
      channel: 'twilio',
      error: 'twilio_not_configured',
    };
  }


  try {

    const auth =
      Buffer
        .from(
          `${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`
        )
        .toString('base64');


    const res =
      await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
        {
          method: 'POST',

          headers: {
            Authorization:
              `Basic ${auth}`,

            'Content-Type':
              'application/x-www-form-urlencoded',
          },

          body:
            new URLSearchParams({
              From:
                TWILIO_WHATSAPP_NUMBER,

              To:
                `whatsapp:${toE164(number)}`,

              Body:
                text,
            }).toString(),
        }
      );


    const data =
      await res
        .json()
        .catch(() => ({}));


    if (!res.ok) {

      return {
        ok: false,
        channel: 'twilio',

        error:
          data?.message ||
          `http_${res.status}`,
      };
    }


    return {
      ok: true,
      channel: 'twilio',

      providerMessageId:
        data?.sid ||
        null,
    };


  } catch (e) {

    return {
      ok: false,
      channel: 'twilio',

      error:
        e.message,
    };
  }
}


// =========================================================
// EVOLUTION API
// =========================================================

async function sendViaEvolution(
  number,
  text
) {

  if (!EVO_KEY) {

    return {
      ok: false,
      channel: 'evolution',

      error:
        'evolution_not_configured',
    };
  }


  try {

    const res =
      await fetch(
        `${EVO_URL}/message/sendText/${EVO_INSTANCE}`,
        {
          method: 'POST',

          headers: {
            'Content-Type':
              'application/json',

            apikey:
              EVO_KEY,
          },

          body:
            JSON.stringify({
              number,
              text,
            }),
        }
      );


    if (!res.ok) {

      const body =
        await res
          .text()
          .catch(() => '');


      return {
        ok: false,
        channel: 'evolution',

        error:
          body?.slice(0, 300) ||
          `http_${res.status}`,
      };
    }


    return {
      ok: true,
      channel: 'evolution',

      providerMessageId:
        null,
    };


  } catch (e) {

    return {
      ok: false,
      channel: 'evolution',

      error:
        e.message,
    };
  }
}


// =========================================================
// META - TEXTO LIVRE
// =========================================================

async function sendViaMeta(
  number,
  text
) {

  const configurationError =
    metaConfigurationError();

  if (configurationError) {
    return {
      ok: false,
      channel: 'meta',
      error: 'meta_phone_number_id_conflict',
      configurationError,
    };
  }

  if (!META_WHATSAPP_TOKEN) {

    return {
      ok: false,
      channel: 'meta',

      error:
        'meta_token_not_configured',
    };
  }


  if (!META_PHONE_NUMBER_ID) {

    return {
      ok: false,
      channel: 'meta',

      error:
        'meta_phone_number_id_not_configured',
    };
  }


  const to =
    toDigits(number);


  if (!to) {

    return {
      ok: false,
      channel: 'meta',

      error:
        'invalid_destination_number',
    };
  }


  try {

    const res =
      await fetch(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${META_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',

          headers: {
            Authorization:
              `Bearer ${META_WHATSAPP_TOKEN}`,

            'Content-Type':
              'application/json',
          },

          body:
            JSON.stringify({
              messaging_product:
                'whatsapp',

              recipient_type:
                'individual',

              to,

              type:
                'text',

              text: {
                preview_url:
                  false,

                body:
                  String(text || ''),
              },
            }),
        }
      );


    const data =
      await res
        .json()
        .catch(() => ({}));


    if (!res.ok) {

      return {
        ok: false,
        channel: 'meta',

        error:
          data?.error?.message ||
          `meta_http_${res.status}`,

        errorCode:
          data?.error?.code ||
          null,

        errorSubcode:
          data?.error?.error_subcode ||
          null,

        errorType:
          data?.error?.type ||
          null,

        errorData:
          data?.error?.error_data ||
          null,

        errorDetails:
          data?.error?.details ||
          null,

        rawError:
          data?.error ||
          null,
      };
    }


    return {
      ok: true,
      channel: 'meta',

      providerMessageId:
        data?.messages?.[0]?.id ||
        null,
    };


  } catch (e) {

    return {
      ok: false,
      channel: 'meta',

      error:
        e.message,
    };
  }
}


// =========================================================
// META - TEMPLATE APROVADO
// =========================================================

async function sendTemplateViaMeta(
  number,
  templateName,
  languageCode = 'pt_BR',
  bodyParams = [],
  quickReplyPayloads = []
) {

  const configurationError =
    metaConfigurationError();

  if (configurationError) {
    return {
      ok: false,
      channel: 'meta',
      error: 'meta_phone_number_id_conflict',
      configurationError,
    };
  }

  if (!META_WHATSAPP_TOKEN) {

    return {
      ok: false,
      channel: 'meta',

      error:
        'meta_token_not_configured',
    };
  }


  if (!META_PHONE_NUMBER_ID) {

    return {
      ok: false,
      channel: 'meta',

      error:
        'meta_phone_number_id_not_configured',
    };
  }


  const to =
    toDigits(number);


  if (!to) {

    return {
      ok: false,
      channel: 'meta',

      error:
        'invalid_destination_number',
    };
  }


  try {

    const payload = {
      messaging_product:
        'whatsapp',

      recipient_type:
        'individual',

      to,

      type:
        'template',

      template: {
        name:
          templateName,

        language: {
          code:
            languageCode,
        },
      },
    };


    // Variáveis do corpo ({{1}}, {{2}}, ...), na ordem do modelo aprovado,
    // e o payload de cada botão de resposta rápida (índice 0, 1, ...), que
    // volta no webhook quando a pessoa toca no botão.
    const components = [];

    if (Array.isArray(bodyParams) && bodyParams.length > 0) {
      components.push({
        type: 'body',
        parameters: bodyParams.map((value) => ({
          type: 'text',
          text: String(value ?? ''),
        })),
      });
    }

    (Array.isArray(quickReplyPayloads) ? quickReplyPayloads : [])
      .forEach((buttonPayload, index) => {
        if (!buttonPayload) return;
        components.push({
          type: 'button',
          sub_type: 'quick_reply',
          index: String(index),
          parameters: [{ type: 'payload', payload: String(buttonPayload) }],
        });
      });

    if (components.length > 0) {
      payload.template.components = components;
    }


    const res =
      await fetch(
        `https://graph.facebook.com/${META_GRAPH_API_VERSION}/${META_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',

          headers: {
            Authorization:
              `Bearer ${META_WHATSAPP_TOKEN}`,

            'Content-Type':
              'application/json',
          },

          body:
            JSON.stringify(
              payload
            ),
        }
      );


    const data =
      await res
        .json()
        .catch(() => ({}));


    if (!res.ok) {

      const metaError =
        data?.error ||
        {};


      return {
        ok: false,
        channel: 'meta',

        error:
          metaError?.message ||
          `meta_http_${res.status}`,

        errorCode:
          metaError?.code ||
          null,

        errorSubcode:
          metaError?.error_subcode ||
          null,

        errorType:
          metaError?.type ||
          null,

        errorData:
          metaError?.error_data ||
          null,

        errorDetails:
          metaError?.details ||
          metaError?.error_user_msg ||
          null,

        fbtraceId:
          metaError?.fbtrace_id ||
          null,

        rawError:
          metaError,
      };
    }


    return {
      ok: true,
      channel: 'meta',

      providerMessageId:
        data
          ?.messages
          ?.[0]
          ?.id ||
        null,
    };


  } catch (e) {

    return {
      ok: false,
      channel: 'meta',

      error:
        e.message,

      errorType:
        'exception',
    };
  }
}


// =========================================================
// WEBHOOK PROVIDER
// TWILIO -> EVOLUTION
// =========================================================

const WebhookWhatsAppProvider = {

  async sendMessage({
    number: _number,
    text: _text,
  }) {
    return {
      ok: false,
      channel: 'webhook',
      error: 'legacy_whatsapp_provider_disabled',
      configurationError:
        'WHATSAPP_PROVIDER=webhook é legado e está desabilitado para envio; configure WHATSAPP_PROVIDER=meta.',
    };
  },

  async sendTemplate() {
    return {
      ok: false,
      channel: 'webhook',
      error: 'legacy_whatsapp_provider_disabled',
      configurationError:
        'WHATSAPP_PROVIDER=webhook é legado e está desabilitado para envio; configure WHATSAPP_PROVIDER=meta.',
    };
  },
};


// =========================================================
// META PROVIDER
// =========================================================

const MetaWhatsAppProvider = {

  async sendMessage({
    number,
    text,
  }) {

    return sendViaMeta(
      number,
      text
    );
  },


  async sendTemplate({
    number,
    templateName,
    languageCode = 'pt_BR',
    bodyParams = [],
    quickReplyPayloads = [],
  }) {

    return sendTemplateViaMeta(
      number,
      templateName,
      languageCode,
      bodyParams,
      quickReplyPayloads
    );
  },
};


// =========================================================
// ESCOLHA DO PROVIDER
// =========================================================

const UnsupportedWhatsAppProvider = {
  async sendMessage() {
    return {
      ok: false,
      channel: 'meta',
      error: 'unsupported_whatsapp_provider',
      configurationError:
        'Provider de WhatsApp desconhecido; configure WHATSAPP_PROVIDER=meta.',
    };
  },
  async sendTemplate() {
    return this.sendMessage();
  },
};

export function getWhatsAppProvider() {

  if (WHATSAPP_PROVIDER === 'meta') return MetaWhatsAppProvider;
  if (WHATSAPP_PROVIDER === 'webhook') return WebhookWhatsAppProvider;
  return UnsupportedWhatsAppProvider;
}


export {
  WebhookWhatsAppProvider,
  MetaWhatsAppProvider,
  toE164,
};
