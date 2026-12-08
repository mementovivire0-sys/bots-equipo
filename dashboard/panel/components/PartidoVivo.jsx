"use client";

// 📺 TARJETA DEL PARTIDO de la Jugada del día (traída de ASIGNADORbot: vivoPinta, v1.7.244–v1.7.260).
// Liga, estadio, escudos, cuenta atrás «Faltan HH:MM:SS» (cada 1 s), marcador en vivo, goles y rojas,
// «cómo va nuestra jugada», «ESPN · actualizado» y refresco cada 30 s (solo con la pestaña visible).
// Orden: tarjeta → 🔎 Flashscore / WhoScored → 🌐 mini navegador → 📊 estadísticas (abierta, debajo).
import { useCallback, useEffect, useState } from "react";
import FichaPartido from "./FichaPartido";
import MiniNavegador from "./MiniNavegador";

function cuenta(iso) {
  const s = Math.floor((new Date(iso) - Date.now()) / 1000);
  if (!(s > 0)) return "¡Empieza ya!";
  const p = (n) => String(n).padStart(2, "0"), d = Math.floor(s / 86400);
  return (d ? d + " d " : "") + p(Math.floor((s % 86400) / 3600)) + ":" + p(Math.floor((s % 3600) / 60)) + ":" + p(s % 60);
}

function Cuenta({ iso }) {
  const [t, setT] = useState(() => cuenta(iso));
  useEffect(() => {
    setT(cuenta(iso));
    const i = setInterval(() => setT(cuenta(iso)), 1000);
    return () => clearInterval(i);
  }, [iso]);
  return <div className="pv-cuenta num">{t}</div>;
}

// Abre una búsqueda de Google limitada a esa web con los equipos (nombres de ESPN si los hay: en inglés casan mejor).
// El panel NO entra en Flashscore/WhoScored ni copia nada; no se guarda qué se abrió.
function buscar(sitio, L, V) {
  window.open("https://www.google.com/search?q=" + encodeURIComponent(`site:${sitio} ${L} ${V}`), "_blank", "noopener,noreferrer");
}

const MARCHA_FINAL = { ganada: ["✅ Nuestra jugada: GANADA", "sube"], perdida: ["❌ Nuestra jugada: PERDIDA", "baja"], nula: ["➖ Nuestra jugada: NULA", "suave"] };
const MARCHA_AHORA = { ganada: ["🟢 Ahora mismo la jugada se GANA", "sube"], perdida: ["🔴 Ahora mismo la jugada se PIERDE", "baja"], nula: ["➖ Ahora mismo sería NULA", "suave"] };
const IC = { gol: "⚽", roja: "🟥", penal_fallado: "❌ penal fallado" };

