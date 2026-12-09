"use client";

// SEÑALES — bandeja en tiempo real (Supabase Realtime) con alertas sonoras para picks BUENA (EV+),
// calculadora de cuota en vivo para señales sin cuota, edición de monto/cuota al entrar en tu sesión
// y Ranking real de grupos de Telegram por ROI y % de acierto.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSesion } from "@/components/SesionContext";
import { Boton, Datos, Insignia, Miniatura, Pagina, Tarjeta } from "@/components/ui";
import { cargarSenalesReales } from "@/lib/bots_hq";
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { sonidoExito } from "@/lib/sonidos";
import { dinero, hace, pct } from "@/lib/formato";

const FILTROS = [
  { id: "Activas", label: "Activas" },
  { id: "BUENA", label: "Buenas (EV+)" },
  { id: "JUSTA", label: "Sin valor" },
  { id: "NO", label: "No apostar" },
  { id: "REVISAR", label: "Sin cuota" },
  { id: "CADUCADA", label: "Caducadas" },
];

function calcularKellyUnidades(probReal, cuota) {
  if (!probReal || !cuota || cuota <= 1) return 0;
  const ev = probReal * cuota - 1;
  if (ev <= 0) return 0;
  const kelly = ev / (cuota - 1);
  const tope = cuota > 4 ? 1.5 : 3;
  return Math.max(0.5, Math.min(tope, Math.round(kelly * 0.25 * 100 * 2) / 2));
}

