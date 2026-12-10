// HQ Espejo — trabajador de fondo.
// Recibe lo que leen los lectores (lector_flashscore.js / lector_whoscored.js) y lo sube a Supabase
// con la función espejo_subir() (dashboard/supabase/espejo_hq.sql). Cada 30 s avisa a las pestañas de
// partido para que manden un latido. No mira ninguna otra pestaña ni el historial.
"use strict";

const PREDETERMINADAS = { activo: true, rotar: true, rotarSiempre: false, recargarWs: true, aviso: true, pedidos: true };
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
  revisarPedidos();
});

// ---------------------------------------------------------------- pedidos del Analista (v0.18.0)
// El bot deja en espejo_pedidos «quiero Lyon vs Union SG». Aquí se toma uno cada vez, se abre
// Flashscore en una pestaña de fondo (sin quitarte la tuya), buscador_flashscore.js encuentra el
// partido, lector_flashscore.js lo lee entero y al terminar se cierra la pestaña sola.
const MAX_PEDIDO_MS = 150e3;
let tomando = false;

async function rpc(nombre, cuerpo) {
  const { conexion } = await chrome.storage.local.get("conexion");
  if (!conexion || !conexion.u || !conexion.k || !conexion.l) throw new Error("falta conectar con HQ");
  const r = await fetch(`${conexion.u}/rest/v1/rpc/espejo_${nombre}`, { // solo funciones espejo_*
    method: "POST",
    headers: { apikey: conexion.k, Authorization: `Bearer ${conexion.k}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_llave: conexion.l, ...cuerpo }),
  });
  if (!r.ok) throw new Error(`espejo_${nombre}: ${r.status} ${(await r.text()).slice(0, 150)}`);
  return r.json();
}

async function pedidoActual() {
  const { pedido = null } = await chrome.storage.session.get("pedido");
  return pedido;
}

async function guardarPedido(p) {
  await chrome.storage.session.set({ pedido: p });
}

async function cerrarPedido(p, estado, nota, cerrarPestana = true) {
  if (!p) return;
  await chrome.storage.session.remove("pedido");
  try {
    await rpc("cerrar_pedido", { p_id: p.id, p_estado: estado, p_partido: p.partido || "", p_nota: (nota || "").slice(0, 200) });
  } catch (e) { /* el bot lo da por caducado solo */ }
  if (cerrarPestana && p.tabId != null) chrome.tabs.remove(p.tabId).catch(() => {});
  setTimeout(revisarPedidos, 1500); // ¿hay otro en cola?
}

async function revisarPedidos() {
  if (tomando) return;
  tomando = true;
  try {
    const { activo, pedidos, conexion } = await chrome.storage.local.get(["activo", "pedidos", "conexion"]);
    if (activo === false || pedidos === false || !conexion) return;
    const actual = await pedidoActual();
    if (actual) {
      if (Date.now() - actual.desde > MAX_PEDIDO_MS) await cerrarPedido(actual, actual.partido ? "listo" : "error", "tiempo agotado");
      return;
    }
    const p = await rpc("tomar_pedido", {});
    if (!p || !p.id) return;
    let tab;
    try {
      tab = await chrome.tabs.create({ url: "https://www.flashscore.com/", active: false });
    } catch (e) {
      await rpc("cerrar_pedido", { p_id: p.id, p_estado: "error", p_partido: "", p_nota: "Chrome sin ventana abierta" }).catch(() => {});
      return;
    }
    chrome.tabs.update(tab.id, { autoDiscardable: false }).catch(() => {});
    await guardarPedido({ ...p, tabId: tab.id, desde: Date.now(), partido: "" });
  } catch (e) {
    /* sin conexión o sin pedidos: se reintenta en el próximo latido */
  } finally {
    tomando = false;
  }
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const p = await pedidoActual();
  if (p && p.tabId === tabId) cerrarPedido(p, p.partido ? "listo" : "error", "pestaña cerrada", false);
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
  if (!msg || !sender.tab) return false;
  const tabId = sender.tab.id;
  if (msg.tipo === "partido" && msg.partido) {
    registrarPestana(tabId);
    subir(msg.partido, tabId).then(responder);
    pedidoActual().then((p) => {
      if (p && p.tabId === tabId && msg.partido.fuente === "flashscore") guardarPedido({ ...p, partido: `flashscore:${msg.partido.partido_id}` });
    });
    return true;
  }
  if (msg.tipo === "mi_pedido") {
    pedidoActual().then((p) => responder(p && p.tabId === tabId ? p : null));
    return true;
  }
  if (msg.tipo === "pedido_encontrado" || msg.tipo === "pedido_fallido" || msg.tipo === "ciclo_listo") {
    pedidoActual().then(async (p) => {
      if (!p || p.tabId !== tabId) return responder(null);
      if (msg.tipo === "pedido_encontrado") await guardarPedido({ ...p, url: msg.url, parecido: msg.parecido });
      else if (msg.tipo === "pedido_fallido") await cerrarPedido(p, "no_encontrado", msg.nota);
      else setTimeout(async () => cerrarPedido((await pedidoActual()) || p, "listo", ""), 3500); // deja salir el último envío
      responder(true);
    });
    return true;
  }
  return false;
});
