// HQ Espejo — buscador de Flashscore (v0.18.0).
// Solo trabaja en la pestaña que la propia extensión abrió porque el Analista pidió un partido
// (tabla espejo_pedidos). Busca el partido en la lista del día, como harías tú: mira las filas,
// pasa al día siguiente si hace falta y abre las ligas plegadas. Al encontrarlo entra al partido y
// el lector (lector_flashscore.js) hace el resto. En cualquier otra pestaña no hace nada.
// No hace peticiones propias a Flashscore.
(function () {
  "use strict";
  if (window.__hqEspejoBuscador) return;
  window.__hqEspejoBuscador = true;
  if (/[?&]mid=/.test(location.search) || /\/(match|partido)\//.test(location.pathname)) return; // eso es del lector

  const H = globalThis.HQE;
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const MINIMO = 0.5; // parecido mínimo para dar el partido por encontrado

  let pill = null;
  function aviso(t) {
    if (!pill) {
      pill = document.createElement("div");
      pill.setAttribute("data-hq-espejo", "");
      pill.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:2147483647;font:600 12px/1.2 system-ui,sans-serif;padding:7px 11px;border-radius:999px;background:#0d5c3b;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none;opacity:.92";
      document.documentElement.appendChild(pill);
    }
    pill.textContent = t;
  }

  function filas() {
    return $$("a.eventRowLink").map((a) => {
      const partes = (a.getAttribute("aria-label") || "").split(" - ");
      return { local: H.limpiar(partes[0]), visitante: H.limpiar(partes.slice(1).join(" - ")), url: a.href };
    }).filter((f) => f.local && f.visitante && /[?&]mid=|\/match\//.test(f.url));
  }

  const primera = () => (filas()[0] || {}).url || "";

  async function esperar(cond, ms) {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if (cond()) return true;
      await dormir(300);
    }
    return false;
  }

  function mejor(pedido) {
    let top = null;
    for (const f of filas()) {
      const s = H.parecidoPartido(pedido.local, pedido.visitante, f.local, f.visitante);
      if (!top || s > top.s) top = { ...f, s };
    }
    return top && top.s >= MINIMO ? top : null;
  }

  /** Abre las ligas plegadas («Display all matches of this league!») y vuelve a mirar. */
  async function desplegar() {
    const bs = $$("button[aria-label]").filter((b) => /display all matches|mostrar todos los partidos|show all matches/i.test(b.getAttribute("aria-label")));
    if (!bs.length) return false;
    const antes = filas().length;
    bs.slice(0, 60).forEach((b) => b.click());
    await esperar(() => filas().length > antes, 5000);
    await dormir(600);
    return true;
  }

  async function moverDia(paso) {
    const re = paso > 0 ? /next day|d[ií]a siguiente|siguiente/i : /previous day|d[ií]a anterior|anterior/i;
    const b = $$("button[aria-label]").find((x) => re.test(x.getAttribute("aria-label")));
    if (!b) return false;
    const antes = primera();
    b.click();
    await esperar(() => primera() && primera() !== antes, 8000);
    await dormir(700);
    return true;
  }

  function avisar(msg) {
    return new Promise((r) => chrome.runtime.sendMessage(msg, (x) => { void chrome.runtime.lastError; r(x); }));
  }

  async function buscar(pedido) {
    aviso(`🔎 HQ Espejo busca ${pedido.local} vs ${pedido.visitante}…`);
    if (!(await esperar(() => filas().length > 0, 15000))) {
      return avisar({ tipo: "pedido_fallido", id: pedido.id, nota: "la lista de Flashscore no cargó" });
    }
    const d = H.diasHasta(pedido.inicio);
    const dias = d == null ? [0, 1] : [d, d + 1, d - 1].filter((x) => x >= -1 && x <= 7);
    if (!dias.length) return avisar({ tipo: "pedido_fallido", id: pedido.id, nota: "fecha fuera de rango" });
    let hoy = 0;
    for (const dia of dias) {
      while (hoy !== dia) {
        const paso = dia > hoy ? 1 : -1;
        if (!(await moverDia(paso))) return avisar({ tipo: "pedido_fallido", id: pedido.id, nota: "no pude cambiar de día" });
        hoy += paso;
      }
      let f = mejor(pedido);
      if (!f && (await desplegar())) f = mejor(pedido);
      if (f) {
        aviso(`✅ HQ Espejo: ${f.local} vs ${f.visitante}`);
        await avisar({ tipo: "pedido_encontrado", id: pedido.id, url: f.url, parecido: Math.round(f.s * 100) / 100 });
        location.href = f.url;
        return;
      }
    }
    return avisar({ tipo: "pedido_fallido", id: pedido.id, nota: `no está en la lista de Flashscore (${dias.join(", ")} días)` });
  }

  chrome.runtime.sendMessage({ tipo: "mi_pedido" }, (pedido) => {
    void chrome.runtime.lastError;
    if (!pedido || !pedido.id) return;
    buscar(pedido).catch((e) => avisar({ tipo: "pedido_fallido", id: pedido.id, nota: `error: ${e && e.message}` }));
  });
})();
