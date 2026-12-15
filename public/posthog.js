/* PostHog nas páginas estáticas da CONÉXIA (perguntas e conteúdo sobre networking).
   Mede páginas vistas e cliques, para o funil página de pergunta -> cadastro -> diagnóstico.
   Sem gravação de sessão e sem dado pessoal. O id anônimo fica no navegador e é o mesmo
   que o app usa, então o PostHog liga a página de origem ao cadastro.
   Só liga no domínio de produção (prévias e testes locais ficam fora). */
(function () {
  try {
    if (!/(^|\.)iagrosolucoes\.com$/.test(window.location.hostname)) return;
    if (window.posthog && window.posthog.__loaded) return;
    var fila = [];
    fila._i = [[
      "phc_mKDD6Mi7fhAevF62h8Zz4eGQfNQUt2Z34yKaXwCrqWL5",
      {
        api_host: "https://us.i.posthog.com",
        capture_pageview: true,
        capture_pageleave: true,
        autocapture: true,
        disable_session_recording: true,
        person_profiles: "identified_only"
      },
      "posthog"
    ]];
    fila.people = [];
    window.posthog = fila;
    var s = document.createElement("script");
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = "https://us-assets.i.posthog.com/static/array.js";
    document.head.appendChild(s);
  } catch (e) { /* medição nunca atrapalha a página */ }
})();