export default function PartidoVivo({ partido, onQuitar }) {
  const [v, setV] = useState(null);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    const q = new URLSearchParams({ local: partido.local, visitante: partido.visitante, fecha: partido.fecha, tipo: partido.tipo || "", linea: partido.linea || "" });
    try {
      const r = await fetch("/api/partido?" + q, { cache: "no-store" });
      setV(await r.json());
    } catch {
      setV((x) => (x && x.ok ? x : { ok: false, motivo: "sin conexión con el panel" }));
    }
    setCargando(false);
  }, [partido.local, partido.visitante, partido.fecha, partido.tipo, partido.linea]);

  useEffect(() => {
    cargar();
    const i = setInterval(() => { if (!document.hidden) cargar(); }, 30000);
    return () => clearInterval(i);
  }, [cargar]);

  const L = v && v.ok ? v.local : null, V = v && v.ok ? v.visitante : null;
  const inicio = v && v.ok && v.inicio ? new Date(v.inicio) : null;
  const info = {
    local: partido.local, visitante: partido.visitante, liga: (v && v.liga) || "", fecha: partido.fecha,
    hora: inicio ? inicio.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) : "", mercado: (v && v.mercado) || "",
  };
  const nombreL = (L && (L.espn || L.nombre)) || partido.local, nombreV = (V && (V.espn || V.nombre)) || partido.visitante;

  const equipo = (t) => (
    <div className="pv-equipo">
      {t.escudo ? <img src={t.escudo} alt="" width={52} height={52} /> : <div style={{ width: 52, height: 52 }} />}
      <b>{t.nombre}</b>
      {t.espn && t.espn !== t.nombre ? <span className="chico suave">{t.espn}</span> : null}
    </div>
  );

  let cuerpo;
  if (!v) cuerpo = <div className="suave">📺 Buscando el partido en ESPN…</div>;
  else if (!v.ok) cuerpo = <div className="suave">📺 {v.motivo || "sin datos del partido"}</div>;
  else {
    const m = (v.estado === "post" ? MARCHA_FINAL : MARCHA_AHORA)[v.marcha];
    cuerpo = (
      <>
        <div className="fila envolver entre">
          <b>📺 {v.liga}</b>
          <span className="chico suave">{v.estadio}</span>
        </div>
        <div className="pv-marcador">
          {equipo(L)}
          <div className="pv-centro">
            {v.estado === "pre" ? (
              <>
                <div className="chico suave">⏳ Faltan</div>
                <Cuenta iso={v.inicio} />
                <div className="chico suave">
                  {inicio.toLocaleString("es", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} (hora de esta PC)
                </div>
              </>
            ) : (
              <>
                <div className="pv-goles num">{L.goles ?? "–"} – {V.goles ?? "–"}</div>
                <div>
                  {v.estado === "in" ? (
                    <><b className="baja">● EN VIVO</b> {v.reloj || v.detalle}</>
                  ) : (
                    <><b>FINAL</b> <span className="suave">{v.detalle}</span></>
                  )}
                </div>
              </>
            )}
          </div>
          {equipo(V)}
        </div>
        {v.estado !== "pre" ? (
          <div className={`pv-marcha ${m ? m[1] : "suave"}`}>{m ? m[0] : "Mercado que no sé seguir solo: " + (v.mercado || "")}</div>
        ) : null}
        {v.eventos.length ? (
          <div className="pila" style={{ gap: 3, marginTop: 8 }}>
            {v.eventos.map((x, i) => (
              <div key={i} className={`pv-evento ${x.lado === "v" ? "der" : ""}`}>
                {IC[x.tipo] || "•"} <b>{x.min}</b> {x.jugador}
                {x.detalle && !/^goal$/i.test(x.detalle) ? <span className="suave"> ({x.detalle})</span> : null}
                {x.asist ? <span className="suave"> asist. {x.asist}</span> : null}
              </div>
            ))}
          </div>
        ) : v.estado !== "pre" ? (
          <div className="suave" style={{ textAlign: "center", marginTop: 6 }}>Sin goles todavía</div>
        ) : null}
        {v.stats.length ? (
          <div className="pv-stats num">
            {v.stats.map((s) => (
              <span key={s.n} style={{ display: "contents" }}>
                <b style={{ textAlign: "right" }}>{s.l}</b>
                <span className="suave" style={{ textAlign: "center" }}>{s.n}</span>
                <b>{s.v}</b>
              </span>
            ))}
          </div>
        ) : null}
        <div className="chico suave derecha" style={{ marginTop: 6 }}>
          ESPN · actualizado {new Date(v.leido * 1000).toLocaleTimeString("es")}{" "}
          <a href="#" className="enlace" onClick={(e) => { e.preventDefault(); cargar(); }}>{cargando ? "…" : "↻"}</a>
        </div>
      </>
    );
  }

  return (
    <section className="tarjeta pv" id={"partido_" + partido.id}>
      <div className="tarjeta-cabeza">
        <h2>
          {partido.local} vs {partido.visitante} <span className="chico suave" style={{ fontWeight: 400 }}>· {partido.fecha}{info.mercado ? " · " + info.mercado : ""}</span>
        </h2>
        {onQuitar ? <button type="button" className="boton plano" title="Quitar este partido" onClick={onQuitar}>✕ Quitar</button> : null}
      </div>
      <div className="tarjeta-cuerpo">
        {cuerpo}
        <div className="fila envolver" style={{ marginTop: 10 }}>
          <span className="chico suave">Estadísticas:</span>
          <button type="button" className="boton" onClick={() => buscar("flashscore.com", nombreL, nombreV)}>🔎 Flashscore</button>
          <button type="button" className="boton" onClick={() => buscar("whoscored.com", nombreL, nombreV)}>🔎 WhoScored</button>
        </div>
        <MiniNavegador id={partido.id} info={info} />
        <FichaPartido v={v} />
      </div>
    </section>
  );
}
