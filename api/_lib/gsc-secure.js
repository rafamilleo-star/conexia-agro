import {
  createHash,
  createHmac,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual
} from "node:crypto";

export const SITE =
  "https://www.iagrosolucoes.com/";

export const REDIRECT_URI =
  "https://www.iagrosolucoes.com/api/search-console-oauth-callback";

export const SCOPE =
  "https://www.googleapis.com/auth/webmasters.readonly";

const TABLE = "gsc_secure_connection";

export function response(res, status, data) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "X-Content-Type-Options",
    "nosniff"
  );

  return res.status(status).json(data);
}

function supabaseConfig() {
  const base = process.env.SUPABASE_URL;
  const service =
    process.env.SUPABASE_SERVICE_KEY;

  if (!base || !service) {
    throw new Error(
      "SUPABASE_SERVER_NOT_CONFIGURED"
    );
  }

  return { base, service };
}

export async function db(path, options = {}) {
  const { base, service } = supabaseConfig();

  const r = await fetch(
    base + "/rest/v1/" + path,
    {
      method: options.method || "GET",
      headers: {
        apikey: service,
        Authorization: "Bearer " + service,
        "Content-Type": "application/json",
        Prefer:
          options.prefer ||
          "return=representation"
      },
      body: options.body
        ? JSON.stringify(options.body)
        : undefined,
      signal: AbortSignal.timeout(12000)
    }
  );

  if (!r.ok) {
    throw new Error(
      "GSC_STORE_FAILED_" + r.status
    );
  }

  const text = await r.text();

  return text ? JSON.parse(text) : [];
}

export async function adminId(req) {
  const hdr = req.headers.authorization || "";

  if (!hdr.startsWith("Bearer ")) {
    return null;
  }

  const token = hdr.slice(7).trim();
  const base = process.env.SUPABASE_URL;
  const key =
    process.env.VITE_SUPABASE_ANON_KEY;
  const email =
    process.env.GSC_ADMIN_EMAIL;

  if (!token || !base || !key || !email) {
    return null;
  }

  const r = await fetch(
    base + "/auth/v1/user",
    {
      headers: {
        apikey: key,
        Authorization: "Bearer " + token
      },
      signal: AbortSignal.timeout(10000)
    }
  );

  if (!r.ok) return null;

  const u = await r.json();

  return u.id &&
    u.email?.toLowerCase() ===
      email.trim().toLowerCase()
    ? u.id
    : null;
}

function stateSecret() {
  const secret =
    process.env.GSC_STATE_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "GSC_STATE_NOT_CONFIGURED"
    );
  }

  return secret;
}

export function makeState(userId) {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      time: Date.now(),
      nonce: randomBytes(24).toString("hex")
    })
  ).toString("base64url");

  const mac = createHmac(
    "sha256",
    stateSecret()
  )
    .update(payload)
    .digest("base64url");

  return payload + "." + mac;
}

export function verifyState(state) {
  if (
    typeof state !== "string" ||
    state.length > 1200
  ) {
    throw new Error("INVALID_STATE");
  }

  const [payload, sig, extra] =
    state.split(".");

  if (!payload || !sig || extra) {
    throw new Error("INVALID_STATE");
  }

  const expected = createHmac(
    "sha256",
    stateSecret()
  )
    .update(payload)
    .digest();

  const received = Buffer.from(
    sig,
    "base64url"
  );

  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    throw new Error("INVALID_STATE");
  }

  const v = JSON.parse(
    Buffer.from(
      payload,
      "base64url"
    ).toString("utf8")
  );

  if (
    typeof v.uid !== "string" ||
    !Number.isFinite(v.time) ||
    Date.now() - v.time > 300000 ||
    v.time > Date.now() + 30000
  ) {
    throw new Error("EXPIRED_STATE");
  }

  return v;
}

export function stateDigest(state) {
  return createHash("sha256")
    .update(state)
    .digest("hex");
}

export async function storePendingState(state) {
  const now = new Date();

  return db(
    TABLE + "?on_conflict=singleton_id",
    {
      method: "POST",
      prefer:
        "resolution=merge-duplicates,return=representation",
      body: {
        singleton_id: 1,
        oauth_state_digest:
          stateDigest(state),
        oauth_state_expires_at:
          new Date(
            now.getTime() + 300000
          ).toISOString(),
        updated_at: now.toISOString()
      }
    }
  );
}

export async function consumeState(state) {
  const filter =
    TABLE +
    "?singleton_id=eq.1" +
    "&oauth_state_digest=eq." +
    stateDigest(state) +
    "&oauth_state_expires_at=gt." +
    encodeURIComponent(
      new Date().toISOString()
    ) +
    "&select=singleton_id";

  const rows = await db(filter, {
    method: "PATCH",
    body: {
      oauth_state_digest: null,
      oauth_state_expires_at: null,
      updated_at:
        new Date().toISOString()
    }
  });

  if (
    !Array.isArray(rows) ||
    rows.length !== 1
  ) {
    throw new Error(
      "STATE_USED_OR_EXPIRED"
    );
  }
}

function encryptionKey() {
  const hex =
    process.env.GSC_ENCRYPTION_KEY || "";

  if (!/^[a-fA-F0-9]{64}$/.test(hex)) {
    throw new Error(
      "GSC_ENCRYPTION_NOT_CONFIGURED"
    );
  }

  return Buffer.from(hex, "hex");
}

export function encrypt(value) {
  const iv = randomBytes(12);

  const cipher = createCipheriv(
    "aes-256-gcm",
    encryptionKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final()
  ]);

  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url")
  ].join(".");
}

export function decrypt(value) {
  const [
    version,
    iv,
    tag,
    ciphertext,
    extra
  ] = (value || "").split(".");

  if (
    version !== "v1" ||
    !iv ||
    !tag ||
    !ciphertext ||
    extra
  ) {
    throw new Error(
      "INVALID_CIPHERTEXT"
    );
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(iv, "base64url")
  );

  decipher.setAuthTag(
    Buffer.from(tag, "base64url")
  );

  return Buffer.concat([
    decipher.update(
      Buffer.from(
        ciphertext,
        "base64url"
      )
    ),
    decipher.final()
  ]).toString("utf8");
}

export async function saveRefreshToken(token) {
  return db(
    TABLE + "?singleton_id=eq.1",
    {
      method: "PATCH",
      body: {
        refresh_token_ciphertext:
          encrypt(token),
        authorized_at:
          new Date().toISOString(),
        updated_at:
          new Date().toISOString()
      }
    }
  );
}

export async function readRefreshToken() {
  const rows = await db(
    TABLE +
      "?singleton_id=eq.1" +
      "&select=refresh_token_ciphertext"
  );

  return rows?.[0]?.refresh_token_ciphertext
    ? decrypt(
        rows[0].refresh_token_ciphertext
      )
    : null;
}
