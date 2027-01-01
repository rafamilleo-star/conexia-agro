# Prévia do painel do gestor

Página solta com o `PainelGestor` e os dados fictícios da AgroVale (contas de teste @conexia.dev), para ver o visual no celular sem entrar no app.

```
npx vite build --config scripts/preview-painel/vite.config.mjs
node scripts/preview-painel/inline.mjs /tmp/preview-painel-dist /tmp/previa-painel.html
```

Não entra no app nem no deploy: o build da Vercel usa só o `vite.config.js` da raiz.
