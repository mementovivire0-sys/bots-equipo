"use client";

// LEADERBOARD — clasificación real del equipo (socios ordenados por rendimiento real en Supabase).
import { useEffect, useMemo, useState } from "react";
import { useSesion } from "@/components/SesionContext";
import { Boton, Insignia, Miniatura, Pagina, Tarjeta } from "@/components/ui";
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { dinero, pct } from "@/lib/formato";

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
      .sort((a, b) => b.beneficio - a.beneficio || b.roi - a.roi);
  }, [perfiles, participaciones, usuario?.id]);

  return (
    <Pagina
      titulo="Leaderboard"
      subtitulo="Clasificación real del equipo según resultados cerrados en Supabase"
      ancho="ancha"
      acciones={<Boton href="/apuestas">Mis apuestas</Boton>}
    >
      {cargando ? (
        <Tarjeta><p className="suave" style={{ margin: 0 }}>Cargando clasificación del equipo…</p></Tarjeta>
      ) : ranking.length === 0 ? (
        <Tarjeta titulo="Sin miembros registrados todavía">
          <p className="suave" style={{ margin: 0 }}>Cuando los socios registren sus apuestas en HeadQuarters aparecerán aquí.</p>
        </Tarjeta>
      ) : (
        <Tarjeta titulo="Clasificación actual" sinPadding>
          <div className="tabla-envoltura" style={{ marginTop: 8 }}>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Pos.</th>
                  <th>Socio</th>
                  <th className="derecha">Apuestas</th>
                  <th className="derecha">Ganadas / Perdidas</th>
                  <th className="derecha">% Acierto</th>
                  <th className="derecha">ROI</th>
                  <th className="derecha">Ganancia neta</th>
                  <th className="derecha">Bankroll</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((s, idx) => (
                  <tr key={s.id} style={s.esTuCuenta ? { background: "rgba(16, 185, 129, 0.06)" } : undefined}>
                    <td className="fuerte num">#{idx + 1}</td>
                    <td>
                      <div className="fila" style={{ gap: 10 }}>
                        <Miniatura texto={s.nombre} />
                        <div>
                          <span className="fuerte">{s.nombre}</span>
                          {s.esTuCuenta ? <span style={{ marginLeft: 6 }}><Insignia tono="exito">Tú</Insignia></span> : null}
                        </div>
                      </div>
                    </td>
                    <td className="derecha num">
                      {s.totalEntradas}
                      {s.pendientes > 0 ? <span className="chico suave"> ({s.pendientes} pend.)</span> : null}
                    </td>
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
      )}
    </Pagina>
  );
}
