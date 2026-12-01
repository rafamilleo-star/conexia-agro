import {
  adminId,
  makeState,
  storePendingState,
  response,
  REDIRECT_URI,
  SCOPE
} from "./_lib/gsc-secure.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return response(res, 405, {
      error: "METHOD_NOT_ALLOWED"
    });
  }

  try {
    // Confirma a sessão do administrador
    const userId = await adminId(req);

    if (!userId) {
      return response(res, 403, {
        error: "ACCESS_DENIED"
      });
    }

    // Confere a configuração Google
    const clientId = process.env.GSC_CLIENT_ID;

    if (
      !clientId ||
      !process.env.GSC_CLIENT_SECRET ||
      !process.env.GSC_STATE_SECRET ||
      !process.env.GSC_ENCRYPTION_KEY
    ) {
      return response(res, 503, {
        error: "GSC_NOT_CONFIGURED"
      });
    }

    // Cria uma autorização temporária
    const state = makeState(userId);

    // Registra a solicitação no Supabase
    // Apenas uma solicitação ativa por vez
    await storePendingState(state);

    // Prepara o endereço de autorização
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      scope: SCOPE,
      access_type: "offline",
      prompt: "consent",
      state
    });

    const authUrl =
      "https://accounts.google.com/o/oauth2/v2/auth?" +
      params.toString();

    // Retorna o endereço apenas ao administrador
    return response(res, 200, {
      ok: true,
      authUrl,
      expiresInSeconds: 300
    });

  } catch (error) {
    console.error(
      "[GSC OAuth Start]",
      error?.message || "UNKNOWN_ERROR"
    );

    return response(res, 500, {
      error: "AUTH_START_FAILED"
    });
  }
}
