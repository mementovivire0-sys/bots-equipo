// HQ Espejo — lector de Flashscore.
// Solo actúa en la página de partido que TÚ abriste en tu Chrome. Lee lo que ya está en pantalla
// (marcador, minuto, incidentes, estadísticas, alineaciones con notas, estadísticas por jugador y H2H)
// y lo manda a HQ por medio de fondo.js. No hace peticiones propias a Flashscore.
// Si la pestaña está en segundo plano, pasa sola por Estadísticas → Alineaciones → Jugadores → Resumen
// (como si hicieras clic tú) para que HQ tenga todo; se puede apagar en la ventanita de la extensión.
(function () {
  "use strict";
  if (window.__hqEspejoFS) return;
  window.__hqEspejoFS = true;

  const H = globalThis.HQE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const txt = (el) => H.limpiar(el && el.textContent);

  const opciones = { activo: true, rotar: true, rotarSiempre: false, aviso: true };
  const estado = { huella: "", ultimoEnvio: 0, ultimaRotacion: 0, rotando: false, h2h: false, enviados: 0, error: "" };

  // ---------------------------------------------------------------- identificar el partido
  function idPartido() {
    const mid = new URL(location.href).searchParams.get("mid");
    if (mid && /^[A-Za-z0-9]{6,12}$/.test(mid)) return mid;
    // Formato viejo: /match/KGUbPqH6/#/match-summary (id con mayúsculas y minúsculas)
    const m = location.pathname.match(/\/(?:match|partido|jogo|spiel|mecz|zapas)\/([A-Za-z0-9]{8})(?:\/|$)/);
    if (m && /[A-Z]/.test(m[1]) && /[a-z]/.test(m[1])) return m[1];
    return "";
  }

  const esPaginaDePartido = () => Boolean(idPartido() && $(".duelParticipant__home"));

  // ---------------------------------------------------------------- utilidades
  /** Texto de la última cabecera de sección que va ANTES de el en la página. */
  function tituloAntes(el, cabeceras) {
    let t = "";
    for (const c of cabeceras) {
      if (c.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) t = txt(c);
      else break;
    }
    return t;
  }

  /** «…/data/Cf5pQNyS-hpmw8K1h.png» → «Cf5pQNyS» (para saber de qué equipo es un jugador). */
  const idLogo = (src) => String(src || "").split("/").pop().split("-")[0];

  function textosHoja(el) {
    const out = [];
    for (const s of $$("span, div", el)) {
      if (s.children.length) continue;
      const t = txt(s);
      if (t && !out.includes(t)) out.push(t);
    }
    return out;
  }

  // ---------------------------------------------------------------- secciones
  function leerCabecera() {
    const casa = $(".duelParticipant__home");
    const fuera = $(".duelParticipant__away");
    const nombre = (el) => txt(el && (el.querySelector('[class*="participant__participantName"]') || el.querySelector('a[href*="/team/"], a[href*="/equipo/"]') || el));
    const escudo = (el) => {
      const i = el && el.querySelector("img");
      return i ? i.currentSrc || i.src || "" : "";
    };
    const [gl, gv] = H.marcadorDe(txt($(".detailScore__wrapper")));
    // En vivo .detailScore__status trae «1st Half6:53»: el estado va en .fixedHeaderDuel__detailStatus
    // y el reloj en .eventTime (v0.17.1).
    const estadoTxt = txt($(".fixedHeaderDuel__detailStatus")) || txt($(".detailScore__status"));
    const minuto = H.minutoDe(txt($(".eventTime")) || txt($(".eventAndAddedTime")));
    const migas = $$('[data-testid="wcl-breadcrumbsItem"]').map(txt).filter(Boolean);
    return {
      local: nombre(casa),
      visitante: nombre(fuera),
      goles_local: gl,
      goles_visitante: gv,
      estado: estadoTxt,
      fase: H.faseDe(estadoTxt, minuto, gl != null),
      minuto,
      inicio: H.inicioDe(txt($(".duelParticipant__startTime"))),
      liga: migas.slice(1).join(": "),
      escudos: { local: escudo(casa), visitante: escudo(fuera) },
    };
  }

  function leerIncidentes() {
    const nodos = $$('[class*="wclHeaderSection--summary"], .smv__participantRow');
    if (!nodos.some((n) => n.classList.contains("smv__participantRow"))) return null;
    let periodo = "";
    const periodos = [];
    const incidentes = [];
    for (const n of nodos) {
      if (!n.classList.contains("smv__participantRow")) {
        const t = txt(n);
        const [a, b] = H.marcadorDe(t);
        periodo = H.limpiar(t.replace(/\d+\s*-\s*\d+\s*$/, ""));
        periodos.push({ nombre: periodo, marcador: a == null ? "" : `${a}-${b}` });
        continue;
      }
      const icono = n.querySelector("[data-icon]");
      const detalle = txt(n.querySelector(".smv__subIncident")).replace(/^\(|\)$/g, "");
      const boton = n.querySelector("button[aria-label]");
      incidentes.push({
        periodo,
        min: txt(n.querySelector(".smv__timeBox")),
        lado: n.classList.contains("smv__homeParticipant") ? "local" : "visitante",
        tipo: H.tipoIncidente(icono ? icono.getAttribute("data-icon") : "", detalle),
        jugador: txt(n.querySelector(".smv__playerName")),
        otro: txt(n.querySelector(".smv__incidentSubOut a, .smv__assist a, .smv__assist")).replace(/^\(+|\)+$/g, ""),
        detalle,
        texto: boton ? H.limpiar(boton.getAttribute("aria-label")) : "",
      });
    }
    return { incidentes, periodos };
  }

  function leerEstadisticas() {
    const filas = $$('[data-testid="wcl-statistics"]');
    if (!filas.length) return null;
    const cabeceras = $$('[data-testid="wcl-headerSection-text"]');
    const grupos = [];
    const vistos = new Set();
    for (const f of filas) {
      const nombre = txt(f.querySelector('[class*="wcl-label_"]'));
      const vals = $$('[class*="wcl-value_"]', f).map((v) => H.valorStat(v.textContent));
      if (!nombre || vals.length < 2) continue;
      const g = tituloAntes(f, cabeceras) || "Estadísticas";
      if (vistos.has(`${g}|${nombre}`)) continue;
      vistos.add(`${g}|${nombre}`);
      let grupo = grupos.find((x) => x.grupo === g);
      if (!grupo) grupos.push((grupo = { grupo: g, filas: [] }));
      grupo.filas.push({ nombre, local: vals[0], visitante: vals[vals.length - 1] });
    }
    if (!grupos.length) return null;
    const total = grupos.reduce((a, g) => a + g.filas.length, 0);
    // Página completa de estadísticas (muchas filas) o el bloque corto del Resumen.
    if (total <= 12) return { clave: "estadisticas_resumen", grupos };
    const seg = location.pathname.split("/").filter(Boolean).pop() || "";
    const periodo = /stat|estad|overall|general|match|partido/i.test(seg) ? "" : seg.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
    return { clave: periodo ? `estadisticas_${periodo}` : "estadisticas", grupos };
  }

  function leerAlineaciones() {
    const forms = $$('[class*="fp-formation"]').filter((e) => /fp-home|fp-away/.test(e.className));
    const grupos = $$('[data-testid="wcl-lineupsGroup"]');
    if (!forms.length && !grupos.length) return null;
    const cab = $$('[data-testid="wcl-headerSection-text"]');
    const textoForm = $$('[class*="fp-header"]').map(txt).join(" ");
    const fs = (textoForm.match(/\d(?:\s*-\s*\d){2,4}/g) || []).map((s) => s.replace(/\s+/g, ""));
    const res = {
      local: { formacion: fs[0] || "", titulares: [], grupos: {} },
      visitante: { formacion: fs[1] || fs[0] || "", titulares: [], grupos: {} },
    };
    for (const f of forms) {
      const lado = /fp-home/.test(f.className) ? "local" : "visitante";
      if (res[lado].titulares.length) continue;
      res[lado].titulares = $$('[data-testid="wcl-participantPitch"]', f).map((p) => ({
        dorsal: txt(p.querySelector('[class*="wcl-participantNumber"]')),
        nombre: txt(p.querySelector('[class*="wcl-participantName"]')),
        nota: txt(p.querySelector('[data-testid="wcl-badgeRating"]')),
        id: p.getAttribute("data-analytics-player-id") || "",
      }));
    }
    for (const g of grupos) {
      const titulo = txt(g.querySelector('[data-testid="wcl-headerSection-text"]')) || tituloAntes(g, cab) || "Grupo";
      for (const [lado, lad] of [["local", "left"], ["visitante", "right"]]) {
        const items = $$(`[data-testid="wcl-lineupsParticipantGeneral-${lad}"], [data-testid="wcl-lineupsParticipantsSubstitution-${lad}"]`, g);
        if (!items.length) continue;
        res[lado].grupos[titulo] = items.map((it) => ({
          dorsal: txt(it.querySelector('[class*="wcl-number"]')),
          nombre: txt(it.querySelector('[class*="wcl-name_"]')) || txt(it),
          rol: txt(it.querySelector('[class*="wcl-roles"]')),
          id: it.getAttribute("data-analytics-player-id") || "",
        }));
      }
    }
    return res;
  }

  function leerJugadores(escudos) {
    const t = $('[data-testid="wcl-table"]');
    if (!t || !t.querySelector('[data-testid="wcl-playerCell"]')) return null;
    const cols = $$('[data-testid="wcl-tableHeadCell"]', t).map((c) => H.sinDuplicar(c.textContent));
    const logoLocal = idLogo(escudos.local);
    const logoVisit = idLogo(escudos.visitante);
    const filas = $$('[data-testid="wcl-tableBodyRow"]', t).map((r) => {
      const celdas = $$('[data-testid="wcl-tableBodyCell"]', r);
      const pc = r.querySelector('[data-testid="wcl-playerCell"]');
      const textos = pc ? textosHoja(pc.querySelector("figcaption") || pc) : [];
      const logo = pc ? idLogo((pc.querySelector('[data-testid="wcl-assetContainerBoxed-3xs"] img') || {}).src) : "";
      const fila = {
        nombre: textos[0] || txt(celdas[0]),
        posicion: textos[1] || "",
        lado: logo && logo === logoLocal ? "local" : logo && logo === logoVisit ? "visitante" : "",
        valores: {},
      };
      celdas.slice(1).forEach((c, i) => {
        if (cols[i + 1]) fila.valores[cols[i + 1]] = txt(c);
      });
      return fila;
    });
    return { columnas: cols.slice(1), filas };
  }

  function leerH2H() {
    // :scope → solo secciones que no tengan otra sección con partidos dentro (evita duplicar)
    const secs = $$('[class*="h2h__section"]').filter((s) => s.querySelector(".h2h__row") && !s.querySelector(':scope [class*="h2h__section"] .h2h__row'));
    if (!secs.length) return null;
    return secs.slice(0, 6).map((s) => ({
      titulo: txt(s.querySelector('[data-testid="wcl-headerSection-text"], [class*="section__title"]')),
      partidos: $$(".h2h__row", s).slice(0, 10).map((r) => {
        const ev = r.querySelector(".h2h__event");
        return {
          fecha: txt(r.querySelector('[data-testid="wcl-stageTime"], .h2h__date')),
          torneo: (ev && ev.getAttribute("title")) || txt(ev),
          local: txt(r.querySelector(".h2h__homeParticipant")),
          visitante: txt(r.querySelector(".h2h__awayParticipant")),
          resultado: $$(".h2h__result span", r).map(txt).filter(Boolean).join("-") || txt(r.querySelector(".h2h__result")),
          forma: txt(r.querySelector('[class*="badgeform"], .h2h__icon')),
        };
      }),
    }));
  }

  /** Secciones del resumen por título («Will not play», «Form»…): el bloque que las contiene. */
  function seccion(re) {
    const h = $$('[data-testid="wcl-headerSection-text"]').find((x) => re.test(txt(x)));
    let n = h;
    for (let i = 0; n && i < 6; i++) {
      n = n.parentElement;
      if (n && (n.innerText || "").length > txt(h).length + 10) return n;
    }
    return null;
  }

  /** Resumen previo: texto de la previa, bajas, forma y puesto en la tabla (v0.18.0). */
  function leerPrevia() {
    const res = {};
    const pv = $(".section--preview") || seccion(/preview|previa/i);
    if (pv) res.texto = H.limpiar((pv.innerText || "").replace(/^\s*flashscore preview\s*/i, "")).slice(0, 4000);
    const nj = seccion(/will not play|missing players|no jugar|bajas|ausentes/i);
    if (nj) {
      res.no_juegan = $$('[data-testid^="wcl-lineupsParticipantGeneral-"]', nj).map((e) => {
        const l = (e.innerText || "").split("\n").map(H.limpiar).filter(Boolean);
        return { lado: /right/.test(e.getAttribute("data-testid")) ? "visitante" : "local", jugador: l[0] || "", motivo: l.slice(1).join(" ") };
      }).filter((x) => x.jugador);
    }
    const fo = seccion(/^form$|^forma$/i);
    if (fo) res.forma = H.formaDe((fo.innerText || "").split("\n"));
    const filas = $$(".table__row--selected").map((r) => H.filaTabla((r.innerText || "").split("\n"))).filter(Boolean);
    if (filas.length) res.tabla = filas;
    return Object.keys(res).length ? res : null;
  }

  function leerInfo() {
    const el = $('[data-testid="wcl-summaryMatchInformation"]');
    if (!el) return null;
    const info = {};
    let k = null;
    for (const l of (el.innerText || "").split("\n").map(H.limpiar).filter(Boolean)) {
      if (/:$/.test(l)) {
        k = l.replace(/:$/, "");
        info[k] = "";
      } else if (k) info[k] = H.limpiar(`${info[k]} ${l}`);
    }
    return Object.keys(info).length ? info : null;
  }

  // ---------------------------------------------------------------- lectura completa
  function urlPartido(pid) {
    const a = $('[data-testid="wcl-tabs"] a[href]');
    if (a && a.href.includes(pid)) return a.href;
    return location.href;
  }

  function leerTodo() {
    const pid = idPartido();
    if (!pid || !$(".duelParticipant__home")) return null;
    const cab = leerCabecera();
    const datos = { escudos: cab.escudos };
    const inc = leerIncidentes();
    if (inc) {
      datos.incidentes = inc.incidentes;
      datos.periodos = inc.periodos;
    }
    const est = leerEstadisticas();
    if (est) datos[est.clave] = est.grupos;
    const ali = leerAlineaciones();
    if (ali) datos.alineaciones = ali;
    const jug = leerJugadores(cab.escudos);
    if (jug) datos.jugadores = jug;
    const h2h = leerH2H();
    if (h2h) datos.h2h = h2h;
    const info = leerInfo();
    if (info) datos.info = info;
    const previa = leerPrevia();
    if (previa) datos.previa = previa;
    delete cab.escudos;
    return { fuente: "flashscore", partido_id: pid, url: urlPartido(pid), ...cab, datos };
  }

  // Lo leído en esta página se acumula: un envío hecho desde otra subpestaña (p. ej. Alineaciones,
  // donde no está la previa) no borra en HQ las secciones que ya se leyeron (v0.18.1).
  function acumular(p) {
    const a = estado.acum && estado.acum.id === p.partido_id ? estado.acum.datos : {};
    const d = { ...a };
    for (const [k, v] of Object.entries(p.datos || {})) {
      d[k] = k === "previa" && d.previa ? { ...d.previa, ...v } : v;
    }
    estado.acum = { id: p.partido_id, datos: d };
    return { ...p, datos: d };
  }

  // ---------------------------------------------------------------- envío a HQ (vía fondo.js)
  function enviar(forzar) {
    if (!opciones.activo || !chrome.runtime || !chrome.runtime.id) return;
    let p;
    try {
      p = leerTodo();
    } catch (e) {
      estado.error = String(e && e.message);
      pintarAviso();
      return;
    }
    if (!p) return;
    p = acumular(p);
    const h = H.huella(p);
    const ahora = Date.now();
    if (!forzar && h === estado.huella) return;
    if (forzar && h === estado.huella && ahora - estado.ultimoEnvio < 50e3) return;
    estado.huella = h;
    estado.ultimoEnvio = ahora;
    chrome.runtime.sendMessage({ tipo: "partido", partido: p }, (r) => {
      void chrome.runtime.lastError;
      estado.enviados += r && r.ok ? 1 : 0;
      estado.error = r && !r.ok ? r.motivo || "" : "";
      pintarAviso(p);
    });
  }

  // ---------------------------------------------------------------- recorrido de pestañas
  const SENAL = {
    stats: () => $$('[data-testid="wcl-statistics"]').length > 12,
    lineups: () => Boolean($('[class*="fp-formation"], [data-testid="wcl-lineupsGroup"]')),
    jugadores: () => Boolean($('[data-testid="wcl-playerCell"]')),
    h2h: () => Boolean($(".h2h__row")),
    resumen: () => Boolean($('.smv__participantRow, [data-testid="wcl-summaryMatchInformation"]')),
  };
  const RUTA = {
    stats: /\/(stats|statistics|estadisticas)(\/|\?|$)/i,
    lineups: /\/(lineups|alineaciones|formaciones)(\/|\?|$)/i,
    jugadores: /\/(player-stats|estadisticas-de-jugadores|estadisticas-jugadores)(\/|\?|$)/i,
    h2h: /\/(h2h|cara-a-cara)(\/|\?|$)/i,
  };

  function enlace(tipo) {
    const listas = $$('[data-testid="wcl-tabs"]');
    if (tipo === "resumen") return listas[0] ? listas[0].querySelector("a[href]") : null;
    const todos = listas.flatMap((l) => $$("a[href]", l));
    const porRuta = todos.find((a) => RUTA[tipo].test(new URL(a.href).pathname));
    if (porRuta) return porRuta;
    // Por posición en la segunda fila de pestañas (Resumen · Estadísticas · Alineaciones · Jugadores)
    const pos = { stats: 1, lineups: 2, jugadores: 3 }[tipo];
    const fila2 = listas[1] ? $$("a[href]", listas[1]) : [];
    return pos != null ? fila2[pos] || null : null;
  }

  function esperar(cond, ms) {
    return new Promise((ok) => {
      if (cond()) return ok(true);
      const obs = new MutationObserver(() => {
        if (cond()) {
          obs.disconnect();
          clearTimeout(t);
          ok(true);
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
      const t = setTimeout(() => {
        obs.disconnect();
        ok(false);
      }, ms);
    });
  }

  async function rotar() {
    if (estado.rotando || !opciones.rotar || !opciones.activo) return;
    estado.rotando = true;
    estado.ultimaRotacion = Date.now();
    pintarAviso(null, "leyendo pestañas…");
    try {
      const pasos = ["stats", "lineups", "jugadores"];
      if (!estado.h2h) pasos.push("h2h");
      for (const p of pasos) {
        const a = enlace(p);
        if (!a) continue;
        if (!SENAL[p]()) {
          a.click();
          if (!(await esperar(SENAL[p], p === "h2h" ? 15000 : 8000))) continue;
        }
        await new Promise((r) => setTimeout(r, 600));
        enviar(true);
        estado.huella = "";
        if (p === "h2h") estado.h2h = true;
      }
      const r = enlace("resumen");
      if (r && !SENAL.resumen()) {
        r.click();
        await esperar(SENAL.resumen, 8000);
      }
      // Antes del partido, bajas/forma/tabla cargan después del resto: se esperan un poco (v0.18.1).
      if ((leerCabecera() || {}).fase === "por_empezar") {
        await esperar(() => { const v = leerPrevia(); return Boolean(v && v.forma && (v.tabla || v.no_juegan)); }, 8000);
        await new Promise((ok) => setTimeout(ok, 500));
      }
      enviar(true);
    } finally {
      estado.rotando = false;
      pintarAviso();
      // Si esta pestaña la abrió la extensión por un pedido del bot, fondo.js la cierra al terminar.
      try { chrome.runtime.sendMessage({ tipo: "ciclo_listo", partido_id: idPartido() }, () => void chrome.runtime.lastError); } catch (e) { /* extensión recargada */ }
    }
  }

  function quizaRotar() {
    if (!esPaginaDePartido() || !opciones.rotar) return;
    const fase = (leerCabecera() || {}).fase;
    const cada = fase === "en_vivo" || fase === "descanso" ? 90e3 : 15 * 60e3;
    const primera = estado.ultimaRotacion === 0;
    if (!primera && Date.now() - estado.ultimaRotacion < cada) return;
    if (!primera && !document.hidden && !opciones.rotarSiempre) return; // no molestar si lo estás mirando
    rotar();
  }

  // ---------------------------------------------------------------- avisito en la página
  let pill = null;
  function pintarAviso(p, extra) {
    if (!opciones.aviso || !esPaginaDePartido()) {
      if (pill) pill.remove(), (pill = null);
      return;
    }
    if (!pill) {
      pill = document.createElement("div");
      pill.setAttribute("data-hq-espejo", "");
      pill.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:2147483647;font:600 12px/1.2 system-ui,sans-serif;padding:7px 11px;border-radius:999px;background:#0d5c3b;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none;opacity:.92";
      document.documentElement.appendChild(pill);
    }
    const base = !opciones.activo ? "⏸ HQ Espejo en pausa" : estado.error ? `⚠️ HQ Espejo: ${estado.error}` : `🟢 HQ Espejo · enviado ${estado.enviados}`;
    pill.style.background = estado.error ? "#9a3412" : "#0d5c3b";
    pill.textContent = extra ? `${base} · ${extra}` : base;
  }

  // ---------------------------------------------------------------- arranque
  chrome.storage.local.get(["activo", "rotar", "rotarSiempre", "aviso"], (v) => {
    for (const k of Object.keys(opciones)) if (v[k] !== undefined) opciones[k] = v[k];
    arrancar();
  });
  chrome.storage.onChanged.addListener((cambios) => {
    for (const k of Object.keys(opciones)) if (cambios[k]) opciones[k] = cambios[k].newValue;
    pintarAviso();
  });

  function arrancar() {
    let t = null;
    new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => !estado.rotando && enviar(false), 1500);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    setTimeout(() => {
      enviar(true);
      setTimeout(quizaRotar, 3000);
    }, 2500);
  }

  // fondo.js avisa cada 30 s: latido + recorrido de pestañas si toca.
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.tipo !== "tick") return;
    if (!estado.rotando) enviar(true);
    quizaRotar();
  });

  // Para las pruebas en el navegador (pruebas/prueba.html).
  window.__hqEspejoLeer = leerTodo;
  window.__hqEspejoRotar = rotar;
})();
