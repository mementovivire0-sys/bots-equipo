// HQ Espejo — trabajador de fondo.
// Recibe lo que leen los lectores (lector_flashscore.js / lector_whoscored.js) y lo sube a Supabase
// con la función espejo_subir() (dashboard/supabase/espejo_hq.sql). Cada 30 s avisa a las pestañas de
// partido para que manden un latido. No mira ninguna otra pestaña ni el historial.
"use strict";

const PREDETERMINADAS = { activo: true, rotar: true, rotarSiempre: false, recargarWs: true, aviso: true };
const MAX_ENVIOS = 20;
const ultimoPorPartido = new Map(); // id → ms del último envío
const pendiente = new Map(); // id → { partido, tabId, resolver[] }

function asegurarAlarma() {
  chrome.alarms.get("latido", (a) => {
    if (!a) chrome.alarms.create("latido", { periodInMinutes: 0.5 });
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  const v = await chrome.storage.local.get(Object.keys(PREDETERMINADAS));
  const faltan = {};
  for (const [k, def] of Object.entries(PREDETERMINADAS)) if (v[k] === undefined) faltan[k] = def;
  if (Object.keys(faltan).length) await chrome.storage.local.set(faltan);
  asegurarAlarma();
});
chrome.runtime.onStartup.addListener(asegurarAlarma);
asegurarAlarma();

async function pestanas() {
  const { pestanas = [] } = await chrome.storage.session.get("pestanas");
  return pestanas;
}

async function registrarPestana(tabId) {
  if (tabId == null) return;
  const ps = await pestanas();
  if (ps.includes(tabId)) return;
  await chrome.storage.session.set({ pestanas: [...ps, tabId].slice(-20) });
  // Que Chrome no «duerma» la pestaña del partido para ahorrar memoria.
  chrome.tabs.update(tabId, { autoDiscardable: false }).catch(() => {});
}

async function quitarPestana(tabId) {
  const ps = await pestanas();
  await chrome.storage.session.set({ pestanas: ps.filter((x) => x !== tabId) });
}

chrome.tabs.onRemoved.addListener((tabId) => quitarPestana(tabId));

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== "latido") return;
  for (const id of await pestanas()) {
    chrome.tabs.sendMessage(id, { tipo: "tick" }).catch(() => quitarPestana(id));
  }
});

async function anotar(p, error) {
  const { envios = {} } = await chrome.storage.local.get("envios");
  const id = `${p.fuente}:${p.partido_id}`;
  envios[id] = {
    fuente: p.fuente,
    local: p.local || (envios[id] && envios[id].local) || "",
    visitante: p.visitante || (envios[id] && envios[id].visitante) || "",
    marcador: p.goles_local != null ? `${p.goles_local}-${p.goles_visitante}` : (envios[id] && envios[id].marcador) || "",
    fase: p.fase || "",
    minuto: p.minuto || "",
    cuando: Date.now(),
    error: error || "",
  };
  const recientes = Object.entries(envios).sort((a, b) => b[1].cuando - a[1].cuando).slice(0, MAX_ENVIOS);
  await chrome.storage.local.set({ envios: Object.fromEntries(recientes) });
}

async function subirAhora(p) {
  const { conexion, activo } = await chrome.storage.local.get(["conexion", "activo"]);
  if (activo === false) return { ok: false, motivo: "en pausa" };
  if (!conexion || !conexion.u || !conexion.k || !conexion.l) {
    await anotar(p, "Falta conectar con HQ");
    return { ok: false, motivo: "falta conectar con HQ (abre la extensión)" };
  }
  try {
    const r = await fetch(`${conexion.u}/rest/v1/rpc/espejo_subir`, {
      method: "POST",
      headers: { apikey: conexion.k, Authorization: `Bearer ${conexion.k}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_llave: conexion.l, p_partido: p }),
    });
    if (!r.ok) {
      const t = (await r.text()).slice(0, 200);
      const motivo = /Llave no v/i.test(t) ? "la llave ya no vale: crea otra en HQ" : `error ${r.status}`;
      await anotar(p, `${motivo} ${t}`);
      return { ok: false, motivo };
    }
    await anotar(p, "");
    return { ok: true };
  } catch (e) {
    await anotar(p, `sin conexión: ${e && e.message}`);
    return { ok: false, motivo: "sin conexión" };
  }
}

/** Como mucho 1 envío cada 2,5 s por partido; si llegan más, sube solo el último. */
function subir(p, tabId) {
  const id = `${p.fuente}:${p.partido_id}`;
  return new Promise((resolver) => {
    const espera = 2500 - (Date.now() - (ultimoPorPartido.get(id) || 0));
    const pend = pendiente.get(id);
    if (pend) {
      pend.partido = p;
      pend.resolver.push(resolver);
      return;
    }
    const item = { partido: p, tabId, resolver: [resolver] };
    pendiente.set(id, item);
    setTimeout(async () => {
      pendiente.delete(id);
      ultimoPorPartido.set(id, Date.now());
      const r = await subirAhora(item.partido);
      item.resolver.forEach((f) => f(r));
    }, Math.max(0, espera));
  });
}

chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  if (msg && msg.tipo === "partido" && msg.partido && sender.tab) {
    registrarPestana(sender.tab.id);
    subir(msg.partido, sender.tab.id).then(responder);
    return true;
  }
  return false;
});
