// Mercados de la Jugada del día y cómo se decide si van ganados (como jugada_dia.decidir de ASIGNADORbot).
// Lo usan la página (lista para elegir) y lib/partido_espn.js (servidor).

// Mercados que la tarjeta sabe seguir sola («cómo va nuestra jugada»). Lo demás: «mercado que no sé seguir solo».
export const MERCADOS = [
  { tipo: "ganador_local", texto: "1 · Gana el local" },
  { tipo: "empate", texto: "X · Empate" },
  { tipo: "ganador_visitante", texto: "2 · Gana el visitante" },
  { tipo: "doble_local", texto: "1X · Local o empate" },
  { tipo: "doble_visitante", texto: "X2 · Visitante o empate" },
  { tipo: "over", texto: "Más de … goles", linea: true },
  { tipo: "under", texto: "Menos de … goles", linea: true },
  { tipo: "ambos_marcan", texto: "Ambos marcan: sí" },
  { tipo: "ambos_no", texto: "Ambos marcan: no" },
  { tipo: "otro", texto: "Otro (no se sigue solo)" },
];

/** ganada / perdida / nula / null (mercado que no se sabe seguir). gl/gv = goles del local/visitante de la jugada. */
export function decidir(j, gl, gv) {
  const tipo = String(j.tipo || "otro").toLowerCase();
  const tot = gl + gv;
  if (tipo === "over" || tipo === "under") {
    const L = parseFloat(String(j.linea ?? "").replace(",", "."));
    if (!Number.isFinite(L)) return null;
    if (tot === L) return "nula";
    return (tipo === "over" ? tot > L : tot < L) ? "ganada" : "perdida";
  }
  const tabla = {
    ganador_local: gl > gv, ganador_visitante: gv > gl, empate: gl === gv,
    ambos_marcan: gl > 0 && gv > 0, ambos_no: !(gl > 0 && gv > 0),
    doble_local: gl >= gv, doble_visitante: gv >= gl,
  };
  return tipo in tabla ? (tabla[tipo] ? "ganada" : "perdida") : null;
}

export function textoMercado(j) {
  const m = MERCADOS.find((x) => x.tipo === j.tipo);
  if (!m) return j.mercado || "";
  return m.linea ? m.texto.replace("…", String(j.linea ?? "?")) : m.texto;
}

