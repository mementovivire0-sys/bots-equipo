"use client";

// SEÑALES — bandeja en tiempo real (Supabase Realtime) con logo propio HQ para Picks IA,
// enlace directo al grupo/mensaje de Telegram (incluso para señales previas), filtro por grupo en chips,
// ocultado automático de partidos ya finalizados en Activas, hover en Análisis del bot y KingDeportes por defecto.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AvatarGrupo from "@/components/AvatarGrupo";
import { useSesion } from "@/components/SesionContext";
import { Boton, Datos, Insignia, Pagina, Progreso, Tarjeta } from "@/components/ui";
import {
  actualizarEstadoOrdenBoleto,
  cargarEstadoBots,
  cargarOrdenesBoleto,
  cargarSenalesReales,
  enviarOrdenBoleto,
} from "@/lib/bots_hq";
import { PREFS_DEFECTO, leerPreferencias } from "@/lib/preferencias";
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { sonidoExito } from "@/lib/sonidos";
import { dinero, hace, pct } from "@/lib/formato";

const FILTROS = [
  { id: "Activas", label: "Activas" },
  { id: "BUENA", label: "Buenas (EV+)" },
  { id: "JUSTA", label: "Sin valor" },
  { id: "NO", label: "No apostar" },
  { id: "REVISAR", label: "Sin cuota" },
  { id: "FINALIZADAS", label: "Finalizadas / Caducadas" },
];

function calcularKellyUnidades(probReal, cuota, fraccion = 0.25) {
  if (!probReal || !cuota || cuota <= 1) return 0;
  const ev = probReal * cuota - 1;
  if (ev <= 0) return 0;
  const kelly = ev / (cuota - 1);
  const tope = cuota > 4 ? 1.5 : 3;
  return Math.max(0.5, Math.min(tope, Math.round(kelly * fraccion * 100 * 2) / 2));
}

function esFinalizadaOCaducada(s) {
  if (s.veredicto === "CADUCADA") return true;
  if (s.resultadoPick && s.resultadoPick !== "pendiente") return true;
  if (s.inicioEvento) {
    const ts = Date.parse(s.inicioEvento);
    if (!Number.isNaN(ts) && Date.now() - ts > 2.5 * 3600 * 1000) return true;
  }
  return false;
}

function AvatarSenal({ origen, fuente, avatarUrl }) {
  return <AvatarGrupo origen={origen} nombre={fuente} avatarUrl={avatarUrl} />;
}

