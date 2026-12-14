/* Origem do visitante da CONÉXIA.
   Guarda no navegador de onde a pessoa veio (clique de anúncio, UTM, site de origem)
   e a primeira página em que ela chegou. O cadastro lê esse registro e grava junto
   com a conta, para a página de métricas mostrar cadastros por origem.
   Regras:
   - Um clique com gclid/gbraid/wbraid ou UTM sempre substitui o registro anterior.
   - Sem esses parâmetros, o primeiro registro é mantido (navegar entre páginas não apaga a origem).
   - O registro vale por 90 dias. */
(function () {
  try {
    var KEY = "conexia_origem";
    var MAX_AGE = 90 * 24 * 60 * 60 * 1000;
    var NAMES = ["gclid", "gbraid", "wbraid", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
    var params = new URLSearchParams(window.location.search);
    var origem = {};
    var temClique = false;
    for (var i = 0; i < NAMES.length; i++) {
      var v = params.get(NAMES[i]);
      if (v) { origem[NAMES[i]] = String(v).slice(0, 200); temClique = true; }
    }
    var anterior = null;
    try { anterior = JSON.parse(window.localStorage.getItem(KEY) || "null"); } catch (e) { anterior = null; }
    if (anterior && (typeof anterior.ts !== "number" || Date.now() - anterior.ts > MAX_AGE)) anterior = null;
    if (!temClique && anterior) return;
    var referrer = "";
    try {
      if (document.referrer) {
        var host = new URL(document.referrer).hostname;
        if (host && host !== window.location.hostname) referrer = host.slice(0, 120);
      }
    } catch (e) { referrer = ""; }
    origem.landing = String(window.location.pathname || "/").slice(0, 200);
    if (referrer) origem.referrer = referrer;
    origem.ts = Date.now();
    window.localStorage.setItem(KEY, JSON.stringify(origem));
  } catch (e) { /* sem localStorage: segue sem origem */ }
})();
