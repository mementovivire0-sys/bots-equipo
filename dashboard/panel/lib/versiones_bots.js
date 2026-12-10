// HQ → Bots: qué versión corre cada bot, si va atrasado y si se actualiza solo.
// Los datos llegan en el latido de cada bot: bots_estado.version y bots_estado.ejecucion
// (lo escribe herramientas/actualizador.py en el PC del bot; ver cerebro/conceptos/Actualizador automático.md).
// Funciones puras, sin React ni Supabase: las prueba dashboard/tests/test_versiones_bots.py con Node.

const MIN_SIN_REVISAR = 20; // el actualizador mira GitHub cada 3 min: 20 min sin mirar = algo pasa

export function versionValida(v) {
  return /^\d+(\.\d+)*$/.test(String(v ?? "").trim());
}

// 1 si a > b, -1 si a < b, 0 si iguales, null si alguna no se puede comparar.
export function compararVersiones(a, b) {
  if (!versionValida(a) || !versionValida(b)) return null;
  const pa = String(a).trim().split(".").map(Number);
  const pb = String(b).trim().split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

// Qué bot es (módulo del repo). Los bots viejos no lo dicen: se deduce del id o del nombre.
export function moduloDeBot(bot) {
  const m = bot?.ejecucion?.modulo;
  if (m) return m;
  const t = `${bot?.bot_id || ""} ${bot?.nombre || ""}`.toLowerCase();
  if (t.includes("analista")) return "analista_apuestas";
  if (t.includes("lector") || t.includes("jugada")) return "lector_jugadas";
  if (t.includes("asistente") || t.includes("boleto")) return "asistente_boleto";
  if (t.includes("copy")) return "copytrading";
  return bot?.bot_id || "?";
}

// La última versión APROBADA de cada módulo. Solo la cuentan los bots con actualizador automático:
// ellos miran main en GitHub y solo cuentan versiones publicadas con las pruebas en verde.
// (Un bot abierto a mano puede correr código sin publicar: su versión no sirve de referencia.)
export function ultimasVersiones(bots) {
  const res = {};
  for (const b of bots || []) {
    const ej = b?.ejecucion;
    if (ej?.modo !== "automatico") continue;
    const modulo = moduloDeBot(b);
    for (const v of [ej.version_disponible, ej.version, b.version]) {
      if (!versionValida(v)) continue;
      if (!res[modulo] || compararVersiones(v, res[modulo]) === 1) res[modulo] = String(v).trim();
    }
  }
  return res;
}

function minutosDesde(iso, ahoraMs) {
  const t = Date.parse(iso || "");
  return Number.isNaN(t) ? null : Math.max(0, (ahoraMs - t) / 60000);
}

export function estadoVersionBot(bot, ultimas, ahoraMs = Date.now()) {
  const ej = bot?.ejecucion || null;
  const modo = ej?.modo === "automatico" ? "automatico" : ej?.modo === "manual" ? "manual" : "desconocido";
  const modulo = moduloDeBot(bot);
  const ultima = (ultimas || {})[modulo] || null;
  const version = bot?.version || ej?.version || "?";
  const cmp = ultima ? compararVersiones(version, ultima) : null;
  const atrasado = cmp === -1;

  let tono = "";
  let etiqueta = "Sin referencia";
  if (atrasado) {
    tono = "critico";
    etiqueta = `Atrasado · la última es v${ultima}`;
  } else if (cmp !== null) {
    tono = "exito";
    etiqueta = "Al día";
  }

  let actualizacion;
  if (modo === "automatico") {
    const min = minutosDesde(ej.revisado_en, ahoraMs);
    const detalle = String(ej.detalle || "").trim();
    if (min !== null && min > MIN_SIN_REVISAR) {
      actualizacion = { tono: "atencion", texto: `Se actualiza solo, pero no mira GitHub desde hace ${Math.round(min)} min.` };
    } else if (ej.estado === "error") {
      actualizacion = { tono: "critico", texto: detalle || "El actualizador tiene un problema." };
    } else if (["fallo", "sin_red", "pruebas_rojas"].includes(ej.estado)) {
      actualizacion = { tono: "atencion", texto: detalle || "El actualizador no pudo poner la versión nueva." };
    } else if (["esperando_pruebas", "probando", "actualizando"].includes(ej.estado)) {
      actualizacion = { tono: "info", texto: detalle || "Actualizándose…" };
    } else {
      actualizacion = { tono: "exito", texto: "Se actualiza solo cuando alguien publica (con las pruebas en verde)." };
    }
    if (atrasado && actualizacion.tono === "info") tono = "atencion"; // se está poniendo al día ahora mismo
  } else if (modo === "manual") {
    actualizacion = { tono: "atencion", texto: "Se actualiza a mano: falta instalar el actualizador automático en ese PC." };
  } else {
    actualizacion = {
      tono: "atencion",
      texto: "Bot con versión antigua: no dice si se actualiza solo. Instala el actualizador automático en ese PC.",
    };
  }

  return { version, commit: ej?.commit || null, modo, modulo, ultima, atrasado, tono, etiqueta, actualizacion };
}

// Resumen para el aviso de arriba de la página: qué bots van atrasados.
export function botsAtrasados(bots, ahoraMs = Date.now()) {
  const ultimas = ultimasVersiones(bots);
  return (bots || [])
    .map((b) => ({ bot: b, v: estadoVersionBot(b, ultimas, ahoraMs) }))
    .filter((x) => x.v.atrasado);
}