export default function Senales() {
  const { usuario, datosVista, registrarEntrada, supabaseActivo } = useSesion();
  const [senalesReales, setSenalesReales] = useState([]);
  const [mapaGrupoId, setMapaGrupoId] = useState({});
  const [mapaGrupoAvatar, setMapaGrupoAvatar] = useState({});
  const [ordenesPorSenal, setOrdenesPorSenal] = useState({});
  const [enviandoOrden, setEnviandoOrden] = useState({});
  const [cargando, setCargando] = useState(false);
  const [vista, setVista] = useState("bandeja"); // "bandeja" | "ranking"
  const [filtro, setFiltro] = useState("Activas");
  const [grupoFiltro, setGrupoFiltro] = useState("TODOS");
  const [elegido, setElegido] = useState(null);
  const [prefs, setPrefs] = useState(PREFS_DEFECTO);
  const [avisoRealtime, setAvisoRealtime] = useState("");
  const [casaElegida, setCasaElegida] = useState("KingDeportes");
  const [cuotasCustom, setCuotasCustom] = useState({});
  const [montosCustom, setMontosCustom] = useState({});
  const [estadoReg, setEstadoReg] = useState({});
  const prefsRef = useRef(PREFS_DEFECTO);
  prefsRef.current = prefs;

  const bankrollPersonal = Number(datosVista?.bankroll) || Number(usuario?.bankroll) || 1000;

  useEffect(() => {
    const p = leerPreferencias(usuario?.id);
    setPrefs(p);
    setCasaElegida(p.casaPorDefecto || "KingDeportes");
    const onPrefs = (ev) => {
      if (ev?.detail) {
        setPrefs(ev.detail);
        if (ev.detail.casaPorDefecto) setCasaElegida(ev.detail.casaPorDefecto);
      }
    };
    window.addEventListener("hq:prefs", onPrefs);
    return () => window.removeEventListener("hq:prefs", onPrefs);
  }, [usuario?.id]);

  const refrescar = useCallback(async () => {
    if (!supabaseActivo) return;
    setCargando(true);
    const [res, botsRes, ordRes] = await Promise.all([
      cargarSenalesReales(120),
      cargarEstadoBots(),
      cargarOrdenesBoleto(30),
    ]);
    if (res.ok) setSenalesReales(res.senales);
    if (botsRes.ok) {
      const mapa = {};
      const avatares = {};
      for (const b of botsRes.bots || []) {
        for (const g of b.grupos_disponibles || []) {
          if (g?.nombre) {
            const clave = String(g.nombre).trim();
            if (g.id) mapa[clave] = g.id;
            if (g.avatar_url) avatares[clave] = g.avatar_url;
          }
        }
      }
      setMapaGrupoId(mapa);
      setMapaGrupoAvatar(avatares);
    }
    if (ordRes.ok) {
      const porSenal = {};
      for (const o of ordRes.ordenes || []) {
        if (o.senal_id && !porSenal[o.senal_id]) porSenal[o.senal_id] = o;
      }
      setOrdenesPorSenal(porSenal);
    }
    setCargando(false);
  }, [supabaseActivo]);

  useEffect(() => {
    refrescar();
    if (!SUPABASE_ACTIVO || !supabase) return;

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
              if (prefsRef.current.alertasSonorasEv) sonidoExito();
            }
          } else if (payload.eventType === "UPDATE" && payload.new) {
            const act = payload.new;
            setSenalesReales((prev) => prev.map((x) => (x.id === act.id ? act : x)));
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ordenes_boleto" },
        (payload) => {
          const o = payload.new;
          if (o?.senal_id) {
            setOrdenesPorSenal((prev) => ({ ...prev, [o.senal_id]: o }));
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
      senalesReales.map((s) => {
        const fuente = s.grupo || (s.origen === "propio" ? "Picks Propios IA" : "Telegram");
        const chatIdFallback = mapaGrupoId[fuente];
        const linkTelegram =
          s.link_telegram || (chatIdFallback ? `https://web.telegram.org/a/#${chatIdFallback}` : null);
        return {
          id: s.id,
          fuente,
          origen: s.origen || "grupo",
          avatarUrl: s.avatar_url || mapaGrupoAvatar[fuente] || null,
          botId: s.bot_id || "analista_apuestas",
          tipster: s.tipster || "",
          fecha: s.creado_en,
          inicioEvento: s.inicio_evento || null,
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
          linkTelegram,
          texto: `${s.evento}\n${s.seleccion}${s.cuota ? ` @${Number(s.cuota).toFixed(2)}` : ""}`,
        };
      }),
    [senalesReales, mapaGrupoId, mapaGrupoAvatar]
  );

  // Chips de grupos con el conteo real de señales de cada grupo
  const gruposChips = useMemo(() => {
    const conteo = {};
    for (const x of items) {
      conteo[x.fuente] = (conteo[x.fuente] || 0) + 1;
    }
    return Object.entries(conteo)
      .map(([nombre, total]) => ({ nombre, total }))
      .sort((a, b) => b.total - a.total);
  }, [items]);

  const rankingGrupos = useMemo(() => {
    const mapa = {};
    for (const s of items) {
      const nombre = s.fuente;
      if (!mapa[nombre]) {
        mapa[nombre] = { grupo: nombre, origen: s.origen, avatarUrl: s.avatarUrl || null, total: 0, buenas: 0, ganadas: 0, perdidas: 0, nulas: 0, unidades: 0 };
      }
      const g = mapa[nombre];
      if (!g.avatarUrl && s.avatarUrl) g.avatarUrl = s.avatarUrl;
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
        const pctEv = g.total > 0 ? g.buenas / g.total : 0;
        const acierto = decididas > 0 ? g.ganadas / decididas : null;
        const roi = decididas > 0 ? g.unidades / decididas : null;
        let estadoEtiqueta = "Evaluando partidos";
        let tono = "info";
        if (decididas > 0 && roi >= 0.03) {
          estadoEtiqueta = "Rentable";
          tono = "exito";
        } else if (decididas > 0 && roi < 0) {
          estadoEtiqueta = "En pérdidas";
          tono = "critico";
        } else if (g.buenas > 0) {
          estadoEtiqueta = "Con valor (EV+)";
          tono = "exito";
        }
        return { ...g, decididas, pctEv, acierto, roi, estadoEtiqueta, tono };
      })
      .sort((a, b) => (b.roi ?? -999) - (a.roi ?? -999) || b.buenas - a.buenas || b.total - a.total);
  }, [items]);

  const lista = useMemo(() => {
    return items.filter((m) => {
      if (grupoFiltro !== "TODOS" && m.fuente !== grupoFiltro) return false;
      const terminada = esFinalizadaOCaducada(m);
      if (filtro === "FINALIZADAS") return terminada;
      if (filtro === "Activas") return prefs.ocultarCaducadas ? !terminada : true;
      return !terminada && m.veredicto === filtro;
    });
  }, [items, filtro, grupoFiltro, prefs.ocultarCaducadas]);

  const m = lista.find((x) => x.id === elegido) || lista[0];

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
      ? calcularKellyUnidades(m.probReal, cuotaActiva, prefs.fraccionKelly || 0.25) || (m.stake || 1)
      : m.stake || 1
    : 1;
  const montoSugerido = Math.max(1, Math.round(bankrollPersonal * (stakeUnidadesVivo / 100) * 100) / 100);
  const montoFinal = m && montosCustom[m.id] !== undefined ? Number(montosCustom[m.id]) : montoSugerido;

  function parsearCuotaDecimal(valor) {
    if (valor == null) return null;
    const txt = String(valor).trim().replace(",", ".");
    if (!txt) return null;
    if (/^[+-]\d+$/.test(txt)) {
      const am = Number(txt);
      if (am >= 100) return Math.round((1 + am / 100) * 100) / 100;
      if (am <= -100) return Math.round((1 + 100 / Math.abs(am)) * 100) / 100;
      return null;
    }
    const n = Number(txt);
    return Number.isFinite(n) && n > 1 ? n : null;
  }

  async function entrarEnSenal(s, cuotaOverride = null) {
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
      cuota: cuotaOverride ?? cuotaActiva,
      veredicto: s.veredicto === "BUENA" ? "BUENA" : s.veredicto === "JUSTA" ? "REGULAR" : "MALA",
      notas: s.resumen,
    });
    if (r?.ok) {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "ok", monto: montoNum } }));
    } else {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "error", mensaje: r?.error || "No se pudo guardar." } }));
    }
  }

  async function prepararEnKingDeportes(s) {
    const montoNum = Number(montoFinal);
    if (!montoNum || montoNum <= 0) {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "error", mensaje: "Escribe un monto mayor a 0." } }));
      return;
    }
    setEnviandoOrden((prev) => ({ ...prev, [s.id]: true }));
    const res = await enviarOrdenBoleto({
      usuario,
      senalId: s.id,
      casa: "KingDeportes",
      evento: s.evento,
      seleccion: s.seleccion,
      deporte: s.deporte || "",
      cuotaEsperada: cuotaActiva,
      monto: montoNum,
    });
    setEnviandoOrden((prev) => ({ ...prev, [s.id]: false }));
    if (res.ok && res.orden) {
      setOrdenesPorSenal((prev) => ({ ...prev, [s.id]: res.orden }));
    } else {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "error", mensaje: res.error || "No se pudo enviar al asistente." } }));
    }
  }

  async function confirmarBoletoHecho(s, orden) {
    const cuotaReal = parsearCuotaDecimal(orden?.cuota_encontrada);
    await entrarEnSenal(s, cuotaReal);
    if (orden?.id) {
      await actualizarEstadoOrdenBoleto({
        ordenId: orden.id,
        estado: "completada",
        mensajeEstado: "Confirmada por el usuario y registrada en Mis Apuestas.",
      });
      setOrdenesPorSenal((prev) => ({
        ...prev,
        [s.id]: { ...orden, estado: "completada", mensaje_estado: "Confirmada y guardada en Mis Apuestas." },
      }));
    }
  }

  return (
    <Pagina
      titulo="Señales"
      subtitulo="Picks en tiempo real desde Telegram y Picks Propios IA"
      ancho="ancha"
      insignia={<Insignia tono={items.length > 0 ? "exito" : "info"}>{lista.length} visibles · en vivo</Insignia>}
      acciones={
        <>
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
        <div className="pila">
          <Tarjeta titulo="¿Cómo leer este ranking?" accion={<Boton href="/bots">Activar / quitar grupos</Boton>}>
            <p className="suave chico" style={{ margin: 0, lineHeight: 1.55 }}>
              Aquí comparamos cada grupo de Telegram y los Picks Propios de la IA con <strong>números fríos</strong>: cuántas jugadas enviaron, qué porcentaje aprobó la IA con ventaja real (<strong>EV+</strong>), y cuando terminan los partidos, su <strong>% de acierto</strong> y <strong>rentabilidad (ROI)</strong> apostando 1 unidad fija por pick.
            </p>
          </Tarjeta>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 14 }}>
            {rankingGrupos.map((g, idx) => (
              <Tarjeta key={g.grupo}>
                <div className="pila" style={{ gap: 12 }}>
                  <div className="fila entre" style={{ gap: 10 }}>
                    <div className="fila" style={{ gap: 10, minWidth: 0 }}>
                      <AvatarSenal origen={g.origen} fuente={g.grupo} avatarUrl={g.avatarUrl} />
                      <div style={{ minWidth: 0 }}>
                        <div className="fuerte" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          #{idx + 1} · {g.grupo}
                        </div>
                        <div className="chico suave">{g.total} jugadas analizadas</div>
                      </div>
                    </div>
                    <Insignia tono={g.tono}>{g.estadoEtiqueta}</Insignia>
                  </div>

                  <div>
                    <div className="fila entre chico" style={{ marginBottom: 4 }}>
                      <span className="suave">Aprobadas con valor (EV+)</span>
                      <span className="fuerte num">{g.buenas} de {g.total} ({Math.round(g.pctEv * 100)}%)</span>
                    </div>
                    <Progreso valor={g.buenas} tope={Math.max(1, g.total)} color="verde" />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                    <div style={{ padding: 8, borderRadius: 8, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                      <div className="chico suave">Cerradas</div>
                      <div className="fuerte num" style={{ marginTop: 2 }}>
                        {g.decididas > 0 ? `${g.ganadas}G · ${g.perdidas}P` : "Pendiente"}
                      </div>
                    </div>
                    <div style={{ padding: 8, borderRadius: 8, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                      <div className="chico suave">% Acierto</div>
                      <div className="fuerte num" style={{ marginTop: 2 }}>{g.acierto != null ? pct(g.acierto) : "—"}</div>
                    </div>
                    <div style={{ padding: 8, borderRadius: 8, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                      <div className="chico suave">ROI real</div>
                      <div className={`fuerte num ${g.roi != null ? (g.roi >= 0 ? "sube" : "baja") : ""}`} style={{ marginTop: 2 }}>
                        {g.roi != null ? pct(g.roi, true) : "—"}
                      </div>
                    </div>
                  </div>

                  <div className="fila entre">
                    <Boton onClick={() => { setGrupoFiltro(g.grupo); setVista("bandeja"); }}>
                      Ver sus jugadas →
                    </Boton>
                    <Link href="/bots" className="enlace chico">Gestionar grupo</Link>
                  </div>
                </div>
              </Tarjeta>
            ))}
          </div>
        </div>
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

            {/* Filtro limpio por grupo en chips */}
            {gruposChips.length > 1 ? (
              <div className="chips-grupo">
                <button
                  type="button"
                  className={`chip-grupo ${grupoFiltro === "TODOS" ? "activo" : ""}`}
                  onClick={() => setGrupoFiltro("TODOS")}
                >
                  Todos ({gruposChips.length} fuentes)
                </button>
                {gruposChips.map((gr) => (
                  <button
                    key={gr.nombre}
                    type="button"
                    className={`chip-grupo ${grupoFiltro === gr.nombre ? "activo" : ""}`}
                    onClick={() => setGrupoFiltro(gr.nombre)}
                  >
                    {gr.nombre}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="lista">
              {lista.length === 0 ? (
                <div className="lista-item chico suave">No hay señales en este filtro.</div>
              ) : (
                lista.map((x) => (
                  <button
                    key={x.id}
                    className="lista-item lista-item-interactivo"
                    onClick={() => setElegido(x.id)}
                    style={{
                      border: 0,
                      borderTop: "1px solid var(--borde)",
                      textAlign: "left",
                      cursor: "pointer",
                      background: x.id === m?.id ? "var(--superficie-seleccionada)" : "transparent",
                      width: "100%",
                    }}
                  >
                    <AvatarSenal origen={x.origen} fuente={x.fuente} avatarUrl={x.avatarUrl} />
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
                accion={
                  <div className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
                    <AvatarGrupo origen={m.origen} nombre={m.fuente} avatarUrl={m.avatarUrl} tamano={24} />
                    <span className="chico suave">{m.fuente} · {hace(m.fecha, new Date().toISOString())}</span>
                    {m.linkTelegram ? (
                      <a
                        href={m.linkTelegram}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="boton"
                        style={{ height: 26, padding: "0 10px", fontSize: 12 }}
                      >
                        Abrir en Telegram ↗
                      </a>
                    ) : null}
                  </div>
                }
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
                    [
                      "Cuota actual",
                      cuotaActiva
                        ? `@${cuotaActiva.toFixed(2)}`
                        : casaElegida === "KingDeportes"
                          ? "La fija KingDeportes al preparar"
                          : "Sin cuota (escríbela abajo para calcular EV)",
                    ],
                    ["Valor esperado (EV)", evEnVivo == null ? "—" : <span className={evEnVivo >= 0 ? "sube fuerte" : "baja"}>{pct(evEnVivo, true)}</span>],
                    ["Probabilidad real", m.probReal != null ? `${(m.probReal * 100).toFixed(1)}%${m.probMercado != null ? ` (mercado ${(m.probMercado * 100).toFixed(1)}%)` : ""}` : "—"],
                    ["Stake Kelly sugerido", `${stakeUnidadesVivo}u → ${dinero(montoSugerido)} (sobre tu bankroll ${dinero(bankrollPersonal)})`],
                    ["Resumen", m.resumen || "—"],
                  ]}
                />

                {m.razones.length > 0 ? (
                  <div style={{ marginTop: 14 }}>
                    <div className="chico fuerte" style={{ marginBottom: 6 }}>Razones</div>
                    <ul className="lista-analisis">
                      {m.razones.map((r, i) => <li key={i} className="chico suave">• {r}</li>)}
                    </ul>
                  </div>
                ) : null}

                {m.riesgos.length > 0 ? (
                  <div style={{ marginTop: 12 }}>
                    <div className="chico fuerte" style={{ marginBottom: 6 }}>Riesgos</div>
                    <ul className="lista-analisis">
                      {m.riesgos.map((r, i) => <li key={i} className="chico suave">• {r}</li>)}
                    </ul>
                  </div>
                ) : null}

                <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--borde)" }}>
                  <div className="fila entre" style={{ marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
                    <span className="chico suave">Prepara el boleto con el asistente en tu Chrome (tú das el clic final) o regístrala manualmente:</span>
                    <a
                      href="https://kingdeportes.com/altenar#/sport/66"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="enlace chico"
                    >
                      Abrir KingDeportes ↗
                    </a>
                  </div>
                  <div className="fila" style={{ flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
                    {casaElegida !== "KingDeportes" ? (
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
                    ) : null}
                    <div style={{ width: 120 }}>
                      <label className="chico suave" style={{ display: "block", marginBottom: 3 }}>Monto ($)</label>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        className="campo num"
                        value={montosCustom[m.id] ?? String(montoSugerido)}
                        onChange={(e) => setMontosCustom((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      />
                    </div>
                    <div style={{ width: 145 }}>
                      <label className="chico suave" style={{ display: "block", marginBottom: 3 }}>Casa</label>
                      <select className="campo" value={casaElegida} onChange={(e) => setCasaElegida(e.target.value)}>
                        <option value="KingDeportes">KingDeportes</option>
                        <option value="Bet365">Bet365</option>
                        <option value="Pinnacle">Pinnacle</option>
                        <option value="1xBet">1xBet</option>
                        <option value="Codere">Codere</option>
                        <option value="Betfair">Betfair</option>
                      </select>
                    </div>
                    <div style={{ flex: "1 1 240px", display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
                      {casaElegida === "KingDeportes" ? (() => {
                        const ord = ordenesPorSenal[m.id];
                        const tsOrd = ord?.actualizado_en || ord?.creado_en;
                        const edadMs = tsOrd ? Date.now() - new Date(tsOrd).getTime() : 0;
                        const enProcesoReciente = ord?.estado === "en_proceso" && edadMs < 45000;
                        return (
                          <Boton
                            tipo="primario"
                            onClick={() => prepararEnKingDeportes(m)}
                            disabled={enviandoOrden[m.id] || enProcesoReciente}
                          >
                            {enviandoOrden[m.id]
                              ? "Enviando…"
                              : ord?.estado === "en_proceso" && !enProcesoReciente
                                ? `Reintentar en KingDeportes (${dinero(montoFinal || 0)})`
                                : `Preparar en KingDeportes (${dinero(montoFinal || 0)})`}
                          </Boton>
                        );
                      })() : null}
                      {estadoReg[m.id]?.estado === "ok" ? (
                        <span className="chico fuerte" style={{ color: "#047857", alignSelf: "center" }}>
                          ✓ Registrada ({dinero(estadoReg[m.id].monto)}) ·{" "}
                          <Link className="enlace" href="/apuestas/pendientes">Pendientes →</Link>
                        </span>
                      ) : (
                        <Boton
                          tipo={casaElegida === "KingDeportes" ? "secundario" : "primario"}
                          onClick={() => entrarEnSenal(m)}
                          disabled={estadoReg[m.id]?.estado === "guardando"}
                        >
                          {estadoReg[m.id]?.estado === "guardando" ? "Guardando…" : "Registrar hecha"}
                        </Boton>
                      )}
                    </div>
                  </div>

                  {ordenesPorSenal[m.id] ? (
                    <div
                      style={{
                        marginTop: 10,
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: "1px solid var(--borde)",
                        background:
                          ordenesPorSenal[m.id].estado === "listo_para_confirmar"
                            ? "#ecfdf5"
                            : ordenesPorSenal[m.id].estado === "error"
                              ? "#fef2f2"
                              : "var(--fondo-suave)",
                      }}
                    >
                      <div className="fila entre" style={{ gap: 8, flexWrap: "wrap" }}>
                        <div className="chico" style={{ lineHeight: 1.45 }}>
                          <strong>
                            {ordenesPorSenal[m.id].estado === "pendiente"
                              ? "⏳ En cola para tu asistente local"
                              : ordenesPorSenal[m.id].estado === "en_proceso"
                                ? "🔍 Preparando boleto en KingDeportes…"
                                : ordenesPorSenal[m.id].estado === "listo_para_confirmar"
                                  ? "✅ Boleto listo en tu Chrome — revisa y pulsa Realizar apuesta"
                                  : ordenesPorSenal[m.id].estado === "completada"
                                    ? "✓ Apuesta confirmada y guardada"
                                    : "⚠️ No se pudo preparar automáticamente"}
                          </strong>
                          {ordenesPorSenal[m.id].mensaje_estado ? (
                            <div className="suave" style={{ marginTop: 2 }}>{ordenesPorSenal[m.id].mensaje_estado}</div>
                          ) : null}
                        </div>
                        {ordenesPorSenal[m.id].estado === "listo_para_confirmar" && estadoReg[m.id]?.estado !== "ok" ? (
                          <Boton tipo="primario" onClick={() => confirmarBoletoHecho(m, ordenesPorSenal[m.id])}>
                            ✓ Ya la confirmé en KingDeportes
                          </Boton>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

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
