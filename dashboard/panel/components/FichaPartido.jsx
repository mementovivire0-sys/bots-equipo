"use client";

// 📊 ESTADÍSTICAS DEL PARTIDO — 4 pestañas (Resumen / Estadísticas / Alineaciones / Previa), datos de ESPN.
// Traído de ASIGNADORbot (fichaPinta, v1.7.254–v1.7.260). Va ABIERTA y DEBAJO del mini navegador.
// Siempre salen las 4 pestañas; si una no tiene datos, sale atenuada con un aviso de cuándo aparecen.
// Solo la FORMA de verlo se parece a Flashscore/WhoScored (barras enfrentadas, línea de tiempo): nada de su marca ni datos.
import { useState } from "react";

const IC = { gol: "⚽", amarilla: "🟨", roja: "🟥", cambio: "🔄", penal_fallado: "❌" };
const VACIO = {
  resumen: "El minuto a minuto (goles, tarjetas, cambios) sale cuando empiece el partido.",
  stats: "Las estadísticas (posesión, tiros, córners, pases…) salen cuando empiece el partido.",
  alin: "Las alineaciones aún no están publicadas (suelen salir 1 hora antes).",
  previa: "ESPN no trae previa de este partido.",
};
const COL = { V: "var(--sube)", E: "#9a978f", D: "var(--baja)" };
const fmt = (n, u) => (n == null ? "–" : Math.round(n * 10) / 10 + u);
const fd = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "");

