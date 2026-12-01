import {
  adminId,
  db,
  decrypt,
  readRefreshToken,
  response,
  SITE
} from "./_lib/gsc-secure.js";

function dateUTC(offset) {
  const date = new Date();

  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offset);

  return date.toISOString().slice(0, 10);
}

async function getGoogleCredentials() {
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
    throw new Error("GSC_NOT_CONFIGURED");
  }

  return {
    clientId: config.oauth_client_id,
    clientSecret: decrypt(
      config.oauth_client_secret_ciphertext
    )
  };
}

async function getAccessToken() {
  const credentials =
    await getGoogleCredentials();

  const refreshToken =
    await readRefreshToken();

  if (!refreshToken) {
    throw new Error("GSC_NOT_AUTHORIZED");
  }

  const form = new URLSearchParams({
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token"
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
      signal: AbortSignal.timeout(12000)
    }
  );

  if (!tokenResponse.ok) {
    throw new Error("GSC_TOKEN_REFRESH_FAILED");
  }

  const data = await tokenResponse.json();

  if (!data.access_token) {
    throw new Error("GSC_ACCESS_TOKEN_MISSING");
  }

  return data.access_token;
}

async function queryGoogle(token, dimensions) {
  const endpoint =
    "https://www.googleapis.com/webmasters/v3/sites/" +
    encodeURIComponent(SITE) +
    "/searchAnalytics/query";

  const result = await fetch(endpoint, {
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

  if (!result.ok) {
    throw new Error(
      "GSC_QUERY_FAILED_" + result.status
    );
  }

  const data = await result.json();

  return Array.isArray(data.rows)
    ? data.rows
    : [];
}

function summarize(daily) {
  const totals = daily.reduce(
    (total, row) => {
      const clicks = Number(row.clicks) || 0;
      const impressions =
        Number(row.impressions) || 0;
      const position =
        Number(row.position) || 0;

      total.clicks += clicks;
      total.impressions += impressions;
      total.weightedPosition +=
        position * impressions;

      return total;
    },
    {
      clicks: 0,
      impressions: 0,
      weightedPosition: 0
    }
  );

  return {
    clicks: totals.clicks,
    impressions: totals.impressions,
    ctr: totals.impressions > 0
      ? totals.clicks / totals.impressions
      : 0,
    position: totals.impressions > 0
      ? totals.weightedPosition /
        totals.impressions
      : 0
  };
}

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

    const token = await getAccessToken();

    const [daily, queries, pages] =
      await Promise.all([
        queryGoogle(token, ["date"]),
        queryGoogle(token, ["query"]),
        queryGoogle(token, ["page"])
      ]);

    return response(res, 200, {
      ok: true,
      site: SITE,
      period: {
        start: dateUTC(-30),
        end: dateUTC(-3)
      },
      summary: summarize(daily),
      daily,
      queries,
      pages,
      updatedAt: new Date().toISOString()
    });

  } catch (error) {
    const message = error?.message || "";

    if (
      message === "GSC_NOT_CONFIGURED" ||
      message === "GSC_NOT_AUTHORIZED"
    ) {
      return response(res, 503, {
        error: message
      });
    }

    console.error(
      "[GSC Metrics]",
      message
    );

    return response(res, 502, {
      error: "GSC_METRICS_UNAVAILABLE"
    });
  }
}
