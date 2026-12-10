// HQ Espejo — lector de WhoScored.
// Solo actúa en la página de partido (Match Centre) que TÚ abriste en tu Chrome. Lee el bloque de datos
// que la propia página ya trae (matchCentreData: notas de jugadores, eventos, formaciones, estadísticas)
// y lo manda a HQ por medio de fondo.js. No hace peticiones propias a WhoScored.
// En vivo, si la pestaña no la estás mirando, la recarga cada 2 min (como pulsar F5) para traer datos nuevos.
// Si WhoScored te pide una verificación, la resuelves tú: la extensión no la toca.
(function () {
  "use strict";
  if (window.__hqEspejoWS) return;
  window.__hqEspejoWS = true;

  const H = globalThis.HQE;
  const m = location.pathname.match(/\/matches\/(\d{3,12})(\/|$)/i);
  if (!m) return;
  const matchId = m[1];

  const opciones = { activo: true, recargarWs: true, aviso: true };
  const estado = { huella: "", enviados: 0, error: "", fase: "", ultimaInteraccion: Date.now(), cargada: Date.now() };

  function liga() {
    const migas = Array.from(document.querySelectorAll("#breadcrumb-nav a, .breadcrumb a, [class*='breadcrumb'] a"))
      .map((a) => H.limpiar(a.textContent))
      .filter(Boolean);
    if (migas.length) return migas.slice(-2).join(": ");
    const partes = document.title.split(" - ");
    return H.limpiar((partes[1] || "").replace(/\b(Live|Preview|Match Report|Report|Show)\b.*$/i, ""));
  }

  function diagnostico() {
    // Solo la ESTRUCTURA de la página de WhoScored (para ajustar el lector), nunca textos tuyos.
    const scripts = Array.from(document.scripts);
    return {
      titulo: document.title.slice(0, 160),
      ruta: location.pathname.slice(0, 160),
      scripts: scripts.length,
      con_matchCentre: scripts.filter((s) => (s.textContent || "").includes("matchCentre")).length,
      claves: Array.from(new Set(scripts.flatMap((s) => ((s.textContent || "").match(/\b(matchCentre\w*|matchId|initialMatchDataForScrappers|args)\b/g) || [])))).slice(0, 20),
      ids: Array.from(document.querySelectorAll("[id]")).map((e) => e.id).filter((x) => x && x.length < 40).slice(0, 60),
      cuando: new Date().toISOString(),
    };
  }

  function leer() {
    for (const s of document.scripts) {
      const t = s.textContent || "";
      if (!t.includes("matchCentreData")) continue;
      const mcd = H.extraerObjeto(t, "matchCentreData");
      const p = mcd && H.analizarMatchCentre(mcd, matchId, location.href);
      if (p) {
        p.liga = liga();
        return p;
      }
    }
    if (!/\/live(\/|$)/i.test(location.pathname)) return null; // previa, crónica…: no hay Match Centre
    return { fuente: "whoscored", partido_id: matchId, url: location.href, estado: "", fase: "desconocida", minuto: "", liga: liga(), datos: { diagnostico: diagnostico() } };
  }

  function enviar(forzar) {
    if (!opciones.activo || !chrome.runtime || !chrome.runtime.id) return;
    let p;
    try {
      p = leer();
    } catch (e) {
      estado.error = String(e && e.message);
      pintarAviso();
      return;
    }
    if (!p) return;
    estado.fase = p.fase;
    const h = H.huella(p);
    if (!forzar && h === estado.huella) return;
    estado.huella = h;
    chrome.runtime.sendMessage({ tipo: "partido", partido: p }, (r) => {
      void chrome.runtime.lastError;
      estado.enviados += r && r.ok ? 1 : 0;
      estado.error = r && !r.ok ? r.motivo || "" : p.datos.diagnostico ? "no encontré los datos del partido" : "";
      pintarAviso();
    });
  }

  function quizaRecargar() {
    if (!opciones.activo || !opciones.recargarWs) return;
    if (estado.fase !== "en_vivo" && estado.fase !== "descanso") return;
    const quieto = Date.now() - estado.ultimaInteraccion > 60e3;
    if (Date.now() - estado.cargada < 120e3 || !(document.hidden || quieto)) return;
    location.reload();
  }

  let pill = null;
  function pintarAviso() {
    if (!opciones.aviso) {
      if (pill) pill.remove(), (pill = null);
      return;
    }
    if (!pill) {
      pill = document.createElement("div");
      pill.setAttribute("data-hq-espejo", "");
      pill.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:2147483647;font:600 12px/1.2 system-ui,sans-serif;padding:7px 11px;border-radius:999px;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none;opacity:.92";
      document.documentElement.appendChild(pill);
    }
    pill.style.background = estado.error ? "#9a3412" : "#0d5c3b";
    pill.textContent = !opciones.activo ? "⏸ HQ Espejo en pausa" : estado.error ? `⚠️ HQ Espejo: ${estado.error}` : `🟢 HQ Espejo · enviado ${estado.enviados}`;
  }

  for (const ev of ["mousemove", "keydown", "scroll", "click"]) {
    addEventListener(ev, () => (estado.ultimaInteraccion = Date.now()), { passive: true });
  }

  chrome.storage.local.get(["activo", "recargarWs", "aviso"], (v) => {
    for (const k of Object.keys(opciones)) if (v[k] !== undefined) opciones[k] = v[k];
    setTimeout(() => enviar(true), 2000);
  });
  chrome.storage.onChanged.addListener((c) => {
    for (const k of Object.keys(opciones)) if (c[k]) opciones[k] = c[k].newValue;
    pintarAviso();
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.tipo !== "tick") return;
    enviar(true);
    quizaRecargar();
  });

  window.__hqEspejoLeerWS = leer;
})();
