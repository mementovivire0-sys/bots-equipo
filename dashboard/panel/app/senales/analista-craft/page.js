"use client";

// ANALISTA C.R.A.F.T. — Maqueta funcional de análisis cuantitativo dentro de HeadQuarters.
// No toca bots/analista_apuestas/: permite validar el flujo completo de 5 bloques (Poisson,
// Prob. Real vs Implícita, EV+, Kelly fraccionado y riesgos) y registrar picks en la sesión
// personal de cada usuario en Supabase sin pisar los datos de los demás.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Icono from "@/components/Icono";
import { useSesion } from "@/components/SesionContext";
import { Boton, Insignia, Metricas, Pagina, Tarjeta } from "@/components/ui";
import {
  LIGAS_CRAFT,
  PARTIDOS_MAQUETA_LALIGA2,
  PASOS_PIPELINE,
  analizarPartidoCraft,
} from "@/lib/motor_craft";
import { PREFS_DEFECTO, leerPreferencias } from "@/lib/preferencias";
import { dinero } from "@/lib/formato";

const FRACCIONES_KELLY = [
  { valor: 0.25, etiqueta: "0.25× Kelly (Conservador)" },
  { valor: 0.35, etiqueta: "0.35× Kelly (Equilibrado)" },
  { valor: 0.5, etiqueta: "0.50× Kelly (Agresivo)" },
];

