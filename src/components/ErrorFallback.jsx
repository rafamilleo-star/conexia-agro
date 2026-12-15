// Tela mostrada quando o app quebra para alguém. O erro já foi enviado ao Sentry
// pelo ErrorBoundary antes desta tela aparecer.
import React from "react";
import { BRAND } from "../config/brand.js";

export default function ErrorFallback({ eventId }) {
  const shortId = eventId ? String(eventId).slice(0, 8) : null;
  return (
    <div
      role="alert"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "#06060B",
        color: "#F4F4F7",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div style={{ maxWidth: 420, textAlign: "center" }}>
        <div style={{ fontSize: 13, letterSpacing: 2, opacity: 0.6, marginBottom: 16 }}>{BRAND.name}</div>
        <h1 style={{ fontSize: 22, fontWeight: 600, margin: "0 0 12px" }}>Algo deu errado por aqui</h1>
        <p style={{ fontSize: 15, lineHeight: 1.5, opacity: 0.8, margin: "0 0 24px" }}>
          Já fomos avisados e vamos corrigir. Seus dados continuam salvos. Recarregue a página para continuar.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            background: "#F4F4F7",
            color: "#06060B",
            border: "none",
            borderRadius: 999,
            padding: "12px 28px",
            fontSize: 15,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Recarregar
        </button>
        <p style={{ fontSize: 12, opacity: 0.5, marginTop: 24 }}>
          Se continuar, escreva para {BRAND.supportEmail}
          {shortId ? ` e cite o código ${shortId}` : ""}.
        </p>
      </div>
    </div>
  );
}