export default function FichaPartido({ v }) {
  const [abierto, setAbierto] = useState(true);
  const [tab, setTab] = useState("");
  const f = v && v.ok && v.ficha;
  if (!f || f.error) return null;
  const L = v.local, V = v.visitante;
  const tabs = [
    ["resumen", "Resumen", f.linea.length],
    ["stats", "Estadísticas", f.stats.length],
    ["alin", "Alineaciones", Object.values(f.alin).filter((a) => (a.jug || []).length).length],
    ["previa", "Previa", Object.keys(f.forma).length + f.h2h.length + f.tabla.length],
  ];
  const actual = tabs.some((t) => t[0] === tab) ? tab : v.estado === "pre" ? "previa" : "resumen";
  const hay = tabs.find((t) => t[0] === actual)[2];

  let c;
  if (!hay) c = <div className="suave fz-vacio">{VACIO[actual]}</div>;
  else if (actual === "resumen") {
    c = (
      <>
        <div className="fzG">1.er tiempo</div>
        {f.linea.map((x, i) =>
          x.tipo === "descanso" ? (
            <div key={i} className="fzG">2.º tiempo</div>
          ) : (
            <div key={i} className={`fzEv ${x.lado === "v" ? "der" : ""}`}>
              <span className="fzMin">{x.min}</span>
              <span>{IC[x.tipo] || "•"}</span>
              {x.tipo === "cambio" ? (
                <span>
                  <b className="sube">↑ {x.jugador}</b> <span className="baja">↓ {x.otro}</span>
                </span>
              ) : (
                <span>
                  <b>{x.jugador}</b>
                  {x.otro ? <span className="suave"> (asist. {x.otro})</span> : null}
                  {x.tipo === "gol" && /own/i.test(x.detalle) ? <span className="suave"> en propia puerta</span> : null}
                  {x.tipo === "gol" && /penal/i.test(x.detalle) ? <span className="suave"> de penalti</span> : null}
                  {x.tipo === "penal_fallado" ? <span className="suave"> penalti fallado</span> : null}
                </span>
              )}
            </div>
          )
        )}
      </>
    );
  } else if (actual === "stats") {
    c = (
      <>
        <div className="fzTop" style={{ marginBottom: 4 }}>
          <b>{L.nombre}</b>
          <span />
          <b>{V.nombre}</b>
        </div>
        {f.stats.map((g) => (
          <div key={g.g}>
            <div className="fzG">{g.g}</div>
            {g.filas.map((x) => {
              const a = x.l || 0, b = x.v || 0, t = a + b || 1;
              return (
                <div key={x.n} className="fzRow">
                  <div className="fzTop">
                    <b className={a > b ? "gana" : ""}>{fmt(x.l, x.u)}</b>
                    <span>{x.n}</span>
                    <b className={b > a ? "gana" : ""}>{fmt(x.v, x.u)}</b>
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
  } else if (actual === "alin") {
    const marcas = (n) =>
      f.linea.map((x, i) =>
        x.tipo === "gol" && x.jugador === n ? <span key={i}> ⚽<span className="suave">{x.min}</span></span>
        : (x.tipo === "amarilla" || x.tipo === "roja") && x.jugador === n ? <span key={i}> {IC[x.tipo]}</span>
        : x.tipo === "cambio" && x.otro === n ? <span key={i} className="baja"> ↓{x.min}</span>
        : x.tipo === "cambio" && x.jugador === n ? <span key={i} className="sube"> ↑{x.min}</span>
        : null
      );
    const jug = (p, i) => (
      <div key={i} className="fzJ" style={!p.tit && !p.entra ? { opacity: 0.6 } : undefined}>
        <span className="fzD">{p.d}</span>
        <span>
          {p.n}
          {p.p && p.p !== "SUB" ? <span className="suave"> {p.p}</span> : null}
          {marcas(p.n)}
        </span>
      </div>
    );
    c = (
      <div className="fz2">
        {[["l", L], ["v", V]].map(([k, eq]) => {
          const a = f.alin[k];
          if (!a || !(a.jug || []).length)
            return (
              <div key={k}>
                <div className="fzG">{eq.nombre}</div>
                <div className="suave">Sin alineación todavía</div>
              </div>
            );
          return (
            <div key={k}>
              <div className="fzG">{eq.nombre}{a.formacion ? " · " + a.formacion : ""}</div>
              {a.jug.filter((p) => p.tit).map(jug)}
              <div className="fzG">Suplentes</div>
              {a.jug.filter((p) => !p.tit).sort((x, y) => y.entra - x.entra).map(jug)}
            </div>
          );
        })}
      </div>
    );
  } else {
    const forma = (k, eq) => {
      const r = (f.forma[k] || []).slice().reverse();
      if (!r.length)
        return (
          <div key={k}>
            <div className="fzG">{eq.nombre}</div>
            <div className="suave">Sin datos</div>
          </div>
        );
      return (
        <div key={k}>
          <div className="fzG">{eq.nombre} · últimos {r.length}</div>
          <div style={{ textAlign: "center", margin: "4px 0" }}>
            <span className="fzF">{r.map((x, i) => <i key={i} style={{ background: COL[x.r] || "#9a978f" }}>{x.r}</i>)}</span>
          </div>
          {r.map((x, i) => (
            <div key={i} className="fzJ">
              <span className="suave" style={{ minWidth: 62 }}>{fd(x.fecha)}</span>
              <span style={{ flex: 1 }}>{x.casa ? "vs" : "en"} {x.rival}</span>
              <b style={{ color: COL[x.r] || "inherit" }}>{x.gf}-{x.gc}</b>
            </div>
          ))}
        </div>
      );
    };
    c = (
      <>
        <div className="fz2">{forma("l", L)}{forma("v", V)}</div>
        {f.h2h.length ? (
          <>
            <div className="fzG">Cara a cara</div>
            {f.h2h.map((x, i) => (
              <div key={i} className="fzJ">
                <span className="suave" style={{ minWidth: 62 }}>{fd(x.fecha)}</span>
                <span style={{ flex: 1, textAlign: "right" }}>{x.local}</span>
                <b style={{ minWidth: 44, textAlign: "center" }}>{x.gl} - {x.gv}</b>
                <span style={{ flex: 1 }}>{x.visitante}</span>
              </div>
            ))}
          </>
        ) : null}
        {f.tabla.length ? (
          <>
            <div className="fzG">Clasificación</div>
            <table className="fzT">
              <thead>
                <tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>Pts</th></tr>
              </thead>
              <tbody>
                {f.tabla.map((x, i) => (
                  <tr key={i} className={x.lado ? "yo" : ""}>
                    <td>{x.pos}</td><td>{x.eq}</td><td>{x.pj}</td><td>{x.g}</td><td>{x.e}</td><td>{x.p}</td><td>{x.dg}</td><td><b>{x.pts}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </>
    );
  }

  return (
    <details className="fz" open={abierto} onToggle={(e) => setAbierto(e.currentTarget.open)}>
      <summary>
        📊 Estadísticas del partido <span className="suave" style={{ fontWeight: 400 }}>· ESPN</span>
      </summary>
      <div className="fzTabs">
        {tabs.map((t) => (
          <button key={t[0]} type="button" className={t[0] === actual ? "on" : ""} style={t[2] ? undefined : { opacity: 0.55 }} onClick={() => setTab(t[0])}>
            {t[1]}
          </button>
        ))}
      </div>
      {c}
    </details>
  );
}
