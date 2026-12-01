import {
  verifyState,
  consumeState,
  saveRefreshToken,
  response,
  REDIRECT_URI
} from "./_lib/gsc-secure.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return response(res, 405, {
      error: "METHOD_NOT_ALLOWED"
    });
  }

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");

  try {
    const error = req.query?.error;

    if (error) {
      return response(res, 400, {
        error: "GOOGLE_AUTHORIZATION_CANCELLED"
      });
    }

    const code = req.query?.code;
    const state = req.query?.state;

    if (
      typeof code !== "string" ||
      !code ||
      code.length > 4096 ||
      typeof state !== "string" ||
      !state
    ) {
      return response(res, 400, {
        error: "INVALID_OAUTH_RESPONSE"
      });
    }

    // Verifica assinatura e validade do state
    verifyState(state);

    // Consome a autorização de uso único
    // Impede reutilizar a mesma solicitação
    await consumeState(state);

    const clientId = process.env.GSC_CLIENT_ID;
    const clientSecret =
      process.env.GSC_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return response(res, 503, {
        error: "GSC_NOT_CONFIGURED"
      });
    }

    // Troca o código temporário pelo token
    const form = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code"
    });

    const tokenResponse = await fetch(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: {
          "Content-Type":
            "application/x-www-form-urlencoded"
        },
        body: form,
        signal: AbortSignal.timeout(15000)
      }
    );

    if (!tokenResponse.ok) {
      console.error(
        "[GSC OAuth] Token exchange failed",
        tokenResponse.status
      );

      return response(res, 502, {
        error: "GOOGLE_TOKEN_EXCHANGE_FAILED"
      });
    }

    const tokenData = await tokenResponse.json();

    // Exigimos refresh token para permitir
    // atualização automática dos indicadores
    if (
      typeof tokenData.refresh_token !== "string" ||
      !tokenData.refresh_token
    ) {
      return response(res, 422, {
        error: "GOOGLE_REFRESH_TOKEN_MISSING"
      });
    }

    // Armazena o refresh token criptografado
    // Nunca retorna o token ao navegador
    const saved = await saveRefreshToken(
      tokenData.refresh_token
    );

    if (
      !Array.isArray(saved) ||
      saved.length !== 1
    ) {
      throw new Error("TOKEN_STORAGE_FAILED");
    }

    return response(res, 200, {
      ok: true,
      message:
        "Google Search Console autorizado com sucesso.",
      tokenStored: true,
      encrypted: true
    });

  } catch (error) {
    const message = error?.message || "";

    if (
      message === "INVALID_STATE" ||
      message === "EXPIRED_STATE" ||
      message === "STATE_USED_OR_EXPIRED"
    ) {
      return response(res, 403, {
        error: "INVALID_OR_EXPIRED_AUTHORIZATION"
      });
    }

    console.error(
      "[GSC OAuth Callback]",
      message
    );

    return response(res, 500, {
      error: "GOOGLE_AUTHORIZATION_FAILED"
    });
  }
}
