const SITE = 'https://www.iagrosolucoes.com/';

const reply = (res, status, body) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  return res.status(status).json(body);
};

const dateUTC = (offset) => {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

async function checkAdmin(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : '';

  const url = process.env.SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  const adminEmail = process.env.GSC_ADMIN_EMAIL;

  if (!token || !url || !key || !adminEmail) {
    return false;
  }

  const response = await fetch(${url}/auth/v1/user, {
    headers: {
      apikey: key,
      Authorization: Bearer ${token}
    },
    signal: AbortSignal.timeout(10000)
  });

  if (!response.ok) return false;

  const user = await response.json();

  return user?.email?.toLowerCase() ===
    adminEmail.trim().toLowerCase();
}

async function googleToken() {
  const params = new URLSearchParams({
    client_id: process.env.GSC_CLIENT_ID,
    client_secret: process.env.GSC_CLIENT_SECRET,
    refresh_token: process.env.GSC_REFRESH_TOKEN,
    grant_type: 'refresh_token'
  });

  const response = await fetch(
    'https://oauth2.googleapis.com/token',
    {
      method: 'POST',
      headers: {
        'Content-Type':
          'application/x-www-form-urlencoded'
      },
      body: params,
      signal: AbortSignal.timeout(10000)
    }
  );

  if (!response.ok) {
    throw new Error('GOOGLE_AUTH_FAILED');
  }

  const data = await response.json();
  if (!data.access_token) {
    throw new Error('GOOGLE_TOKEN_MISSING');
  }
  return data.access_token;
}

async function queryGoogle(token, dimensions) {
  const site = encodeURIComponent(SITE);
  const response = await fetch(
    https://www.googleapis.com/webmasters/v3/sites/${site}/searchAnalytics/query,
    {
      method: 'POST',
      headers: {
        Authorization: Bearer ${token},
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        startDate: dateUTC(-30),
        endDate: dateUTC(-3),
        dimensions,
        rowLimit: 100,
        dataState: 'final'
      }),
      signal: AbortSignal.timeout(15000)
    }
  );

  if (!response.ok) {
    throw new Error('SEARCH_CONSOLE_QUERY_FAILED');
  }

  const data = await response.json();
  return data.rows || [];
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return reply(res, 405, {
      error: 'METHOD_NOT_ALLOWED'
    });
  }

  try {
    const authorized = await checkAdmin(req);

    if (!authorized) {
      return reply(res, 403, {
        error: 'ACCESS_DENIED'
      });
    }

    const required = [
      'GSC_CLIENT_ID',
      'GSC_CLIENT_SECRET',
      'GSC_REFRESH_TOKEN'
    ];

    if (required.some(k => !process.env[k])) {
      return reply(res, 503, {
        error: 'GSC_NOT_CONFIGURED'
      });
    }

    const token = await googleToken();

    const [daily, queries, pages] =
      await Promise.all([
        queryGoogle(token, ['date']),
        queryGoogle(token, ['query']),
        queryGoogle(token, ['page'])
      ]);

    const total = daily.reduce((acc, row) => {
      acc.clicks += row.clicks || 0;
      acc.impressions += row.impressions || 0;
      acc.positionWeighted +=
        (row.position || 0) * (row.impressions || 0);
      return acc;
    }, {
      clicks: 0,
      impressions: 0,
      positionWeighted: 0
    });

    return reply(res, 200, {
      ok: true,
      site: SITE,
      period: {
        start: dateUTC(-30),
        end: dateUTC(-3)
      },
      summary: {
        clicks: total.clicks,
        impressions: total.impressions,
        ctr: total.impressions
          ? total.clicks / total.impressions
          : 0,
        position: total.impressions
          ? total.positionWeighted /
            total.impressions
          : 0
      },
      daily,
      queries,
      pages
    });

  } catch (err) {
    console.error(
      '[search-console-metrics]',
      err?.message || 'UNKNOWN_ERROR'
    );

    return reply(res, 502, {
      error: 'METRICS_UNAVAILABLE'
    });
  }
}
