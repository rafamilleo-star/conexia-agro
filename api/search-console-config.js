import {
  adminId,
  db,
  encrypt,
  response
} from "./_lib/gsc-secure.js";

const TABLE = "gsc_secure_connection";

export default async function handler(req, res) {
  if (
    req.method !== "GET" &&
    req.method !== "POST"
  ) {
    return response(res, 405, {
      error: "METHOD_NOT_ALLOWED"
    });
  }

  try {
    // Verifica o administrador no Supabase Auth
    const userId = await adminId(req);

    if (!userId) {
      return response(res, 403, {
        error: "ACCESS_DENIED"
      });
    }

    // Consulta apenas o status, nunca os segredos
    if (req.method === "GET") {
      const rows = await db(
        TABLE +
        "?singleton_id=eq.1" +
        "&select=oauth_client_id," +
        "oauth_client_secret_ciphertext," +
        "authorized_at"
      );

      const row = rows?.[0];

      return response(res, 200, {
        ok: true,
        clientConfigured: Boolean(
          row?.oauth_client_id &&
          row?.oauth_client_secret_ciphertext
        ),
        googleAuthorized: Boolean(
          row?.authorized_at
        )
      });
    }

    // Configuração permitida apenas ao administrador
    const contentType =
      req.headers["content-type"] || "";

    if (
      !contentType.toLowerCase()
        .startsWith("application/json")
    ) {
      return response(res, 415, {
        error: "JSON_REQUIRED"
      });
    }

    const body = req.body || {};

    const clientId =
      typeof body.clientId === "string"
        ? body.clientId.trim()
        : "";

    const clientSecret =
      typeof body.clientSecret === "string"
        ? body.clientSecret.trim()
        : "";

    if (
      clientId.length < 20 ||
      clientId.length > 300 ||
      !clientId.endsWith(
        ".apps.googleusercontent.com"
      ) ||
      clientSecret.length < 8 ||
      clientSecret.length > 500
    ) {
      return response(res, 400, {
        error: "INVALID_GOOGLE_CREDENTIALS"
      });
    }

    // Guarda o segredo criptografado
    // Invalida a autorização anterior
    const rows = await db(
      TABLE + "?on_conflict=singleton_id",
      {
        method: "POST",
        prefer:
          "resolution=merge-duplicates,return=representation",
        body: {
          singleton_id: 1,
          oauth_client_id: clientId,
          oauth_client_secret_ciphertext:
            encrypt(clientSecret),
          refresh_token_ciphertext: null,
          authorized_at: null,
          oauth_state_digest: null,
          oauth_state_expires_at: null,
          updated_at:
            new Date().toISOString()
        }
      }
    );

    if (
      !Array.isArray(rows) ||
      rows.length !== 1
    ) {
      throw new Error("CONFIG_SAVE_FAILED");
    }

    // Nunca retorna o segredo à interface
    return response(res, 200, {
      ok: true,
      clientConfigured: true,
      googleAuthorized: false,
      message: "CONFIGURATION_SAVED"
    });

  } catch (error) {
    console.error(
      "[GSC Config]",
      error?.message || "UNKNOWN_ERROR"
    );

    return response(res, 500, {
      error: "CONFIGURATION_FAILED"
    });
  }
}
