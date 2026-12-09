"use client";

// 🌐 MINI NAVEGADOR por partido (traído de ASIGNADORbot, v1.7.250–v1.7.257).
// ← → ⟳ 🏠 📌, URL + Ir, «Abrir aparte», ⛶ Pantalla completa, iframe 16:9. YouTube → /embed/ID?autoplay=1.
// Sin protección (sandbox) por defecto; el botón 🔒 protege solo ese partido.
//
// ⛔ PRIVACIDAD: lo que se navega aquí se guarda SOLO en el localStorage de este navegador ("miniNavHQ").
//    Nunca se manda al servidor, a Supabase ni a logs. No añadir fetch / log / sync de estas URLs.
// ⛔ Sin proxies ni trucos contra X-Frame-Options/CSP y sin webs de streams precargadas:
//    si una web no se deja mostrar dentro, sale en blanco y se usa «Abrir aparte».
// React mantiene el mismo <iframe> aunque la tarjeta se refresque cada 30 s, así que el vídeo no se recarga.
import { useEffect, useRef, useState } from "react";

const CLAVE = "miniNavHQ";
export const MN_GOOGLE = "https://www.google.com/webhp?igu=1"; // 🏠 sin web fija (la versión que Google deja incrustar)
export const MN_PIEZAS = ["local", "visitante", "liga", "fecha", "hora", "mercado"];
const SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation";

export function mnLeer() {
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE)) || {};
    if (!x.p) x.p = {};
    return x;
  } catch {
    return { p: {} };
  }
}
export function mnGuardar(cambio) {
  try {
    const x = { ...mnLeer(), ...cambio };
    localStorage.setItem(CLAVE, JSON.stringify(x));
    window.dispatchEvent(new Event(CLAVE)); // avisa a los demás paneles abiertos (web fija)
  } catch { /* sin localStorage: no se recuerda */ }
}
function guardaPartido(id, cambio) {
  const x = mnLeer();
  x.p[id] = { ...(x.p[id] || {}), ...cambio };
  mnGuardar({ p: x.p });
}

/** Lo que se escribe → URL http(s) o "". */
export function mnNorm(u) {
  u = (u || "").trim();
  if (!u) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u.replace(/^\/+/, "");
  try {
    const x = new URL(u);
    return /^https?:$/.test(x.protocol) ? x.href : "";
  } catch {
    return "";
  }
}

/** YouTube watch / youtu.be / live / shorts → embed que se reproduce dentro. */
export function mnEmbed(u) {
  try {
    const x = new URL(u), h = x.hostname.replace(/^(www|m|music)\./, "");
    let v = "";
    if (h === "youtu.be") v = x.pathname.slice(1).split("/")[0];
    else if (h === "youtube.com" || h === "youtube-nocookie.com") {
      const m = x.pathname.match(/^\/(?:live|shorts|embed)\/([\w-]{6,})/);
      v = m ? m[1] : x.pathname === "/watch" ? x.searchParams.get("v") || "" : "";
    }
    if (/^[\w-]{6,}$/.test(v)) return "https://www.youtube.com/embed/" + v + "?autoplay=1";
  } catch { /* no es URL */ }
  return u;
}

/** Web fija con piezas {local} {visitante}… rellenadas con los datos del partido. */
export function mnRellena(t, info) {
  return (t || "").replace(/\{(\w+)\}/g, (m, k) => (MN_PIEZAS.includes(k) ? encodeURIComponent((info || {})[k] || "") : m));
}

function host(u) {
  try { return new URL(u).hostname; } catch { return u; }
}

