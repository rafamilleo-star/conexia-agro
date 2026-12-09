import React from "react";

/**
 * CONÉXIA — Viabilidade Financeira
 * Acesso exclusivo ao administrador.
 *
 * Requer o arquivo:
 * public/conexia_metricas_financeiras.html
 */

export default function MetricasFinanceiras() {
  return (
    <section
      aria-label="Viabilidade financeira do CONÉXIA"
      style={{
        width: "100%",
        minWidth: 0,
      }}
    >
      <iframe
        title="CONÉXIA — Métricas Financeiras"
        src="/conexia_metricas_financeiras.html"
        loading="lazy"
        referrerPolicy="no-referrer"
        style={{
          display: "block",
          width: "100%",
          minHeight: "1900px",
          border: 0,
          borderRadius: 16,
          background: "#f4f7f5",
        }}
      />
    </section>
  );
}
