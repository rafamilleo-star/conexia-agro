import { createHmac, randomBytes } from "node:crypto";

const REDIRECT_URI =
  "https://www.iagrosolucoes.com/api/search-console-oauth-callback";

const SCOPE =
  "https://www.googleapis.com/auth/webmasters.readonly";

function reply(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

async function verifyAdmin(req) {
  const header = req.headers.authorization || "";

  if (!header.startsWith("Bearer ")) {
    return null;
  }

  const token = header.slice(7).trim();
  const url = process.env.SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  const admin = process.env.GSC_ADMIN_EMAIL;

  if (!token || !url || !key || !admin) {
    return null;
  }

  const response = await fetch(
    url + "/auth/v1/user",
    {
      headers: {
        apikey: key,
        Authorization: "Bearer " + token
      },
      signal: AbortSignal.timeout(10000)
    }
  );

  if (!response.ok) return null;

  const user = await response.json();

  if (
    !user.id ||
    !user.email ||
    user.email.toLowerCase() !==
      admin.trim().toLowerCase()
  ) {
    return null;
  }

  return user.id;
}

function signState(payload, secret) {
  const data = Buffer.from(
    JSON.stringify(payload)
  ).toString("base64url");

  const signature = createHmac("sha256", secret)
    .update(data)
    .digest("base64url");

  return data + "." + signature;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return reply(res, 405, {
      error: "METHOD_NOT_ALLOWED"
    });
  }

  try {
    const userId = await verifyAdmin(req);

    if (!userId) {
      return reply(res, 403, {
        error: "ACCESS_DENIED"
      });
    }

    const clientId = process.env.GSC_CLIENT_ID;
    const stateSecret =
      process.env.GSC_STATE_SECRET;

    if (
      !clientId ||
      !stateSecret ||
      stateSecret.length < 32
    ) {
      return reply(res, 503, {
        error: "GSC_NOT_CONFIGURED"
      });
    }

    const state = signState({
      uid: userId,
      createdAt: Date.now(),
      nonce: randomBytes(24).toString("hex")
    }, stateSecret);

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

    return reply(res, 200, {
      ok: true,
      authUrl
    });

  } catch (error) {
    console.error(
      "[GSC OAuth Start]",
      error?.message || "UNKNOWN_ERROR"
    );

    return reply(res, 500, {
      error: "AUTH_START_FAILED"
    });
  }
}
