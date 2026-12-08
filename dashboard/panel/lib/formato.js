// Formatos comunes (dinero, porcentajes, fechas). Cambia MONEDA/IDIOMA aquí y cambia en todo el panel.

export const IDIOMA = "es-ES";
export const MONEDA = "USD";
export const ZONA = "America/Los_Angeles";

const fmtDinero = new Intl.NumberFormat(IDIOMA, { style: "currency", currency: MONEDA, maximumFractionDigits: 2 });
const fmtNumero = new Intl.NumberFormat(IDIOMA, { maximumFractionDigits: 2 });

export function dinero(v, conSigno = false) {
  const s = fmtDinero.format(v);
  return conSigno && v > 0 ? "+" + s : s;
}

export function numero(v) {
  return fmtNumero.format(v);
}

export function pct(v, conSigno = false) {
  const s = fmtNumero.format(Math.round(v * 1000) / 10) + " %";
  return conSigno && v > 0 ? "+" + s : s;
}

export function unidades(v) {
  return fmtNumero.format(v) + " u";
}

export function fecha(iso, conHora = true) {
  const d = new Date(iso);
  const opciones = conHora
    ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ZONA }
    : { day: "numeric", month: "short", year: "numeric", timeZone: ZONA };
  return new Intl.DateTimeFormat(IDIOMA, opciones).format(d);
}

export function hora(iso) {
  return new Intl.DateTimeFormat(IDIOMA, { hour: "2-digit", minute: "2-digit", timeZone: ZONA }).format(new Date(iso));
}

// "hace 5 min" relativo a una fecha fija (evita que servidor y navegador muestren cosas distintas).
export function hace(iso, ahora) {
  const s = Math.max(0, (new Date(ahora) - new Date(iso)) / 1000);
  if (s < 60) return "hace un momento";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return `hace ${Math.round(s / 86400)} d`;
}

export function iniciales(nombre) {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

// Color estable por texto (para avatares y miniaturas).
export function colorDe(texto) {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 45% 42%)`;
}