export default function AnalistaCraft() {
  const { usuario, datosVista, registrarEntrada } = useSesion();
  const [modoDatos, setModoDatos] = useState("maqueta"); // "maqueta" | "espn"
  const [ligaId, setLigaId] = useState("esp.2");
  const [fraccionKelly, setFraccionKelly] = useState(PREFS_DEFECTO.fraccionKelly || 0.25);
  const [partidosEspn, setPartidosEspn] = useState([]);
  const [cargandoEspn, setCargandoEspn] = useState(false);
  const [avisoEspn, setAvisoEspn] = useState("");
  const [seleccionadoId, setSeleccionadoId] = useState(PARTIDOS_MAQUETA_LALIGA2[0].id);
  const [cuotasEditadas, setCuotasEditadas] = useState({});
  const [montosEditados, setMontosEditados] = useState({});
  const [casaElegida, setCasaElegida] = useState(PREFS_DEFECTO.casaPorDefecto || "KingDeportes");
  const [pasoActivo, setPasoActivo] = useState(PASOS_PIPELINE.length);
  const [estadoRegistro, setEstadoRegistro] = useState({});

  const bankrollPersonal = Number(datosVista?.bankroll) || Number(usuario?.bankroll) || 1000;

  useEffect(() => {
    const p = leerPreferencias(usuario?.id);
    if (Number.isFinite(Number(p.fraccionKelly)) && Number(p.fraccionKelly) > 0) {
      setFraccionKelly(Number(p.fraccionKelly));
    }
    if (p.casaPorDefecto) {
      setCasaElegida(p.casaPorDefecto);
    }
    const onPrefs = (ev) => {
      const det = ev?.detail;
      if (!det) return;
      if (Number.isFinite(Number(det.fraccionKelly)) && Number(det.fraccionKelly) > 0) {
        setFraccionKelly(Number(det.fraccionKelly));
      }
      if (det.casaPorDefecto) {
        setCasaElegida(det.casaPorDefecto);
      }
    };
    window.addEventListener("hq:prefs", onPrefs);
    return () => window.removeEventListener("hq:prefs", onPrefs);
  }, [usuario?.id]);

  const listaBase = modoDatos === "espn" && partidosEspn.length > 0
    ? partidosEspn
    : PARTIDOS_MAQUETA_LALIGA2;

  const analizados = useMemo(() => {
    return listaBase.map((p) =>
      analizarPartidoCraft(p, {
        fraccionKelly,
        evMinimo: 0.03,
        cuotasEditadas: cuotasEditadas[p.id] || {},
      })
    );
  }, [listaBase, fraccionKelly, cuotasEditadas]);

  const partidoActual = analizados.find((p) => p.id === seleccionadoId) || analizados[0];

  const totalPicksEv = useMemo(
    () => analizados.reduce((acc, p) => acc + p.picks.length, 0),
    [analizados]
  );

  const mejorEv = useMemo(() => {
    let max = 0;
    for (const p of analizados) {
      for (const pk of p.picks) if (pk.ev > max) max = pk.ev;
    }
    return max;
  }, [analizados]);

  async function cargarJornadaEspn(nuevaLigaId = ligaId) {
    setCargandoEspn(true);
    setAvisoEspn("");
    setPasoActivo(1);
    try {
      const res = await fetch(`/api/craft?liga=${encodeURIComponent(nuevaLigaId)}`);
      const data = await res.json();
      setPasoActivo(3);
      if (data?.ok && data.partidos?.length > 0) {
        setPartidosEspn(data.partidos);
        setModoDatos("espn");
        setSeleccionadoId(data.partidos[0].id);
        setAvisoEspn(`Cargados ${data.partidos.length} partidos reales de ${data.liga?.nombre || nuevaLigaId} desde ESPN. Edita las cuotas en la tabla con las de tu casa para detectar EV+ real.`);
      } else {
        setAvisoEspn("No hay partidos próximos en ESPN para esta liga en los próximos 7 días. Mostrando maqueta completa de LaLiga 2.");
        setModoDatos("maqueta");
      }
    } catch {
      setAvisoEspn("No se pudo conectar con ESPN ahora mismo. Mostrando maqueta completa de LaLiga 2.");
      setModoDatos("maqueta");
    } finally {
      setPasoActivo(PASOS_PIPELINE.length);
      setCargandoEspn(false);
    }
  }

  function ejecutarPipeline() {
    if (modoDatos === "espn") {
      cargarJornadaEspn(ligaId);
      return;
    }
    setPasoActivo(1);
    setTimeout(() => setPasoActivo(3), 180);
    setTimeout(() => setPasoActivo(PASOS_PIPELINE.length), 380);
  }

  function cambiarCuota(partidoId, claveMercado, valorTexto) {
    const num = Number(valorTexto);
    setCuotasEditadas((prev) => ({
      ...prev,
      [partidoId]: {
        ...(prev[partidoId] || {}),
        [claveMercado]: Number.isFinite(num) && num > 1 ? num : valorTexto,
      },
    }));
  }

  async function entrarEnPick(partido, pick) {
    const key = `${partido.id}:${pick.clave}`;
    const montoSugerido = Math.max(1, Math.round((bankrollPersonal * (pick.stake.unidades / 100)) * 100) / 100);
    const montoNum = Number(montosEditados[key] !== undefined ? montosEditados[key] : montoSugerido);
    if (!Number.isFinite(montoNum) || montoNum <= 0) {
      setEstadoRegistro((prev) => ({
        ...prev,
        [key]: { estado: "error", mensaje: "Escribe un monto mayor a 0." },
      }));
      return;
    }
    setEstadoRegistro((prev) => ({ ...prev, [key]: { estado: "guardando" } }));

    const r = await registrarEntrada({
      titulo: `${partido.local} vs ${partido.visitante}`,
      tipo: "Apuesta",
      detalle: `${pick.mercado} · C.R.A.F.T. EV +${(pick.ev * 100).toFixed(1)}% (${pick.stake.unidades}u)`,
      fuente: `Analista C.R.A.F.T. (${partido.liga})`,
      casa: casaElegida,
      monto: montoNum,
      cuota: pick.cuotaActual,
      veredicto: "BUENA",
      notas: pick.justificacion || pick.nota,
    });

    if (r?.ok) {
      setEstadoRegistro((prev) => ({
        ...prev,
        [key]: { estado: "ok", monto: montoNum },
      }));
    } else {
      setEstadoRegistro((prev) => ({
        ...prev,
        [key]: { estado: "error", mensaje: r?.error || "No se pudo guardar." },
      }));
    }
  }

  return (
    <Pagina
      titulo="Analista Cuantitativo C.R.A.F.T."
      subtitulo="Maqueta funcional para validar con el equipo: Poisson/Dixon-Coles, EV+, movimiento de línea y Kelly fraccionado por usuario"
      volver="/senales"
      ancho="ancha"
      insignia={<Insignia tono="atencion">Maqueta v0.9</Insignia>}
      acciones={
        <>
          <Boton
            onClick={() => {
              setModoDatos("maqueta");
              setSeleccionadoId(PARTIDOS_MAQUETA_LALIGA2[0].id);
              setAvisoEspn("");
            }}
            tipo={modoDatos === "maqueta" ? "primario" : undefined}
          >
            Maqueta LaLiga 2
          </Boton>
          <Boton
            onClick={() => cargarJornadaEspn(ligaId)}
            tipo={modoDatos === "espn" ? "primario" : undefined}
            disabled={cargandoEspn}
          >
            {cargandoEspn ? "Cargando ESPN…" : "Jornada real (ESPN)"}
          </Boton>
        </>
      }
    >
      {/* Aviso de seguridad / respeto al bot existente */}
      <div className="banner" style={{ marginBottom: 16 }}>
        <Icono nombre="ia" />
        <div className="crece">
          <p>
            <strong>Propuesta en modo laboratorio:</strong> esta pantalla vive 100% dentro de HeadQuarters sin tocar{" "}
            <code className="codigo">bots/analista_apuestas/</code>. Cada usuario ve el stake en dólares calculado sobre{" "}
            <strong>su propio bankroll ({dinero(bankrollPersonal)})</strong> y al pulsar <em>Entrar en mi sesión</em> se guarda solo en su cuenta.
          </p>
        </div>
      </div>

      {/* Barra de controles del pipeline */}
      <Tarjeta style={{ marginBottom: 16 }}>
        <div className="fila" style={{ flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
          <div style={{ minWidth: 210, flex: "1 1 210px" }}>
            <label className="chico fuerte" style={{ display: "block", marginBottom: 4 }}>Liga objetivo</label>
            <select
              className="campo"
              value={ligaId}
              onChange={(e) => {
                setLigaId(e.target.value);
                if (modoDatos === "espn") cargarJornadaEspn(e.target.value);
              }}
            >
              {LIGAS_CRAFT.map((l) => (
                <option key={l.id} value={l.id}>{l.nombre} · {l.pais}</option>
              ))}
            </select>
          </div>

          <div style={{ minWidth: 210, flex: "1 1 210px" }}>
            <label className="chico fuerte" style={{ display: "block", marginBottom: 4 }}>Gestión de riesgo (Kelly)</label>
            <select
              className="campo"
              value={fraccionKelly}
              onChange={(e) => setFraccionKelly(Number(e.target.value))}
            >
              {FRACCIONES_KELLY.map((f) => (
                <option key={f.valor} value={f.valor}>{f.etiqueta}</option>
              ))}
              {!FRACCIONES_KELLY.some((f) => f.valor === fraccionKelly) ? (
                <option value={fraccionKelly}>{fraccionKelly.toFixed(2)}× Kelly (Tu preferencia)</option>
              ) : null}
            </select>
          </div>

          <div style={{ minWidth: 160, flex: "0 1 180px" }}>
            <label className="chico fuerte" style={{ display: "block", marginBottom: 4 }}>Casa para registrar</label>
            <select className="campo" value={casaElegida} onChange={(e) => setCasaElegida(e.target.value)}>
              <option value="KingDeportes">KingDeportes</option>
              <option value="Bet365">Bet365</option>
              <option value="Pinnacle">Pinnacle</option>
              <option value="1xBet">1xBet</option>
              <option value="Codere">Codere</option>
              <option value="Betfair">Betfair</option>
            </select>
          </div>

          <Boton tipo="primario" icono="ia" onClick={ejecutarPipeline} disabled={cargandoEspn}>
            Ejecutar pipeline C.R.A.F.T.
          </Boton>
        </div>

        {/* Tira de los 5 pasos del pipeline */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: 8,
            marginTop: 14,
            paddingTop: 14,
            borderTop: "1px solid var(--borde)",
          }}
        >
          {PASOS_PIPELINE.map((paso, idx) => {
            const listo = idx < pasoActivo;
            return (
              <div
                key={paso.id}
                style={{
                  padding: "8px 10px",
                  borderRadius: 10,
                  background: listo ? "rgba(16, 185, 129, 0.08)" : "var(--fondo-suave)",
                  border: `1px solid ${listo ? "rgba(16, 185, 129, 0.28)" : "var(--borde)"}`,
                }}
              >
                <div className="fila entre" style={{ marginBottom: 2 }}>
                  <span className="chico fuerte">{paso.id} · {paso.titulo}</span>
                  <span className="chico" style={{ color: listo ? "#047857" : "var(--texto-suave)" }}>
                    {listo ? "✓" : "…"}
                  </span>
                </div>
                <div className="chico suave" style={{ fontSize: 11.5, lineHeight: 1.35 }}>{paso.detalle}</div>
              </div>
            );
          })}
        </div>

        {avisoEspn ? (
          <p className="chico suave" style={{ marginTop: 10, marginBottom: 0 }}>{avisoEspn}</p>
        ) : null}
      </Tarjeta>

      {/* KPIs rápidos de la jornada */}
      <Metricas
        elementos={[
          { titulo: "Partidos analizados", valor: String(analizados.length), ayuda: "Jornada cargada en el motor C.R.A.F.T." },
          { titulo: "Picks EV+ detectados", valor: String(totalPicksEv), ayuda: "Mercados con EV >= +3.0%" },
          { titulo: "Mejor edge (EV+)", valor: mejorEv > 0 ? `+${(mejorEv * 100).toFixed(1)}%` : "0.0%", ayuda: "Mayor ventaja matemática encontrada" },
          { titulo: "Tu bankroll activo", valor: dinero(bankrollPersonal), ayuda: "Usado para calcular tus stakes en $ sin afectar a otros socios" },
        ]}
      />

      {/* Selector de partido + Ficha de 5 bloques */}
      <div className="dos-columnas" style={{ gridTemplateColumns: "minmax(240px, 0.78fr) minmax(0, 1.8fr)", marginTop: 16 }}>
        {/* Columna izquierda: partidos de la jornada */}
        <section className="tarjeta" style={{ alignSelf: "start" }}>
          <div className="tarjeta-cabeza">
            <h2>Partidos ({analizados.length})</h2>
            <span className="chico suave">{modoDatos === "espn" ? "ESPN en vivo" : "Maqueta"}</span>
          </div>
          <div className="lista">
            {analizados.map((p) => {
              const activo = p.id === partidoActual?.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setSeleccionadoId(p.id)}
                  className="lista-item"
                  style={{
                    border: 0,
                    borderTop: "1px solid var(--borde)",
                    width: "100%",
                    textAlign: "left",
                    cursor: "pointer",
                    background: activo ? "var(--superficie-seleccionada)" : "transparent",
                    flexDirection: "column",
                    alignItems: "stretch",
                    gap: 4,
                  }}
                >
                  <div className="fila entre">
                    <span className="fuerte">{p.local} vs {p.visitante}</span>
                    <Insignia tono={p.picks.length > 0 ? "exito" : "info"}>
                      {p.picks.length > 0 ? `${p.picks.length} EV+` : "Sin EV+"}
                    </Insignia>
                  </div>
                  <div className="fila entre chico suave">
                    <span>{p.fechaTexto}</span>
                    <span className="num">λ {p.lambdaLocal.toFixed(2)} – {p.lambdaVisitante.toFixed(2)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Columna derecha: los 5 bloques del formato C.R.A.F.T. */}
        {partidoActual ? (
          <div className="pila">
            {/* BLOQUE 1: Resumen estadístico */}
            <Tarjeta
              titulo={`📊 1. Resumen estadístico · ${partidoActual.local} vs ${partidoActual.visitante}`}
              accion={<span className="chico suave">{partidoActual.estadio} · {partidoActual.fechaTexto}</span>}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <div style={{ padding: 12, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                  <div className="chico suave">Local · {partidoActual.local}</div>
                  <div className="fuerte" style={{ marginTop: 4 }}>{partidoActual.resumen.xgLocal}</div>
                  <div className="chico suave" style={{ marginTop: 4 }}>{partidoActual.resumen.formaLocal}</div>
                </div>
                <div style={{ padding: 12, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                  <div className="chico suave">Visitante · {partidoActual.visitante}</div>
                  <div className="fuerte" style={{ marginTop: 4 }}>{partidoActual.resumen.xgVisitante}</div>
                  <div className="chico suave" style={{ marginTop: 4 }}>{partidoActual.resumen.formaVisitante}</div>
                </div>
              </div>
              <p style={{ margin: "0 0 6px" }}><strong>Estilo y contexto:</strong> {partidoActual.resumen.estilo}</p>
              <p className="suave" style={{ margin: "0 0 10px" }}><strong>Tendencias:</strong> {partidoActual.resumen.tendencias}</p>
              <div className="fila" style={{ flexWrap: "wrap", gap: 8 }}>
                <Insignia tono="info">Poisson λ Local: {partidoActual.lambdaLocal.toFixed(2)}</Insignia>
                <Insignia tono="info">Poisson λ Visitante: {partidoActual.lambdaVisitante.toFixed(2)}</Insignia>
                <Insignia tono="info">Total esperado: {(partidoActual.lambdaLocal + partidoActual.lambdaVisitante).toFixed(2)} goles</Insignia>
                <Insignia tono="info">1X2 modelo: {Math.round(partidoActual.probsPoisson.local * 100)}% / {Math.round(partidoActual.probsPoisson.empate * 100)}% / {Math.round(partidoActual.probsPoisson.visitante * 100)}%</Insignia>
              </div>
            </Tarjeta>

            {/* BLOQUE 2: Tabla Probabilidad Real vs Implícita (cuotas editables en vivo) */}
            <Tarjeta
              titulo="📈 2. Tabla Probabilidad Real vs Implícita"
              accion={<span className="chico suave">Puedes editar cualquier cuota para recalcular EV+ al instante</span>}
              sinPadding
            >
              <div style={{ overflowX: "auto" }}>
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Mercado</th>
                      <th>Cuota (editable)</th>
                      <th>Movimiento</th>
                      <th className="derecha">Prob. Implícita</th>
                      <th className="derecha">Prob. Real</th>
                      <th className="derecha">EV</th>
                      <th>Nota</th>
                    </tr>
                  </thead>
                  <tbody>
                    {partidoActual.tabla.map((fila) => (
                      <tr key={fila.clave} style={fila.esValor ? { background: "rgba(16, 185, 129, 0.05)" } : undefined}>
                        <td className="fuerte">{fila.mercado}</td>
                        <td>
                          <div className="fila" style={{ gap: 6 }}>
                            <input
                              type="number"
                              step="0.01"
                              min="1.05"
                              max="20"
                              className="campo num"
                              style={{ width: 76, padding: "4px 8px" }}
                              value={cuotasEditadas[partidoActual.id]?.[fila.clave] ?? fila.cuotaActual}
                              onChange={(e) => cambiarCuota(partidoActual.id, fila.clave, e.target.value)}
                              aria-label={`Cuota actual de ${fila.mercado}`}
                            />
                            {fila.cuotaApertura ? (
                              <span className="chico tenue num" title="Cuota de apertura">ap. {fila.cuotaApertura.toFixed(2)}</span>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          <span className="chico" title={fila.movimiento.detalle}>
                            {fila.movimiento.etiqueta}
                          </span>
                        </td>
                        <td className="derecha num">{(fila.probImplicita * 100).toFixed(1)}%</td>
                        <td className="derecha num fuerte">{(fila.probReal * 100).toFixed(1)}%</td>
                        <td className="derecha num">
                          <span className={fila.ev >= 0.03 ? "sube fuerte" : fila.ev < 0 ? "baja" : "suave"}>
                            {fila.ev >= 0 ? "+" : ""}{(fila.ev * 100).toFixed(1)}%
                          </span>
                        </td>
                        <td className="chico suave">{fila.nota}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Tarjeta>

            {/* BLOQUES 3 y 4: Picks recomendados EV+ y Stake Kelly con botón 1-clic a tu sesión */}
            <Tarjeta
              titulo="📌 3. Picks recomendados (EV+) y 💰 4. Stake sugerido (Kelly)"
              accion={
                <span className="chico suave">
                  Sesión: <strong>{usuario?.nombre || "Invitado"}</strong> · Bankroll {dinero(bankrollPersonal)}
                </span>
              }
            >
              {partidoActual.picks.length === 0 ? (
                <p className="suave" style={{ margin: 0 }}>
                  Ningún mercado supera el umbral mínimo de <strong>+3.0% EV</strong> con las cuotas actuales. Disciplina cuantitativa: si no hay ventaja matemática, <strong>no se apuesta</strong>. (Puedes editar una cuota arriba si tu casa paga más).
                </p>
              ) : (
                <div className="pila" style={{ gap: 12 }}>
                  {partidoActual.picks.map((pick) => {
                    const key = `${partidoActual.id}:${pick.clave}`;
                    const reg = estadoRegistro[key];
                    const montoSugerido = Math.max(1, Math.round((bankrollPersonal * (pick.stake.unidades / 100)) * 100) / 100);
                    const montoValor = montosEditados[key] !== undefined ? montosEditados[key] : String(montoSugerido);
                    const montoNum = Number(montoValor);
                    return (
                      <div
                        key={pick.clave}
                        style={{
                          padding: 14,
                          borderRadius: 12,
                          border: "1px solid rgba(16, 185, 129, 0.32)",
                          background: "rgba(16, 185, 129, 0.04)",
                        }}
                      >
                        <div className="fila entre" style={{ flexWrap: "wrap", gap: 8, marginBottom: 6 }}>
                          <div className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
                            <span className="fuerte">{pick.mercado}</span>
                            <Insignia tono="exito">EV +{(pick.ev * 100).toFixed(1)}%</Insignia>
                            <Insignia tono="info">@{pick.cuotaActual.toFixed(2)}</Insignia>
                          </div>
                          <div className="fila" style={{ gap: 8 }}>
                            <span className="fuerte num" style={{ color: "#047857" }}>
                              Stake {pick.stake.unidades}u ({pick.stake.nivel}) · {dinero(montoSugerido)}
                            </span>
                          </div>
                        </div>

                        <p className="suave" style={{ margin: "0 0 10px", fontSize: 13.5, lineHeight: 1.5 }}>
                          {pick.justificacion || pick.nota}
                        </p>

                        <div className="fila entre" style={{ flexWrap: "wrap", gap: 8 }}>
                          <span className="chico suave">
                            {pick.movimiento.detalle} · Casa: <strong>{casaElegida}</strong>
                          </span>

                          {reg?.estado === "ok" ? (
                            <span className="chico fuerte" style={{ color: "#047857" }}>
                              ✓ Guardado en tu sesión ({dinero(reg.monto)}) ·{" "}
                              <Link className="enlace" href="/apuestas/pendientes">Ver en Pendientes →</Link>
                            </span>
                          ) : (
                            <div className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
                              <label className="fila chico suave" style={{ gap: 6 }}>
                                <span>Monto ($)</span>
                                <input
                                  type="number"
                                  step="any"
                                  min="0.01"
                                  className="campo num"
                                  style={{ width: 96, height: 30, padding: "0 8px" }}
                                  value={montoValor}
                                  onChange={(e) =>
                                    setMontosEditados((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                  aria-label={`Monto en dólares para ${pick.mercado}`}
                                />
                              </label>
                              <Boton
                                tipo="primario"
                                onClick={() => entrarEnPick(partidoActual, pick)}
                                disabled={reg?.estado === "guardando"}
                              >
                                {reg?.estado === "guardando"
                                  ? "Guardando…"
                                  : `Entrar en mi sesión (${dinero(Number.isFinite(montoNum) && montoNum > 0 ? montoNum : 0)})`}
                              </Boton>
                            </div>
                          )}
                        </div>
                        {reg?.estado === "error" ? (
                          <p className="chico baja" style={{ marginTop: 6, marginBottom: 0 }}>{reg.mensaje}</p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </Tarjeta>

            {/* BLOQUE 5: Informe de riesgo */}
            <Tarjeta titulo="⚠️ 5. Informe de riesgo y sesgos de mercado">
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
                {(partidoActual.riesgos || []).map((r, i) => (
                  <li key={i} className="suave" style={{ lineHeight: 1.5 }}>{r}</li>
                ))}
              </ul>
            </Tarjeta>
          </div>
        ) : null}
      </div>
    </Pagina>
  );
}
