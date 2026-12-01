const SITE = "https://www.iagrosolucoes.com/";

function reply(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

function dateUTC(offset) {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

async function checkAdmin(req) {
  const header = req.headers.authorization || "";

  if (!header.startsWith("Bearer ")) return false;

  const token = header.slice(7).trim();
  const url = process.env.SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  const adminEmail = process.env.GSC_ADMIN_EMAIL;

  if (!token || !url || !key || !adminEmail) {
    return false;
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

  if (!response.ok) return false;

  const user = await response.json();

  return (
    user.email &&
    user.email.toLowerCase() ===
    adminEmail.trim().toLowerCase()
  );
}

async function getGoogleToken() {
  const required = [
    "GSC_CLIENT_ID",
    "GSC_CLIENT_SECRET",
    "GSC_REFRESH_TOKEN"
  ];

  if (required.some(k => !process.env[k])) {
    throw new Error("GSC_NOT_CONFIGURED");
  }

  const body = new URLSearchParams({
    client_id: process.env.GSC_CLIENT_ID,
    client_secret: process.env.GSC_CLIENT_SECRET,
    refresh_token: process.env.GSC_REFRESH_TOKEN,
    grant_type: "refresh_token"
  });

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body,
      signal: AbortSignal.timeout(10000)
    }
  );

  if (!response.ok) {
    throw new Error("GOOGLE_AUTH_FAILED");
  }

  const result = await response.json();

  if (!result.access_token) {
    throw new Error("GOOGLE_TOKEN_MISSING");
  }

  return result.access_token;
}

async function queryGoogle(token, dimensions) {
  const endpoint =
    "https://www.googleapis.com/webmasters/v3/sites/" +
    encodeURIComponent(SITE) +
    "/searchAnalytics/query";

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      startDate: dateUTC(-30),
      endDate: dateUTC(-3),
      dimensions,
      rowLimit: 100,
      dataState: "final"
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error("SEARCH_CONSOLE_QUERY_FAILED");
  }

  const result = await response.json();

  return result.rows || [];
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return reply(res, 405, {
      error: "METHOD_NOT_ALLOWED"
    });
  }

  try {
    const authorized = await checkAdmin(req);

    if (!authorized) {
      return reply(res, 403, {
        error: "ACCESS_DENIED"
      });
    }

    if (
      !process.env.GSC_CLIENT_ID ||
      !process.env.GSC_CLIENT_SECRET ||
      !process.env.GSC_REFRESH_TOKEN
    ) {
      return reply(res, 503, {
        error: "GSC_NOT_CONFIGURED"
      });
    }

    const token = await getGoogleToken();

    const [daily, queries, pages] = await Promise.all([
      queryGoogle(token, ["date"]),
      queryGoogle(token, ["query"]),
      queryGoogle(token, ["page"])
    ]);

    const summary = daily.reduce(
      (total, row) => {
        total.clicks += row.clicks || 0;
        total.impressions += row.impressions || 0;
        total.weightedPosition +=
          (row.position || 0) * (row.impressions || 0);

        return total;
      },
      {
        clicks: 0,
        impressions: 0,
        weightedPosition: 0
      }
    );

    return reply(res, 200, {
      ok: true,
      site: SITE,
      period: {
        start: dateUTC(-30),
        end: dateUTC(-3)
      },
      summary: {
        clicks: summary.clicks,
        impressions: summary.impressions,
        ctr: summary.impressions
          ? summary.clicks / summary.impressions
          : 0,
        position: summary.impressions
          ? summary.weightedPosition / summary.impressions
          : 0
      },
      daily,
      queries,
      pages
    });

  } catch (error) {
    console.error(
      "[Search Console]",
      error.message
    );

    return reply(res, 502, {
      error: "METRICS_UNAVAILABLE"
    });
  }
}
