"use client";

// Ficha de un partido del Espejo en vivo (datos de Flashscore / WhoScored que manda la extensión HQ Espejo).
// Pestañas: Resumen · Estadísticas · Alineaciones · Jugadores · H2H · WhoScored (según lo que haya llegado).
import { useState } from "react";
import { numero } from "@/lib/espejo_hq";

const ICONO = { gol: "⚽", autogol: "⚽", amarilla: "🟨", roja: "🟥", doble_amarilla: "🟨🟥", cambio: "🔁", penal_fallado: "❌", var: "📺" };

function Barras({ grupos, local, visitante }) {
  return (
    <>
      <div className="fzTop" style={{ marginBottom: 4 }}>
        <b>{local}</b>
        <span />
        <b>{visitante}</b>
      </div>
      {grupos.map((g) => (
        <div key={g.grupo}>
          <div className="fzG">{g.grupo}</div>
          {g.filas.map((x) => {
            const a = numero(x.local), b = numero(x.visitante), t = a + b || 1;
            return (
              <div key={x.nombre} className="fzRow">
                <div className="fzTop">
                  <b className={a > b ? "gana" : ""}>{x.local}</b>
                  <span>{x.nombre}</span>
                  <b className={b > a ? "gana" : ""}>{x.visitante}</b>
                </div>
                <div className="fzBar">
                  <div><i className={a && a >= b ? "gana" : ""} style={{ width: `${(100 * a) / t}%` }} /></div>
                  <div><i className={b && b >= a ? "gana" : ""} style={{ width: `${(100 * b) / t}%` }} /></div>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

/** Antes del partido (v0.18.0): bajas, forma, tabla y la previa de Flashscore — lo que usa el Analista. */
function Previa({ v, p }) {
  const bajas = (lado) => (v.no_juegan || []).filter((x) => x.lado === lado);
  return (
    <div style={{ marginBottom: 12 }}>
      {(v.forma || []).length ? (
        <div className="chico" style={{ marginBottom: 8 }}>
          {v.forma.map((f) => (
            <div key={f.equipo}><b>{f.pos ? `${f.pos}. ` : ""}{f.equipo}</b> · forma <span className="esp-forma">{f.forma}</span></div>
          ))}
        </div>
      ) : null}
      {(v.no_juegan || []).length ? (
        <div className="esp-bajas-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 8 }}>
          {[["local", p.local], ["visitante", p.visitante]].map(([lado, nombre]) => (
            <div key={lado}>
              <div className="fzG">Bajas · {nombre}</div>
              {bajas(lado).length ? bajas(lado).map((x) => (
                <div key={x.jugador} className="chico">{x.jugador} <span className="suave">{x.motivo}</span></div>
              )) : <div className="chico suave">Ninguna</div>}
            </div>
          ))}
        </div>
      ) : null}
      {(v.tabla || []).length ? (
        <div className="chico suave" style={{ marginBottom: 8 }}>
          Tabla: {v.tabla.map((t) => `${t.pos}. ${t.equipo} (${t.pts} pts, ${t.goles})`).join(" · ")}
        </div>
      ) : null}
      {v.texto ? <details className="chico"><summary>Previa de Flashscore</summary><p style={{ whiteSpace: "pre-wrap" }}>{v.texto}</p></details> : null}
    </div>
  );
}

function Resumen({ d, p }) {
  const inc = d.incidentes || [];
  const porPeriodo = [];
  for (const x of inc) {
    let g = porPeriodo.find((y) => y.periodo === x.periodo);
    if (!g) porPeriodo.push((g = { periodo: x.periodo, lista: [] }));
    g.lista.push(x);
  }
  const marc = Object.fromEntries((d.periodos || []).map((x) => [x.nombre, x.marcador]));
  return (
    <>
      {d.previa ? <Previa v={d.previa} p={p} /> : null}
      {porPeriodo.length ? porPeriodo.map((g) => (
        <div key={g.periodo || "p"}>
          <div className="fzG">{g.periodo || "Partido"}{marc[g.periodo] ? ` · ${marc[g.periodo]}` : ""}</div>
          {g.lista.map((x, i) => (
            <div key={i} className="esp-inc" style={{ justifyContent: x.lado === "local" ? "flex-start" : "flex-end" }} title={x.texto || ""}>
              {x.lado === "local" ? <span className="fzMin">{x.min}</span> : null}
              <span>{ICONO[x.tipo] || "•"}</span>
              <span>
                <b>{x.jugador}</b>
                {x.tipo === "cambio" && x.otro ? <span className="baja"> ↓ {x.otro}</span> : x.otro ? <span className="suave"> ({x.otro.replace(/^\(+|\)+$/g, "")})</span> : null}
                {x.detalle ? <span className="suave"> · {x.detalle}</span> : null}
              </span>
              {x.lado !== "local" ? <span className="fzMin">{x.min}</span> : null}
            </div>
          ))}
        </div>
      )) : d.previa ? null : <div className="suave fz-vacio">Sin incidentes todavía.</div>}
      {d.estadisticas_resumen ? <Barras grupos={d.estadisticas_resumen} local={p.local} visitante={p.visitante} /> : null}
      {d.info ? (
        <div className="chico suave" style={{ marginTop: 10 }}>
          {Object.entries(d.info).map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}
        </div>
      ) : null}
    </>
  );
}

function Alineaciones({ a, p }) {
  const lado = (eq, nombre) => (
    <div>
      <div className="fzG">{nombre}{eq.formacion ? ` · ${eq.formacion}` : ""}</div>
      {(eq.titulares || []).map((j) => (
        <div key={j.id || j.nombre} className="esp-jug">
          <span className="fzD">{j.dorsal}</span> <span>{j.nombre}</span>
          {j.nota ? <span className={`esp-nota ${Number(j.nota) >= 7 ? "alta" : Number(j.nota) < 6.3 ? "baja" : ""}`}>{j.nota}</span> : null}
        </div>
      ))}
      {Object.entries(eq.grupos || {})
        .filter(([t]) => !/starting|titular/i.test(t))
        .map(([t, lista]) => (
          <div key={t}>
            <div className="fzG">{t}</div>
            {lista.map((j, i) => <div key={i} className="esp-jug suave"><span className="fzD">{j.dorsal}</span> {j.nombre} {j.rol}</div>)}
          </div>
        ))}
    </div>
  );
  return <div className="fz2">{lado(a.local || {}, p.local)}{lado(a.visitante || {}, p.visitante)}</div>;
}

function Jugadores({ j }) {
  const [orden, setOrden] = useState(j.columnas[0] || "");
  const filas = [...j.filas].sort((x, y) => numero(y.valores[orden]) - numero(x.valores[orden]));
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="esp-tabla">
        <thead>
          <tr>
            <th>Jugador</th>
            {j.columnas.map((c) => (
              <th key={c} onClick={() => setOrden(c)} className={c === orden ? "on" : ""} title="Ordenar">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i}>
              <td><b>{f.nombre}</b> <span className="suave chico">{f.posicion}{f.lado ? ` · ${f.lado}` : ""}</span></td>
              {j.columnas.map((c) => <td key={c}>{f.valores[c]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function H2H({ h }) {
  return h.map((s) => (
    <div key={s.titulo}>
      <div className="fzG">{s.titulo}</div>
      {s.partidos.map((x, i) => (
        <div key={i} className="esp-h2h">
          <span className="suave">{x.fecha}</span>
          <span className="suave chico">{x.torneo}</span>
          <span>{x.local} <b>{x.resultado}</b> {x.visitante}</span>
          {x.forma ? <span className={`esp-forma f${x.forma}`}>{x.forma}</span> : <span />}
        </div>
      ))}
    </div>
  ));
}

function WhoScored({ w, p }) {
  if (!w) return null;
  const eq = (e, nombre) => (
    <div>
      <div className="fzG">{nombre}{e.formacion ? ` · ${e.formacion}` : ""}{e.nota_media != null ? ` · nota ${e.nota_media}` : ""}</div>
      {(e.jugadores || []).map((j) => (
        <div key={j.id || j.nombre} className="esp-jug" style={!j.titular ? { opacity: 0.65 } : undefined}>
          <span className="fzD">{j.dorsal}</span> <span>{j.nombre}</span> <span className="suave chico">{j.posicion}</span>
          {j.mvp ? <span title="Mejor del partido"> ⭐</span> : null}
          {j.nota != null ? <span className={`esp-nota ${j.nota >= 7 ? "alta" : j.nota < 6.3 ? "baja" : ""}`}>{j.nota}</span> : null}
        </div>
      ))}
    </div>
  );
  const grupos = [{
    grupo: "Estadísticas (WhoScored)",
    filas: (w.local.estadisticas || []).map((s) => ({
      nombre: s.nombre,
      local: s.valor,
      visitante: ((w.visitante.estadisticas || []).find((x) => x.clave === s.clave) || {}).valor ?? "-",
    })),
  }];
  return (
    <>
      <p className="chico suave" style={{ marginTop: 0 }}>
        {w.mvp ? <>⭐ Mejor del partido: <b>{w.mvp}</b> · </> : null}
        {w.arbitro ? <>Árbitro: {w.arbitro} · </> : null}
        {w.estadio ? <>{w.estadio}</> : null}
      </p>
      <div className="fz2">{eq(w.local, p.local)}{eq(w.visitante, p.visitante)}</div>
      {(w.eventos || []).length ? (
        <>
          <div className="fzG">Eventos</div>
          {w.eventos.map((e, i) => (
            <div key={i} className="chico"><span className="fzMin">{e.minuto}</span> {e.tipo}{e.detalle ? ` (${e.detalle})` : ""} · <b>{e.jugador}</b>{e.otro ? ` → ${e.otro}` : ""} <span className="suave">{e.lado}</span></div>
          ))}
        </>
      ) : null}
      {grupos[0].filas.length ? <Barras grupos={grupos} local={p.local} visitante={p.visitante} /> : null}
    </>
  );
}

export default function EspejoPartido({ p }) {
  const d = p.datos || {};
  const pestanas = [
    ["resumen", "Resumen", Boolean(d.incidentes || d.estadisticas_resumen || d.info || d.previa)],
    ["stats", "Estadísticas", Boolean(d.estadisticas)],
    ["alin", "Alineaciones", Boolean(d.alineaciones)],
    ["jug", "Jugadores", Boolean(d.jugadores && d.jugadores.filas && d.jugadores.filas.length)],
    ["h2h", "H2H", Boolean(d.h2h)],
    ["ws", "WhoScored", Boolean(d.whoscored)],
  ].filter((x) => x[2]);
  const [actual, setActual] = useState((pestanas[0] || [])[0] || "");
  const activa = pestanas.some(([k]) => k === actual) ? actual : (pestanas[0] || [])[0] || "";
  if (d.diagnostico && !pestanas.length) {
    return (
      <p className="chico suave">
        La extensión abrió la página pero no encontró los datos del partido. Se guardó un diagnóstico para ajustar el
        lector ({d.diagnostico.titulo || "sin título"}).
      </p>
    );
  }
  if (!pestanas.length) return <p className="chico suave">Todavía no llegó nada de este partido.</p>;
  return (
    <div>
      <div className="fzTabs">
        {pestanas.map(([k, t]) => (
          <button key={k} type="button" className={activa === k ? "on" : ""} onClick={() => setActual(k)}>{t}</button>
        ))}
      </div>
      {activa === "resumen" ? <Resumen d={d} p={p} /> : null}
      {activa === "stats" ? <Barras grupos={d.estadisticas} local={p.local} visitante={p.visitante} /> : null}
      {activa === "alin" ? <Alineaciones a={d.alineaciones} p={p} /> : null}
      {activa === "jug" ? <Jugadores j={d.jugadores} /> : null}
      {activa === "h2h" ? <H2H h={d.h2h} /> : null}
      {activa === "ws" ? <WhoScored w={d.whoscored} p={p} /> : null}
    </div>
  );
}
