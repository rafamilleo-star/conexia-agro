import {
  adminId,
  db,
  decrypt,
  readRefreshToken,
  response,
  SITE
} from "./_lib/gsc-secure.js";

// Últimos 28 dias até ontem (UTC).
const START = -28;
const END = -1;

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

async function listProperties(token) {
  const r = await fetch(
    "https://www.googleapis.com/webmasters/v3/sites",
    {
      headers: {
        Authorization: "Bearer " + token
      },
      signal: AbortSignal.timeout(12000)
    }
  );
  if (!r.ok) {
    throw new Error("GSC_SITES_LIST_" + r.status);
  }
  const data = await r.json();
  const allowed = [
    "sc-domain:iagrosolucoes.com",
    "https://www.iagrosolucoes.com/",
    "https://iagrosolucoes.com/"
  ];
  return (data.siteEntry || [])
    .filter(x => x.permissionLevel !== "siteUnverifiedUser")
    .map(x => x.siteUrl)
    .filter(x => allowed.includes(x));
}

async function queryGoogle(token, site, dimensions) {
  const endpoint =
    "https://www.googleapis.com/webmasters/v3/sites/" +
    encodeURIComponent(site) +
    "/searchAnalytics/query";

  const result = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      startDate: dateUTC(START),
      endDate: dateUTC(END),
      dimensions,
      rowLimit: 100,
      // "all" inclui os dias mais recentes, que o Google ainda não fechou;
      // com "final" os últimos 2 a 3 dias ficavam de fora.
      dataState: "all"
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


    const properties = await listProperties(token);

    if (!properties.length) {
      return response(res, 404, {
        error: "GSC_PROPERTY_NOT_FOUND"
      });
    }

    const results = await Promise.allSettled(
      properties.map(async site => ({
        site,
        daily: await queryGoogle(token, site, ["date"])
      }))
    );

    const valid = results
      .filter(x => x.status === "fulfilled")
      .map(x => x.value);

    if (!valid.length) {
      throw new Error("GSC_NO_READABLE_PROPERTIES");
    }

    const impressions = rows =>
      rows.reduce(
        (n, row) => n + (Number(row.impressions) || 0),
        0
      );

    valid.sort(
      (a, b) =>
        impressions(b.daily) - impressions(a.daily)
    );

    const clicks = rows =>
      rows.reduce(
        (n, row) => n + (Number(row.clicks) || 0),
        0
      );

    const chosen = valid[0];
    const daily = chosen.daily;

    const [queries, pages] = await Promise.all([
      queryGoogle(token, chosen.site, ["query"]),
      queryGoogle(token, chosen.site, ["page"])
    ]);


    return response(res, 200, {
      ok: true,
      site: chosen.site,
      availableProperties: properties,
      // Total de cada propriedade lida, para mostrar que a escolhida é a de mais impressões.
      propertyTotals: valid.map(v => ({
        site: v.site,
        impressions: impressions(v.daily),
        clicks: clicks(v.daily)
      })),
      unreadableProperties: properties.length - valid.length,
      hasData: daily.length > 0 && impressions(daily) > 0,
      period: {
        start: dateUTC(START),
        end: dateUTC(END)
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
