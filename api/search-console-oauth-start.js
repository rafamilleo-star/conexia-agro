import {
  adminId,
  db,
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
    const userId = await adminId(req);

    if (!userId) {
      return response(res, 403, {
        error: "ACCESS_DENIED"
      });
    }

    // Obtém configuração do Google no Supabase
    const rows = await db(
      "gsc_secure_connection" +
      "?singleton_id=eq.1" +
      "&select=oauth_client_id," +
      "oauth_client_secret_ciphertext"
    );

    const config = rows?.[0];

    if (
      !config?.oauth_client_id ||
      !config?.oauth_client_secret_ciphertext
    ) {
      return response(res, 503, {
        error: "GSC_NOT_CONFIGURED"
      });
    }

    // Cria uma autorização de uso único
    const state = makeState(userId);

    // Registra o state por até cinco minutos
    await storePendingState(state);

    const params = new URLSearchParams({
      client_id: config.oauth_client_id,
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
