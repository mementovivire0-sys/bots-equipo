"use client";

// SEÑALES (Shopify: Content) — señales reales que sube el bot a Supabase (senales_hq)
// con botón "Entrar en mi sesión" adaptado al bankroll del usuario activo.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Icono from "@/components/Icono";
import { useSesion } from "@/components/SesionContext";
import { Boton, Datos, Insignia, Miniatura, Pagina, Tarjeta } from "@/components/ui";
import { MENSAJES, AHORA } from "@/lib/demo";
import { cargarSenalesReales } from "@/lib/bots_hq";
import { dinero, hace, pct } from "@/lib/formato";

const FILTROS = ["Todas", "BUENA", "JUSTA", "NO", "REVISAR"];

export default function Senales() {
  const { usuario, datosVista, registrarEntrada, supabaseActivo } = useSesion();
  const [senalesReales, setSenalesReales] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [filtro, setFiltro] = useState("Todas");
  const [elegido, setElegido] = useState(null);
  const [casaElegida, setCasaElegida] = useState("Bet365");
  const [estadoReg, setEstadoReg] = useState({});

  const bankrollPersonal = Number(datosVista?.bankroll) || Number(usuario?.bankroll) || 1000;

  const refrescar = useCallback(async () => {
    if (!supabaseActivo) return;
    setCargando(true);
    const res = await cargarSenalesReales(60);
    if (res.ok) setSenalesReales(res.senales);
    setCargando(false);
  }, [supabaseActivo]);

  useEffect(() => {
    refrescar();
    if (!supabaseActivo) return;
    const t = setInterval(refrescar, 30000);
    return () => clearInterval(t);
  }, [refrescar, supabaseActivo]);

  const hayReales = senalesReales.length > 0;

  // Normalizamos señales reales o de ejemplo al mismo formato visual
  const items = hayReales
    ? senalesReales.map((s) => ({
        id: s.id,
        esReal: true,
        fuente: s.grupo || (s.origen === "propio" ? "Picks Propios IA" : "Telegram"),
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
        stake: Number(s.stake) || 1,
        resultado: s.veredicto || "REVISAR",
        resumen: s.resumen || "",
        razones: Array.isArray(s.razones) ? s.razones : [],
        riesgos: Array.isArray(s.riesgos) ? s.riesgos : [],
        texto: `${s.evento}\n${s.seleccion}${s.cuota ? ` @${Number(s.cuota).toFixed(2)}` : ""}`,
        accion: s.resumen || `Stake sugerido ${Number(s.stake) || 0}u`,
      }))
    : MENSAJES.map((m) => ({
        id: m.id,
        esReal: false,
        fuente: m.fuente,
        tipster: "",
        fecha: m.fecha,
        evento: m.texto.split("\n")[0],
        seleccion: m.texto.replace(/\n/g, " · "),
        deporte: "Fútbol",
        cuota: 1.9,
        probReal: null,
        probMercado: null,
        ev: m.ev,
        confianza: null,
        stake: 1,
        resultado: m.resultado === "REGULAR" ? "JUSTA" : m.resultado === "MALA" ? "NO" : m.resultado,
        resumen: m.accion,
        razones: [],
        riesgos: [],
        texto: m.texto,
        accion: m.accion,
      }));

  const lista = items.filter((m) => filtro === "Todas" || m.resultado === filtro);
  const m = lista.find((x) => x.id === elegido) || lista[0];
  const numero = m?.accion?.match?.(/#(\d+)/)?.[1];
  const montoSugerido = m ? Math.max(1, Math.round(bankrollPersonal * ((m.stake || 1) / 100) * 100) / 100) : 0;

  async function entrarEnSenal(s) {
    setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "guardando" } }));
    const r = await registrarEntrada({
      titulo: s.evento,
      tipo: "Apuesta",
      detalle: `${s.seleccion}${s.ev != null ? ` · EV ${pct(s.ev, true)}` : ""}`,
      fuente: s.fuente,
      casa: casaElegida,
      monto: montoSugerido,
      cuota: s.cuota,
      veredicto: s.resultado === "BUENA" ? "BUENA" : s.resultado === "JUSTA" ? "REGULAR" : "MALA",
      notas: s.resumen,
    });
    if (r?.ok) {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "ok", monto: montoSugerido } }));
    } else {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "error", mensaje: r?.error || "No se pudo guardar." } }));
    }
  }

  return (
    <Pagina
      titulo="Señales"
      subtitulo={hayReales ? "Picks reales enviados en vivo por el Analista de apuestas vía Supabase" : "Bandeja lista para recibir picks en vivo del bot (mostrando ejemplos mientras llega el primero)"}
      ancho="ancha"
      insignia={<Insignia tono={hayReales ? "exito" : "atencion"}>{hayReales ? `${senalesReales.length} en vivo` : "Esperando bot"}</Insignia>}
      acciones={
        <>
          <Boton onClick={refrescar} disabled={cargando}>{cargando ? "Actualizando…" : "Actualizar"}</Boton>
          <Boton href="/senales/analista-craft">Analista C.R.A.F.T.</Boton>
          <Boton tipo="primario" href="/bots">Control de bots</Boton>
        </>
      }
    >
      <div className="dos-columnas" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.25fr)" }}>
        <section className="tarjeta">
          <div className="pestanas">
            {FILTROS.map((f) => (
              <button key={f} className={`pestana ${f === filtro ? "activa" : ""}`} onClick={() => setFiltro(f)}>
                {f === "Todas" ? "Todas" : f === "BUENA" ? "Buena" : f === "JUSTA" ? "Sin valor" : f === "NO" ? "No apostar" : "Revisar"}
              </button>
            ))}
          </div>
          <div className="lista">
            {lista.map((x) => (
              <button
                key={x.id}
                className="lista-item"
                onClick={() => setElegido(x.id)}
                style={{ border: 0, borderTop: "1px solid var(--borde)", textAlign: "left", cursor: "pointer", background: x.id === m?.id ? "var(--superficie-seleccionada)" : "transparent", width: "100%" }}
              >
                <Miniatura texto={x.fuente} />
                <div className="crece">
                  <div className="fila entre">
                    <span className="fuerte">{x.evento}</span>
                    <span className="chico tenue">{hace(x.fecha, hayReales ? new Date().toISOString() : AHORA)}</span>
                  </div>
                  <div className="chico suave" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {x.fuente} · {x.seleccion}
                  </div>
                </div>
                {x.resultado && x.resultado !== "—" ? <Insignia>{x.resultado === "JUSTA" ? "REGULAR" : x.resultado === "NO" ? "MALA" : x.resultado}</Insignia> : null}
              </button>
            ))}
          </div>
        </section>

        {m ? (
          <div className="pila">
            <Tarjeta titulo={m.evento} accion={<span className="chico suave">{m.fuente} · {hace(m.fecha, hayReales ? new Date().toISOString() : AHORA)}</span>}>
              <div className="burbuja">{m.texto}</div>
            </Tarjeta>

            <Tarjeta titulo="Análisis del bot" accion={m.resultado !== "—" ? <Insignia>{m.resultado === "JUSTA" ? "REGULAR" : m.resultado === "NO" ? "MALA" : m.resultado}</Insignia> : null}>
              <Datos
                filas={[
                  ["Selección", m.seleccion],
                  ["Cuota", m.cuota ? `@${m.cuota.toFixed(2)}` : "Sin cuota"],
                  ["Valor esperado (EV)", m.ev == null ? "—" : <span className={m.ev >= 0 ? "sube fuerte" : "baja"}>{pct(m.ev, true)}</span>],
                  ["Probabilidad real", m.probReal != null ? `${(m.probReal * 100).toFixed(1)}%${m.probMercado != null ? ` (mercado ${(m.probMercado * 100).toFixed(1)}%)` : ""}` : "—"],
                  ["Stake sugerido", `${m.stake || 1}u → ${dinero(montoSugerido)} (sobre tu bankroll ${dinero(bankrollPersonal)})`],
                  ["Resumen", numero ? <Link className="enlace" href={`/apuestas/${numero}`}>{m.accion}</Link> : (m.resumen || m.accion)],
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

              <div className="fila entre" style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--borde)", flexWrap: "wrap", gap: 8 }}>
                <select className="campo" style={{ width: 140 }} value={casaElegida} onChange={(e) => setCasaElegida(e.target.value)}>
                  <option value="Bet365">Bet365</option>
                  <option value="Pinnacle">Pinnacle</option>
                  <option value="1xBet">1xBet</option>
                  <option value="Codere">Codere</option>
                </select>

                {estadoReg[m.id]?.estado === "ok" ? (
                  <span className="chico fuerte" style={{ color: "#047857" }}>
                    ✓ Guardado en tu sesión ({dinero(estadoReg[m.id].monto)}) ·{" "}
                    <Link className="enlace" href="/apuestas/pendientes">Ver Pendientes →</Link>
                  </span>
                ) : (
                  <Boton tipo="primario" onClick={() => entrarEnSenal(m)} disabled={estadoReg[m.id]?.estado === "guardando"}>
                    {estadoReg[m.id]?.estado === "guardando" ? "Guardando…" : `Entrar en mi sesión (${dinero(montoSugerido)})`}
                  </Boton>
                )}
              </div>
              {estadoReg[m.id]?.estado === "error" ? (
                <p className="chico baja" style={{ marginTop: 6, marginBottom: 0 }}>{estadoReg[m.id].mensaje}</p>
              ) : null}
            </Tarjeta>

            <div className="banner">
              <Icono nombre="ia" />
              <div className="crece">
                <p>Cada usuario opera sobre <strong>su propia sesión</strong>: al entrar en una señal, se registra solo en tu historial personal de Supabase sin pisar a los demás socios.</p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Pagina>
  );
}