export default function Senales() {
  const { usuario, datosVista, registrarEntrada, supabaseActivo } = useSesion();
  const [senalesReales, setSenalesReales] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [vista, setVista] = useState("bandeja"); // "bandeja" | "ranking"
  const [filtro, setFiltro] = useState("Activas");
  const [elegido, setElegido] = useState(null);
  const [alertasActivas, setAlertasActivas] = useState(true);
  const [avisoRealtime, setAvisoRealtime] = useState("");
  const [casaElegida, setCasaElegida] = useState("Bet365");
  const [cuotasCustom, setCuotasCustom] = useState({});
  const [montosCustom, setMontosCustom] = useState({});
  const [estadoReg, setEstadoReg] = useState({});
  const alertasRef = useRef(true);
  alertasRef.current = alertasActivas;

  const bankrollPersonal = Number(datosVista?.bankroll) || Number(usuario?.bankroll) || 1000;

  const refrescar = useCallback(async () => {
    if (!supabaseActivo) return;
    setCargando(true);
    const res = await cargarSenalesReales(120);
    if (res.ok) setSenalesReales(res.senales);
    setCargando(false);
  }, [supabaseActivo]);

  useEffect(() => {
    refrescar();
    if (!SUPABASE_ACTIVO || !supabase) return;

    // Suscripción en tiempo real (0 segundos) a nuevos picks y resultados en senales_hq
    const canal = supabase
      .channel("senales-hq-vivo")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "senales_hq" },
        (payload) => {
          if (payload.eventType === "INSERT" && payload.new) {
            const nueva = payload.new;
            setSenalesReales((prev) => [nueva, ...prev.filter((x) => x.id !== nueva.id)].slice(0, 120));
            if (nueva.veredicto === "BUENA") {
              setAvisoRealtime(`Nueva señal BUENA (EV+): ${nueva.evento} · ${nueva.seleccion}`);
              if (alertasRef.current) sonidoExito();
            }
          } else if (payload.eventType === "UPDATE" && payload.new) {
            const act = payload.new;
            setSenalesReales((prev) => prev.map((x) => (x.id === act.id ? act : x)));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, [refrescar]);

  const items = useMemo(
    () =>
      senalesReales.map((s) => ({
        id: s.id,
        fuente: s.grupo || (s.origen === "propio" ? "Picks Propios IA" : "Telegram"),
        origen: s.origen || "grupo",
        botId: s.bot_id || "analista_apuestas",
        tipster: s.tipster || "",
        fecha: s.creado_en,
        evento: s.evento,
        seleccion: s.seleccion,
        deporte: s.deporte,
        cuota: s.cuota != null ? Number(s.cuota) : null,
        probReal: s.prob_real != null ? Number(s.prob_real) : null,
        probMercado: s.prob_mercado != null ? Number(s.prob_mercado) : null,
        ev: s.ev != null ? Number(s.ev) : null,
        confianza: s.confianza,
        stake: Number(s.stake) || 0,
        veredicto: s.veredicto || "REVISAR",
        resultadoPick: s.resultado || "pendiente",
        marcador: s.marcador || "",
        resumen: s.resumen || "",
        razones: Array.isArray(s.razones) ? s.razones : [],
        riesgos: Array.isArray(s.riesgos) ? s.riesgos : [],
        texto: `${s.evento}\n${s.seleccion}${s.cuota ? ` @${Number(s.cuota).toFixed(2)}` : ""}`,
      })),
    [senalesReales]
  );

  // Ranking real por grupo de Telegram (ROI 1u plana y % acierto)
  const rankingGrupos = useMemo(() => {
    const mapa = {};
    for (const s of items) {
      const nombre = s.fuente;
      if (!mapa[nombre]) {
        mapa[nombre] = { grupo: nombre, total: 0, buenas: 0, ganadas: 0, perdidas: 0, nulas: 0, unidades: 0 };
      }
      const g = mapa[nombre];
      g.total += 1;
      if (s.veredicto === "BUENA") g.buenas += 1;
      if (s.resultadoPick === "ganada") {
        g.ganadas += 1;
        g.unidades += (s.cuota && s.cuota > 1 ? s.cuota : 1.9) - 1;
      } else if (s.resultadoPick === "perdida") {
        g.perdidas += 1;
        g.unidades -= 1;
      } else if (s.resultadoPick === "nula") {
        g.nulas += 1;
      }
    }
    return Object.values(mapa)
      .map((g) => {
        const decididas = g.ganadas + g.perdidas;
        return {
          ...g,
          decididas,
          acierto: decididas > 0 ? g.ganadas / decididas : null,
          roi: decididas > 0 ? g.unidades / decididas : null,
        };
      })
      .sort((a, b) => (b.roi ?? -999) - (a.roi ?? -999) || b.total - a.total);
  }, [items]);

  const lista = useMemo(() => {
    return items.filter((m) => {
      if (filtro === "Activas") return m.veredicto !== "CADUCADA";
      return m.veredicto === filtro;
    });
  }, [items, filtro]);

  const m = lista.find((x) => x.id === elegido) || lista[0];

  // Cálculo en vivo si el usuario escribe su propia cuota (ideal para señales REVISAR o cuota distinta)
  const cuotaActiva = m
    ? Number(cuotasCustom[m.id] ?? (m.cuota != null ? m.cuota : "")) || null
    : null;
  const evEnVivo = m
    ? cuotaActiva && m.probReal
      ? m.probReal * cuotaActiva - 1
      : m.ev
    : null;
  const stakeUnidadesVivo = m
    ? cuotaActiva && m.probReal
      ? calcularKellyUnidades(m.probReal, cuotaActiva) || (m.stake || 1)
      : m.stake || 1
    : 1;
  const montoSugerido = Math.max(1, Math.round(bankrollPersonal * (stakeUnidadesVivo / 100) * 100) / 100);
  const montoFinal = m && montosCustom[m.id] !== undefined ? Number(montosCustom[m.id]) : montoSugerido;

  async function entrarEnSenal(s) {
    const montoNum = Number(montoFinal);
    if (!montoNum || montoNum <= 0) {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "error", mensaje: "Escribe un monto mayor a 0." } }));
      return;
    }
    setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "guardando" } }));
    const r = await registrarEntrada({
      titulo: s.evento,
      tipo: "Apuesta",
      detalle: `${s.seleccion}${evEnVivo != null ? ` · EV ${pct(evEnVivo, true)}` : ""}`,
      fuente: s.fuente,
      casa: casaElegida,
      monto: montoNum,
      cuota: cuotaActiva,
      veredicto: s.veredicto === "BUENA" ? "BUENA" : s.veredicto === "JUSTA" ? "REGULAR" : "MALA",
      notas: s.resumen,
    });
    if (r?.ok) {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "ok", monto: montoNum } }));
    } else {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "error", mensaje: r?.error || "No se pudo guardar." } }));
    }
  }

  return (
    <Pagina
      titulo="Señales"
      subtitulo="Tiempo real (0 s) desde tus grupos de Telegram + Ranking real de grupos por ROI"
      ancho="ancha"
      insignia={<Insignia tono={items.length > 0 ? "exito" : "info"}>{items.length} reales · en vivo</Insignia>}
      acciones={
        <>
          <Boton onClick={() => setAlertasActivas((v) => !v)}>
            {alertasActivas ? "🔔 Alertas EV+ ON" : "🔕 Silenciadas"}
          </Boton>
          <Boton onClick={() => setVista(vista === "bandeja" ? "ranking" : "bandeja")}>
            {vista === "bandeja" ? "Ver ranking de grupos" : "Volver a señales"}
          </Boton>
          <Boton onClick={refrescar} disabled={cargando}>{cargando ? "Actualizando…" : "Actualizar"}</Boton>
        </>
      }
    >
      {avisoRealtime ? (
        <div className="banner" style={{ marginBottom: 14 }}>
          <div className="crece">
            <p><strong>{avisoRealtime}</strong></p>
          </div>
          <Boton onClick={() => setAvisoRealtime("")}>Cerrar</Boton>
        </div>
      ) : null}

      {items.length === 0 ? (
        <Tarjeta titulo="Sin señales todavía">
          <p className="suave" style={{ margin: 0, lineHeight: 1.6 }}>
            Esta bandeja está conectada en tiempo real a Supabase (<code className="codigo">senales_hq</code>). En cuanto tu bot analice un pick de Telegram, aparecerá aquí al instante.
          </p>
        </Tarjeta>
      ) : vista === "ranking" ? (
        <Tarjeta
          titulo="Ranking real de tus grupos de Telegram (1u plana)"
          accion={<Boton href="/bots">Activar / quitar grupos</Boton>}
          sinPadding
        >
          <div className="tabla-envoltura" style={{ marginTop: 8 }}>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Grupo / Fuente</th>
                  <th className="derecha">Picks</th>
                  <th className="derecha">Buenas (EV+)</th>
                  <th className="derecha">Ganadas / Perdidas</th>
                  <th className="derecha">% Acierto</th>
                  <th className="derecha">ROI real</th>
                </tr>
              </thead>
              <tbody>
                {rankingGrupos.map((g) => (
                  <tr key={g.grupo}>
                    <td className="fuerte">{g.grupo}</td>
                    <td className="derecha num">{g.total}</td>
                    <td className="derecha num">{g.buenas}</td>
                    <td className="derecha num">
                      {g.decididas > 0 ? `${g.ganadas}G · ${g.perdidas}P${g.nulas ? ` · ${g.nulas}N` : ""}` : <span className="tenue">Esperando cierre</span>}
                    </td>
                    <td className="derecha num">{g.acierto != null ? pct(g.acierto) : "—"}</td>
                    <td className={`derecha num fuerte ${g.roi != null ? (g.roi >= 0 ? "sube" : "baja") : "suave"}`}>
                      {g.roi != null ? pct(g.roi, true) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      ) : (
        <div className="dos-columnas" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.3fr)" }}>
          <section className="tarjeta">
            <div className="pestanas" style={{ flexWrap: "wrap" }}>
              {FILTROS.map((f) => (
                <button key={f.id} className={`pestana ${f.id === filtro ? "activa" : ""}`} onClick={() => setFiltro(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
            <div className="lista">
              {lista.length === 0 ? (
                <div className="lista-item chico suave">No hay señales en este filtro.</div>
              ) : (
                lista.map((x) => (
                  <button
                    key={x.id}
                    className="lista-item"
                    onClick={() => setElegido(x.id)}
                    style={{ border: 0, borderTop: "1px solid var(--borde)", textAlign: "left", cursor: "pointer", background: x.id === m?.id ? "var(--superficie-seleccionada)" : "transparent", width: "100%" }}
                  >
                    <Miniatura texto={x.fuente} />
                    <div className="crece" style={{ minWidth: 0 }}>
                      <div className="fila entre">
                        <span className="fuerte" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.evento}</span>
                        <span className="chico tenue">{hace(x.fecha, new Date().toISOString())}</span>
                      </div>
                      <div className="chico suave" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {x.fuente} · {x.seleccion}
                      </div>
                    </div>
                    <div className="fila" style={{ gap: 4 }}>
                      {x.resultadoPick !== "pendiente" ? (
                        <Insignia tono={x.resultadoPick === "ganada" ? "exito" : x.resultadoPick === "perdida" ? "critico" : "info"}>
                          {x.resultadoPick.toUpperCase()}
                        </Insignia>
                      ) : null}
                      <Insignia>{x.veredicto === "JUSTA" ? "REGULAR" : x.veredicto === "NO" ? "MALA" : x.veredicto}</Insignia>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          {m ? (
            <div className="pila">
              <Tarjeta
                titulo={m.evento}
                accion={<span className="chico suave">{m.fuente} · {hace(m.fecha, new Date().toISOString())}</span>}
              >
                <div className="burbuja">{m.texto}</div>
                {m.resultadoPick !== "pendiente" ? (
                  <div className="fila" style={{ marginTop: 10, gap: 8 }}>
                    <Insignia tono={m.resultadoPick === "ganada" ? "exito" : m.resultadoPick === "perdida" ? "critico" : "info"}>
                      Resultado: {m.resultadoPick.toUpperCase()}
                    </Insignia>
                    {m.marcador ? <span className="chico suave">Marcador: {m.marcador}</span> : null}
                  </div>
                ) : null}
              </Tarjeta>

              <Tarjeta
                titulo="Análisis del bot"
                accion={<Insignia>{m.veredicto === "JUSTA" ? "REGULAR" : m.veredicto === "NO" ? "MALA" : m.veredicto}</Insignia>}
              >
                <Datos
                  filas={[
                    ["Selección", m.seleccion],
                    ["Cuota actual", cuotaActiva ? `@${cuotaActiva.toFixed(2)}` : "Sin cuota (escríbela abajo para calcular EV)"],
                    ["Valor esperado (EV)", evEnVivo == null ? "—" : <span className={evEnVivo >= 0 ? "sube fuerte" : "baja"}>{pct(evEnVivo, true)}</span>],
                    ["Probabilidad real", m.probReal != null ? `${(m.probReal * 100).toFixed(1)}%${m.probMercado != null ? ` (mercado ${(m.probMercado * 100).toFixed(1)}%)` : ""}` : "—"],
                    ["Stake Kelly sugerido", `${stakeUnidadesVivo}u → ${dinero(montoSugerido)} (sobre tu bankroll ${dinero(bankrollPersonal)})`],
                    ["Resumen", m.resumen || "—"],
                  ]}
                />

                {m.razones.length > 0 ? (
                  <div style={{ marginTop: 12 }}>
                    <div className="chico fuerte" style={{ marginBottom: 4 }}>Razones</div>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {m.razones.map((r, i) => <li key={i} className="chico suave">{r}</li>)}
                    </ul>
                  </div>
                ) : null}

                {m.riesgos.length > 0 ? (
                  <div style={{ marginTop: 10 }}>
                    <div className="chico fuerte" style={{ marginBottom: 4 }}>Riesgos</div>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {m.riesgos.map((r, i) => <li key={i} className="chico suave">{r}</li>)}
                    </ul>
                  </div>
                ) : null}

                {/* Controles editables antes de entrar en tu sesión */}
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--borde)" }}>
                  <div className="fila" style={{ flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
                    <div style={{ width: 115 }}>
                      <label className="chico suave" style={{ display: "block", marginBottom: 3 }}>Tu cuota</label>
                      <input
                        type="number"
                        step="0.01"
                        min="1.01"
                        className="campo num"
                        placeholder="Ej. 1.95"
                        value={cuotasCustom[m.id] ?? (m.cuota != null ? String(m.cuota) : "")}
                        onChange={(e) => setCuotasCustom((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      />
                    </div>
                    <div style={{ width: 120 }}>
                      <label className="chico suave" style={{ display: "block", marginBottom: 3 }}>Monto ($)</label>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        className="campo num"
                        value={montosCustom[m.id] ?? String(montoSugerido)}
                        onChange={(e) => setMontosCustom((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      />
                    </div>
                    <div style={{ width: 130 }}>
                      <label className="chico suave" style={{ display: "block", marginBottom: 3 }}>Casa</label>
                      <select className="campo" value={casaElegida} onChange={(e) => setCasaElegida(e.target.value)}>
                        <option value="Bet365">Bet365</option>
                        <option value="Pinnacle">Pinnacle</option>
                        <option value="1xBet">1xBet</option>
                        <option value="Codere">Codere</option>
                      </select>
                    </div>
                    <div style={{ flex: "1 1 180px", display: "flex", justifyContent: "flex-end" }}>
                      {estadoReg[m.id]?.estado === "ok" ? (
                        <span className="chico fuerte" style={{ color: "#047857" }}>
                          ✓ Guardado ({dinero(estadoReg[m.id].monto)}) ·{" "}
                          <Link className="enlace" href="/apuestas/pendientes">Pendientes →</Link>
                        </span>
                      ) : (
                        <Boton tipo="primario" onClick={() => entrarEnSenal(m)} disabled={estadoReg[m.id]?.estado === "guardando"}>
                          {estadoReg[m.id]?.estado === "guardando" ? "Guardando…" : `Entrar en mi sesión (${dinero(montoFinal || 0)})`}
                        </Boton>
                      )}
                    </div>
                  </div>
                  {estadoReg[m.id]?.estado === "error" ? (
                    <p className="chico baja" style={{ marginTop: 6, marginBottom: 0 }}>{estadoReg[m.id].mensaje}</p>
                  ) : null}
                </div>
              </Tarjeta>
            </div>
          ) : null}
        </div>
      )}
    </Pagina>
  );
}
