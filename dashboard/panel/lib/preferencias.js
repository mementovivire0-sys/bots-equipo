// Preferencias personales de HeadQuarters (guardadas por usuario en localStorage).
// Se editan desde /configuracion (estilo Shopify) y aplican en /senales, /bots y Marco.

export const PREFS_DEFECTO = {
  alertasSonorasEv: true,
  casaPorDefecto: "KingDeportes",
  fraccionKelly: 0.25,
  ocultarCaducadas: true,
  gruposOcultos: [],
  tema: "claro",
  metaBankroll: 1500,
};

export function aplicarTemaDocumento(tema) {
  if (typeof document === "undefined") return;
  const val = tema === "oscuro" ? "oscuro" : "claro";
  document.documentElement.dataset.tema = val;
}

function claveDe(usuarioId) {
  return `hq_prefs_v1_${usuarioId || "anon"}`;
}

export function leerPreferencias(usuarioId) {
  if (typeof window === "undefined") return { ...PREFS_DEFECTO };
  try {
    const raw = localStorage.getItem(claveDe(usuarioId));
    if (!raw) return { ...PREFS_DEFECTO };
    return { ...PREFS_DEFECTO, ...JSON.parse(raw) };
  } catch {
    return { ...PREFS_DEFECTO };
  }
}

export function guardarPreferencias(usuarioId, parcial) {
  const actual = leerPreferencias(usuarioId);
  const siguiente = { ...actual, ...parcial };
  if (parcial?.tema) aplicarTemaDocumento(siguiente.tema);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(claveDe(usuarioId), JSON.stringify(siguiente));
      window.dispatchEvent(new CustomEvent("hq:prefs", { detail: siguiente }));
    } catch {}
  }
  return siguiente;
}
