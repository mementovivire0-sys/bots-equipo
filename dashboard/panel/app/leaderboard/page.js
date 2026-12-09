"use client";

// LEADERBOARD — podio visual y clasificación limpia del equipo en Supabase.
import { useEffect, useMemo, useState } from "react";
import { useSesion } from "@/components/SesionContext";
import { Boton, Insignia, Miniatura, Pagina, Tarjeta } from "@/components/ui";
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { dinero, pct } from "@/lib/formato";

const MEDALLAS = ["🥇 1.º", "🥈 2.º", "🥉 3.º"];

export default function Leaderboard() {
  const { usuario } = useSesion();
  const [perfiles, setPerfiles] = useState([]);
  const [participaciones, setParticipaciones] = useState([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    if (!SUPABASE_ACTIVO || !supabase) {
      setCargando(false);
      return;
    }
    let cancelado = false;
    Promise.all([
      supabase.from("perfiles").select("id, nombre, bankroll_inicial, moneda"),
      supabase.from("participaciones").select("usuario_id, monto_apostado, estado, resultado"),
    ]).then(([p, parts]) => {
      if (cancelado) return;
      setPerfiles(p.data || []);
      setParticipaciones(parts.data || []);
      setCargando(false);
    });
    return () => {
      cancelado = true;
    };
  }, []);

  const ranking = useMemo(() => {
    return perfiles
      .map((p) => {
        const mios = participaciones.filter((x) => x.usuario_id === p.id);
        const cerradas = mios.filter((x) => !["Pendiente", "Abierta"].includes(x.estado));
        const ganadas = cerradas.filter((x) => Number(x.resultado) > 0).length;
        const perdidas = cerradas.filter((x) => Number(x.resultado) < 0).length;
        const apostado = cerradas.reduce((a, x) => a + (Number(x.monto_apostado) || 0), 0);
        const beneficio = cerradas.reduce((a, x) => a + (Number(x.resultado) || 0), 0);
        const bankrollInicial = Number(p.bankroll_inicial) || 1000;
        return {
          id: p.id,
          nombre: p.nombre || "Socio",
          esTuCuenta: p.id === usuario?.id,
          totalEntradas: mios.length,
          pendientes: mios.length - cerradas.length,
          ganadas,
          perdidas,
          apostado,
          beneficio,
          roi: apostado > 0 ? beneficio / apostado : 0,
          acierto: cerradas.length > 0 ? ganadas / cerradas.length : 0,
          bankrollActual: bankrollInicial + beneficio,
        };
      })
      .sort((a, b) => b.beneficio - a.beneficio || b.roi - a.roi || b.totalEntradas - a.totalEntradas);
  }, [perfiles, participaciones, usuario?.id]);

  return (
    <Pagina
      titulo="Leaderboard"
      subtitulo="Clasificación real del equipo según apuestas cerradas en Supabase"
      acciones={<Boton href="/apuestas">Mis Apuestas</Boton>}
    >
      {cargando ? (
        <Tarjeta><p className="suave" style={{ margin: 0 }}>Cargando clasificación del equipo…</p></Tarjeta>
      ) : ranking.length === 0 ? (
        <Tarjeta titulo="Sin miembros registrados todavía">
          <p className="suave" style={{ margin: 0 }}>Cuando los socios registren sus apuestas en HeadQuarters aparecerán aquí.</p>
        </Tarjeta>
      ) : (
        <div className="pila" style={{ gap: 18 }}>
          {/* Podio visual del equipo */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
            {ranking.slice(0, 3).map((s, idx) => (
              <Tarjeta
                key={s.id}
                style={s.esTuCuenta ? { borderColor: "#10b981", boxShadow: "0 6px 22px rgba(16, 185, 129, 0.08)" } : undefined}
              >
                <div className="pila" style={{ gap: 12 }}>
                  <div className="fila entre">
                    <span className="fuerte" style={{ fontSize: 14 }}>{MEDALLAS[idx] || `#${idx + 1}`}</span>
                    {s.esTuCuenta ? <Insignia tono="exito">Tu cuenta</Insignia> : <Insignia tono="info">Socio</Insignia>}
                  </div>
                  <div className="fila" style={{ gap: 12 }}>
                    <Miniatura texto={s.nombre} grande />
                    <div style={{ minWidth: 0 }}>
                      <div className="fuerte" style={{ fontSize: 16, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {s.nombre}
                      </div>
                      <div className="chico suave">
                        {s.totalEntradas} apuesta{s.totalEntradas === 1 ? "" : "s"}
                        {s.pendientes > 0 ? ` · ${s.pendientes} en juego` : ""}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                      <div className="chico suave">Ganancia neta</div>
                      <div className={`fuerte num ${s.beneficio >= 0 ? "sube" : "baja"}`} style={{ fontSize: 15, marginTop: 2 }}>
                        {dinero(s.beneficio, true)}
                      </div>
                    </div>
                    <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                      <div className="chico suave">Bankroll</div>
                      <div className="fuerte num" style={{ fontSize: 15, marginTop: 2 }}>{dinero(s.bankrollActual)}</div>
                    </div>
                  </div>
                  <div className="fila entre chico suave" style={{ paddingTop: 6, borderTop: "1px solid var(--borde)" }}>
                    <span>Acierto: <strong style={{ color: "var(--texto)" }}>{pct(s.acierto)}</strong> ({s.ganadas}G · {s.perdidas}P)</span>
                    <span>ROI: <strong className={s.roi >= 0 ? "sube" : "baja"}>{pct(s.roi, true)}</strong></span>
                  </div>
                </div>
              </Tarjeta>
            ))}
          </div>

          {/* Tabla comparativa ordenada */}
          <Tarjeta titulo="Tabla completa" sinPadding>
            <div className="tabla-envoltura" style={{ marginTop: 8 }}>
              <table className="tabla">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>Pos.</th>
                    <th>Socio</th>
                    <th className="derecha">Apuestas</th>
                    <th className="derecha">Récord</th>
                    <th className="derecha">% Acierto</th>
                    <th className="derecha">ROI</th>
                    <th className="derecha">Ganancia</th>
                    <th className="derecha">Bankroll</th>
                  </tr>
                </thead>
                <tbody>
                  {ranking.map((s, idx) => (
                    <tr key={s.id} style={s.esTuCuenta ? { background: "rgba(16, 185, 129, 0.05)" } : undefined}>
                      <td className="fuerte num">#{idx + 1}</td>
                      <td>
                        <div className="fila" style={{ gap: 10 }}>
                          <Miniatura texto={s.nombre} />
                          <span className="fuerte">{s.nombre}</span>
                          {s.esTuCuenta ? <Insignia tono="exito">Tú</Insignia> : null}
                        </div>
                      </td>
                      <td className="derecha num">{s.totalEntradas}</td>
                      <td className="derecha num">{s.ganadas}G · {s.perdidas}P</td>
                      <td className="derecha num">{pct(s.acierto)}</td>
                      <td className={`derecha num fuerte ${s.roi >= 0 ? "sube" : "baja"}`}>{pct(s.roi, true)}</td>
                      <td className={`derecha num fuerte ${s.beneficio >= 0 ? "sube" : "baja"}`}>{dinero(s.beneficio, true)}</td>
                      <td className="derecha num fuerte">{dinero(s.bankrollActual)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Tarjeta>
        </div>
      )}
    </Pagina>
  );
}