export default function MiniNavegador({ id, info, abiertoPorDefecto = false }) {
  const [listo, setListo] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [hist, setHist] = useState([]);
  const [pos, setPos] = useState(-1);
  const [txt, setTxt] = useState("");
  const [libre, setLibre] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [fija, setFija] = useState("");
  const [fijado, setFijado] = useState(false);
  const caja = useRef(null);
  const u = hist[pos] || "";

  useEffect(() => {   // lo guardado en ESTE navegador (nunca sale de aquí)
    const g = mnLeer(), p = g.p[id] || {};
    if (p.url) { setHist([p.url]); setPos(0); setTxt(p.url); }
    setAbierto(p.abierto ?? abiertoPorDefecto);   // el general sale abierto la primera vez
    setLibre(p.libre !== false);
    setFija(g.fija || "");
    setListo(true);
    const alCambiar = () => setFija(mnLeer().fija || "");
    window.addEventListener(CLAVE, alCambiar);
    return () => window.removeEventListener(CLAVE, alCambiar);
  }, [id, abiertoPorDefecto]);

  const ir = (dir) => {
    const n = mnNorm(dir);
    if (!n) return;
    if (n === u) setRecarga((r) => r + 1);
    else {
      const h = [...hist.slice(0, pos + 1), n];
      setHist(h);
      setPos(h.length - 1);
    }
    setTxt(n);
    setAbierto(true);
    guardaPartido(id, { url: n, abierto: true });
  };
  const mover = (p) => {
    setPos(p);
    setTxt(hist[p] || "");
    guardaPartido(id, { url: hist[p] || "" });
  };
  const inicio = () => ir(fija ? mnRellena(fija, info) : MN_GOOGLE);

  const alPlegar = (e) => {
    const a = e.currentTarget.open;
    if (a === abierto) return;
    setAbierto(a);
    guardaPartido(id, { abierto: a });
    if (a && pos < 0 && fija) inicio();   // sin web propia: abre la web fija ya en el partido
  };
  const proteger = () => {
    if (!libre && !confirm("¿Quitar la protección solo en este partido?\n\nSin protección, esa web podrá abrir ventanas y anuncios y hasta cambiar esta página (si pasa, vuelve con ← del navegador y pulsa 🔓 para proteger de nuevo).")) return;
    setLibre(!libre);
    guardaPartido(id, { libre: !libre });
  };

  if (!listo) return null;
  return (
    <details className="mn" open={abierto} onToggle={alPlegar}>
      <summary>
        🌐 Mini navegador <span className="suave" style={{ fontWeight: 400 }}>{u ? "· " + host(u) : ""}</span>
      </summary>
      <div className="fila envolver mn-barra">
        <button type="button" className="boton icono" title="Atrás" disabled={pos <= 0} onClick={() => mover(pos - 1)}>←</button>
        <button type="button" className="boton icono" title="Adelante" disabled={pos >= hist.length - 1} onClick={() => mover(pos + 1)}>→</button>
        <button type="button" className="boton icono" title="Recargar" onClick={() => u && setRecarga((r) => r + 1)}>⟳</button>
        <button type="button" className="boton icono" title="Web fija (ya en este partido); si no hay, Google" onClick={inicio}>🏠</button>
        <div className="campo mn-url">
          <input value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ir(txt)}
            placeholder="Pega una URL (directo de YouTube, una web…) y pulsa Ir" aria-label="Dirección" />
        </div>
        <button type="button" className="boton primario" onClick={() => ir(txt)}>Ir</button>
        <button type="button" className="boton icono" title="Usar esta página como web fija de todos los partidos"
          onClick={() => { if (!u) return; mnGuardar({ fija: u }); setFijado(true); setTimeout(() => setFijado(false), 1500); }}>
          {fijado ? "✓" : "📌"}
        </button>
        <button type="button" className="boton" title="Abrir en una pestaña nueva" onClick={() => { const n = mnNorm(txt) || u; if (n) window.open(n, "_blank", "noopener"); }}>↗ Abrir aparte</button>
        <button type="button" className="boton" title="Pantalla completa (Esc para salir)" onClick={() => caja.current?.requestFullscreen?.().catch(() => {})}>⛶ Pantalla completa</button>
        <button type="button" className={`boton ${libre ? "mn-libre" : ""}`} onClick={proteger}
          title={libre ? "Esta web puede abrir ventanas y cambiar esta página. Clic para protegerla." : "Si la web dice que no funciona con «sandbox», pulsa para quitar la protección solo en este partido."}>
          {libre ? "🔓 Sin protección" : "🔒 Protegido"}
        </button>
      </div>
      <div className="fila envolver chico suave" style={{ marginBottom: 6 }}>
        Si se ve en blanco o sale una carita triste, esta web no se deja mostrar aquí:
        <button type="button" className="boton primario" onClick={() => { const n = mnNorm(txt) || u; if (n) window.open(n, "_blank", "noopener"); }}>↗ Abrir aparte</button>
      </div>
      {!u ? (
        <div className="suave mn-vacio">Pega la URL arriba (por ejemplo el directo de YouTube) y pulsa Ir.</div>
      ) : (
        <div className="mnW" ref={caja}>
          {abierto ? (
            <iframe key={`${libre}-${recarga}`} src={mnEmbed(u)} title="Mini navegador"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write" allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin" {...(libre ? {} : { sandbox: SANDBOX })} />
          ) : null}
        </div>
      )}
    </details>
  );
}
