// Cadastros por origem e custo por cadastro (somente para o admin das métricas).
// GET  /api/signup-attribution?mes=AAAA-MM  -> cadastros do mês por canal, palavra-chave e primeira página
// GET  /api/signup-attribution?detalhe=1    -> também o canal de cada conta real e o gasto salvo de cada mês
// POST /api/signup-attribution {mes, valor} -> grava o gasto do mês no Google Ads, digitado pelo admin
//
// A origem vem dos dados da conta (user_metadata.origem), gravados no cadastro a partir de /origem.js.
// O gasto fica em page_events (event_type "ad_spend_month", do próprio admin): vale o último valor do mês.
import { adminId, db, response } from "./_lib/gsc-secure.js";

// Contas de teste, fora da contagem (mesma lista do app).
const ADMIN_EMAILS = ["rafaelmilleo@yahoo.com.br", "rafamilleo@gmail.com"];
const BUSCADORES = /(^|\.)(google|bing|yahoo|duckduckgo|ecosia|yandex|search\.brave)\./i;

function mesSaoPaulo(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCHours(d.getUTCHours() - 3);
  return d.toISOString().slice(0, 7);
}

function mesAtual() {
  return mesSaoPaulo(new Date().toISOString());
}

function canal(o) {
  if (!o || typeof o !== "object") return "Sem marcação (antes da medição)";
  const src = String(o.utm_source || "").toLowerCase();
  const med = String(o.utm_medium || "").toLowerCase();
  if (o.gclid || o.gbraid || o.wbraid || (src === "google" && /^(cpc|ppc|paid|paidsearch)$/.test(med))) {
    return "Google Ads";
  }
  if (src) return med ? src + " / " + med : src;
  if (o.referrer && BUSCADORES.test(o.referrer)) return "Busca orgânica";
  if (o.referrer) return "Outro site: " + o.referrer;
  return "Direto";
}

function contar(map, chave) {
  map.set(chave, (map.get(chave) || 0) + 1);
}

function lista(map, campo) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .map(([k, n]) => ({ [campo]: k, cadastros: n }));
}

async function usuarios() {
  const base = process.env.SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_KEY;
  if (!base || !service) throw new Error("SUPABASE_SERVER_NOT_CONFIGURED");
  const todos = [];
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(base + "/auth/v1/admin/users?page=" + page + "&per_page=1000", {
      headers: { apikey: service, Authorization: "Bearer " + service },
      signal: AbortSignal.timeout(12000)
    });
    if (!r.ok) throw new Error("AUTH_USERS_FAILED_" + r.status);
    const body = await r.json();
    const users = Array.isArray(body?.users) ? body.users : [];
    todos.push(...users);
    if (users.length < 1000) break;
  }
  return todos;
}

async function gastos() {
  const rows = await db(
    "page_events?event_type=eq.ad_spend_month&select=metadata,created_at&order=created_at.desc&limit=500"
  );
  const porMes = {};
  for (const r of rows || []) {
    const mes = r?.metadata?.mes;
    const valor = Number(r?.metadata?.valor);
    if (typeof mes === "string" && /^\d{4}-\d{2}$/.test(mes) && !(mes in porMes) && Number.isFinite(valor)) {
      porMes[mes] = valor;
    }
  }
  return porMes;
}

export default async function handler(req, res) {
  let admin;
  try {
    admin = await adminId(req);
  } catch {
    admin = null;
  }
  if (!admin) return response(res, 403, { error: "Acesso restrito ao admin." });

  try {
    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const mes = String(body.mes || "");
      const valor = Math.round(Number(String(body.valor ?? "").replace(",", ".")) * 100) / 100;
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return response(res, 400, { error: "Mês inválido." });
      if (!Number.isFinite(valor) || valor < 0 || valor > 1000000) return response(res, 400, { error: "Valor inválido." });
      await db("page_events", {
        method: "POST",
        prefer: "return=minimal",
        body: { user_id: admin, event_type: "ad_spend_month", tab_name: "metrics", metadata: { mes, valor, moeda: "BRL" } }
      });
      return response(res, 200, { ok: true, mes, valor });
    }

    if (req.method !== "GET") return response(res, 405, { error: "Método não permitido." });

    const pedido = String(req.query?.mes || "");
    const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : mesAtual();

    const [users, gastoPorMes] = await Promise.all([usuarios(), gastos()]);
    const reais = users.filter(u => !ADMIN_EMAILS.includes(String(u.email || "").toLowerCase()));

    const meses = new Set();
    let primeiraMarcacao = null;
    for (const u of reais) {
      meses.add(mesSaoPaulo(u.created_at));
      const o = u?.user_metadata?.origem;
      if (o && (!primeiraMarcacao || u.created_at < primeiraMarcacao)) primeiraMarcacao = u.created_at;
    }

    const doMes = reais.filter(u => mesSaoPaulo(u.created_at) === mes);
    const porCanal = new Map();
    const porPalavra = new Map();
    const porPagina = new Map();
    let ads = 0;
    for (const u of doMes) {
      const o = u?.user_metadata?.origem;
      const c = canal(o);
      contar(porCanal, c);
      if (c === "Google Ads") {
        ads++;
        contar(porPalavra, o.utm_term ? String(o.utm_term) : "(sem palavra-chave na URL)");
      }
      if (o && o.landing) contar(porPagina, String(o.landing));
    }

    const gasto = Object.prototype.hasOwnProperty.call(gastoPorMes, mes) ? gastoPorMes[mes] : null;

    return response(res, 200, {
      mes,
      meses: [...meses].filter(Boolean).sort().reverse(),
      totalCadastros: doMes.length,
      cadastrosGoogleAds: ads,
      gastoGoogleAds: gasto,
      custoPorCadastroGoogleAds: gasto !== null && ads > 0 ? Math.round((gasto / ads) * 100) / 100 : null,
      primeiraMarcacao,
      porCanal: lista(porCanal, "canal"),
      porPalavra: lista(porPalavra, "palavra"),
      porPagina: lista(porPagina, "pagina"),
      // Com ?detalhe=1: o canal de cada conta real (só id e canal) e o gasto salvo por mês,
      // para o painel de viabilidade filtrar por origem.
      ...(String(req.query?.detalhe || "") === "1"
        ? { canalPorUsuario: reais.map(u => ({ id: u.id, canal: canal(u?.user_metadata?.origem) })), gastoPorMes }
        : {})
    });
  } catch (e) {
    const msg = String(e?.message || "");
    console.error("[signup-attribution]", msg);
    // A lista de contas vem do Auth do Supabase; quando ela falha, o painel diz isso em vez de um erro genérico.
    const error = msg.startsWith("AUTH_USERS_FAILED_")
      ? "O Supabase não conseguiu listar as contas (erro " + msg.slice(18) + "), então a origem dos cadastros não pôde ser montada."
      : "Falha ao montar os dados de origem.";
    return response(res, 500, { error });
  }
}
