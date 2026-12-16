"use client";

import { revisarSenal } from "../../lib/revisarSenal.mjs";

// SEÑALES — bandeja en tiempo real (Supabase Realtime) con logo propio HQ para Picks IA,
// enlace directo al grupo/mensaje de Telegram (incluso para señales previas), filtro por grupo en chips,
// buscador y ordenación, ocultado automático de partidos ya finalizados en Activas y KingDeportes por defecto.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AvatarGrupo from "@/components/AvatarGrupo";
import { MedidorEV, StepperBoleto, lanzarConfeti } from "@/components/Dopamina";
import { useSesion } from "@/components/SesionContext";
import { Boton, Datos, Insignia, Pagina, Progreso, Tarjeta } from "@/components/ui";
import {
  actualizarEstadoOrdenBoleto,
  cargarEstadoBots,
  cargarOrdenesBoleto,
  cargarSenalesReales,
  enviarOrdenBoleto,
} from "@/lib/bots_hq";
import { PREFS_DEFECTO, guardarPreferencias, leerPreferencias } from "@/lib/preferencias";
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { sonidoCelebracion, sonidoExito } from "@/lib/sonidos";
import { dinero, hace, pct } from "@/lib/formato";

const FILTROS = [
  { id: "Activas", label: "Activas" },
  { id: "BUENA", label: "Buenas (EV+)" },
  { id: "JUSTA", label: "Sin valor" },
  { id: "NO", label: "No apostar" },
  { id: "REVISAR", label: "Sin cuota" },
  { id: "FINALIZADAS", label: "Finalizadas" },
];

function etiquetaVeredicto(v) {
  if (v === "BUENA") return "Buena (EV+)";
  if (v === "JUSTA") return "Sin valor";
  if (v === "NO") return "No apostar";
  if (v === "REVISAR") return "Sin cuota";
  if (v === "CADUCADA") return "Caducada";
  return v || "Sin cuota";
}

function tonoVeredicto(v) {
  if (v === "BUENA") return "exito";
  if (v === "JUSTA") return "atencion";
  if (v === "NO") return "critico";
  if (v === "REVISAR") return "info";
  return undefined;
}

function calcularKellyUnidades(probReal, cuota, fraccion = 0.25) {
  if (!probReal || !cuota || cuota <= 1) return 0;
  const ev = probReal * cuota - 1;
  if (ev <= 0) return 0;
  const kelly = ev / (cuota - 1);
  const tope = cuota > 4 ? 1.5 : 3;
  return Math.max(0.5, Math.min(tope, Math.round(kelly * fraccion * 100 * 2) / 2));
}

function esFinalizadaOCaducada(s, ahoraMs = Date.now()) {
  if (s.veredicto === "CADUCADA") return true;
  if (s.resultadoPick && s.resultadoPick !== "pendiente") return true;
  if (s.inicioEvento) {
    const ts = Date.parse(s.inicioEvento);
    if (!Number.isNaN(ts) && ahoraMs - ts > 2.5 * 3600 * 1000) return true;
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
  const [cancelandoOrden, setCancelandoOrden] = useState({});
  const [cargando, setCargando] = useState(false);
  const [errorCarga, setErrorCarga] = useState("");
  const [estadoRealtime, setEstadoRealtime] = useState("conectando");
  const [ahoraTick, setAhoraTick] = useState(() => Date.now());
  const [vista, setVista] = useState("bandeja"); // "bandeja" | "ranking"
  const [filtro, setFiltro] = useState("Activas");
  const [grupoFiltro, setGrupoFiltro] = useState("TODOS");
  const [busqueda, setBusqueda] = useState("");
  const [ordenLista, setOrdenLista] = useState("recientes"); // "recientes" | "ev"
  const [elegido, setElegido] = useState(null);
  const [prefs, setPrefs] = useState(PREFS_DEFECTO);
  const [avisoRealtime, setAvisoRealtime] = useState(null); // { id, texto }
  const [casaElegida, setCasaElegida] = useState("KingDeportes");
  const [saldoCloudbet, setSaldoCloudbet] = useState("");
  const [cuotasCustom, setCuotasCustom] = useState({});
  const [montosCustom, setMontosCustom] = useState({});
  const [copiaHQ, setCopiaHQ] = useState(null);
  const [estadoReg, setEstadoReg] = useState({});
  const prefsRef = useRef(PREFS_DEFECTO);
  prefsRef.current = prefs;
  const usuarioIdRef = useRef(usuario?.id || null);
  usuarioIdRef.current = usuario?.id || null;
  const idUrlRef = useRef(null);

  const bankrollPersonal = Number(datosVista?.bankroll) || Number(usuario?.bankroll) || 1000;
  const ahoraIso = useMemo(() => new Date(ahoraTick).toISOString(), [ahoraTick]);

  // Leer ?id= al cargar para abrir directamente la señal enlazada desde la campana de alertas
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const idParam = params.get("id");
    if (idParam) {
      idUrlRef.current = idParam;
      setElegido(idParam);
      setVista("bandeja");
    }
  }, []);

  // Refrescar tiempos relativos ("hace(...)") y ventanas de 45s cada 30s
  useEffect(() => {
    const t = setInterval(() => setAhoraTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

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
      cargarOrdenesBoleto(usuario?.id, 30),
    ]);
    if (res.ok) {
      setErrorCarga("");
      setSenalesReales(res.senales);
    } else {
      setErrorCarga(res.error || "No se pudieron cargar las señales desde Supabase.");
    }
    if (botsRes.ok) {
      const mapa = {};
      const avatares = {};
      let saldoCb = "";
      for (const b of botsRes.bots || []) {
        for (const item of b.grupos_escuchando || []) {
          const matchCb = String(item || "").match(/Cloudbet\s*·\s*Saldo:\s*(.+)/i);
          if (matchCb && matchCb[1]) saldoCb = matchCb[1].trim();
        }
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
      setSaldoCloudbet(saldoCb);
    }
    if (ordRes.ok) {
      const porSenal = {};
      for (const o of ordRes.ordenes || []) {
        if (o.usuario_id && usuario?.id && o.usuario_id !== usuario.id) continue;
        if (o.senal_id && !porSenal[o.senal_id]) porSenal[o.senal_id] = o;
      }
      setOrdenesPorSenal(porSenal);
    }
    setCargando(false);
  }, [supabaseActivo, usuario?.id]);

  useEffect(() => {
    refrescar();
    if (!SUPABASE_ACTIVO || !supabase) return;

    setEstadoRealtime("conectando");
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
              const esSuper = Number(nueva.ev) >= 0.08;
              setAvisoRealtime({
                id: nueva.id,
                texto: `${esSuper ? "🔥 ¡Súper EV+!" : "Nueva señal Buena (EV+):"} ${nueva.evento} · ${nueva.seleccion}`,
              });
              if (prefsRef.current.alertasSonorasEv) {
                if (esSuper) {
                  sonidoCelebracion();
                  lanzarConfeti();
                } else {
                  sonidoExito();
                }
              }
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
          const row = payload.new;
          if (!row?.senal_id) return;
          if (row.usuario_id && usuarioIdRef.current && row.usuario_id !== usuarioIdRef.current) return;
          setOrdenesPorSenal((prev) => ({ ...prev, [row.senal_id]: row }));
        }
      )
      .subscribe((status) => {
        setEstadoRealtime(status);
      });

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

  // Si llegamos con ?id= y la señal ya cargó pero está en Finalizadas, ajustamos el filtro una vez
  useEffect(() => {
    if (!idUrlRef.current || items.length === 0) return;
    const encontrada = items.find((x) => String(x.id) === String(idUrlRef.current));
    if (encontrada) {
      if (esFinalizadaOCaducada(encontrada, ahoraTick)) {
        setFiltro("FINALIZADAS");
      } else {
        setFiltro("Activas");
      }
      setGrupoFiltro("TODOS");
      setElegido(encontrada.id);
      idUrlRef.current = null;
    }
  }, [items, ahoraTick]);

  const textoBusqueda = busqueda.trim().toLowerCase();

  const itemsBuscados = useMemo(() => {
    if (!textoBusqueda) return items;
    return items.filter((m) => {
      const hay = `${m.evento || ""} ${m.seleccion || ""} ${m.fuente || ""} ${m.deporte || ""}`.toLowerCase();
      return hay.includes(textoBusqueda);
    });
  }, [items, textoBusqueda]);

  // Chips de grupos con conteo activo real
  const gruposChips = useMemo(() => {
    const conteo = {};
    for (const x of itemsBuscados) {
      conteo[x.fuente] = (conteo[x.fuente] || 0) + 1;
    }
    return Object.entries(conteo)
      .map(([nombre, total]) => ({ nombre, total }))
      .sort((a, b) => b.total - a.total);
  }, [itemsBuscados]);

  // Conteos activos por pestaña (respetando grupoFiltro y búsqueda)
  const conteosFiltros = useMemo(() => {
    const base = grupoFiltro === "TODOS" ? itemsBuscados : itemsBuscados.filter((m) => m.fuente === grupoFiltro);
    const counts = { Activas: 0, BUENA: 0, JUSTA: 0, NO: 0, REVISAR: 0, FINALIZADAS: 0 };
    for (const m of base) {
      const terminada = esFinalizadaOCaducada(m, ahoraTick);
      if (terminada) {
        counts.FINALIZADAS += 1;
        if (!prefs.ocultarCaducadas) counts.Activas += 1;
      } else {
        counts.Activas += 1;
        if (counts[m.veredicto] !== undefined) counts[m.veredicto] += 1;
      }
    }
    return counts;
  }, [itemsBuscados, grupoFiltro, prefs.ocultarCaducadas, ahoraTick]);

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
    const filtrada = itemsBuscados.filter((m) => {
      if (grupoFiltro !== "TODOS" && m.fuente !== grupoFiltro) return false;
      const terminada = esFinalizadaOCaducada(m, ahoraTick);
      if (filtro === "FINALIZADAS") return terminada;
      if (filtro === "Activas") return prefs.ocultarCaducadas ? !terminada : true;
      return !terminada && m.veredicto === filtro;
    });
    if (ordenLista === "ev") {
      return [...filtrada].sort((a, b) => (b.ev ?? -999) - (a.ev ?? -999) || Date.parse(b.fecha || 0) - Date.parse(a.fecha || 0));
    }
    return filtrada;
  }, [itemsBuscados, filtro, grupoFiltro, prefs.ocultarCaducadas, ordenLista, ahoraTick]);

  const m = lista.find((x) => String(x.id) === String(elegido)) || lista[0];

  const cuotaActiva = m
    ? Number(casaElegida === "KingDeportes" ? m.cuota : (cuotasCustom[m.id] ?? m.cuota)) || null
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

  function alternarSonidoEv() {
    const siguiente = !prefs.alertasSonorasEv;
    const actualizado = guardarPreferencias(usuario?.id, { alertasSonorasEv: siguiente });
    setPrefs(actualizado);
  }

  function abrirSenalDesdeAviso(senalId) {
    setVista("bandeja");
    setGrupoFiltro("TODOS");
    setBusqueda("");
    setFiltro("Activas");
    setElegido(senalId);
    setAvisoRealtime(null);
  }

  async function entrarEnSenal(s, cuotaOverride = null, casaOverride = null) {
    const montoNum = Number(montoFinal);
    if (!montoNum || montoNum <= 0) {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "error", mensaje: "Escribe un monto mayor a 0." } }));
      return false;
    }
    const cuotaFinal = cuotaOverride ?? cuotaActiva;
    const evFinal = cuotaFinal && s.probReal ? s.probReal * cuotaFinal - 1 : evEnVivo;
    setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "guardando" } }));
    const r = await registrarEntrada({
      titulo: s.evento,
      tipo: "Apuesta",
      detalle: `${s.seleccion}${evFinal != null ? ` · EV ${pct(evFinal, true)}` : ""}`,
      fuente: s.fuente,
      casa: casaOverride || casaElegida,
      monto: montoNum,
      cuota: cuotaFinal,
      veredicto: s.veredicto === "BUENA" ? "BUENA" : s.veredicto === "JUSTA" ? "REGULAR" : "MALA",
      notas: s.resumen,
    });
    if (r?.ok) {
      setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "ok", monto: montoNum } }));
      return true;
    }
    setEstadoReg((prev) => ({ ...prev, [s.id]: { estado: "error", mensaje: r?.error || "No se pudo guardar." } }));
    return false;
  }

  const revision = revisarSenal(m, cuotaActiva, montoFinal, casaElegida);

  async function copiarResumenHQ() {
    const texto = revision.resumen;
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      setCopiaHQ({ texto, ok: true });
    } catch {
      setCopiaHQ({ texto, ok: false });
    }
  }

  async function prepararEnKingDeportes(s) {
    return prepararEnCasa(s, "KingDeportes");
  }

  async function prepararEnCasa(s, casaObjetivo = casaElegida) {
    if (revision.error || s.id !== m?.id) return;
    const casaEnvio = casaObjetivo || casaElegida || "KingDeportes";
    const montoNum = montoFinal;
    setEnviandoOrden((prev) => ({ ...prev, [s.id]: true }));
    const res = await enviarOrdenBoleto({
      usuario,
      senalId: s.id,
      casa: casaEnvio,
      evento: revision.evento,
      seleccion: revision.seleccion,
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

  async function cancelarOrdenBoleto(s, orden) {
    if (!orden?.id) return;
    setCancelandoOrden((prev) => ({ ...prev, [s.id]: true }));
    const r = await actualizarEstadoOrdenBoleto({
      ordenId: orden.id,
      estado: "cancelada",
      mensajeEstado: "Cancelada manualmente por el usuario.",
    });
    setCancelandoOrden((prev) => ({ ...prev, [s.id]: false }));
    if (r.ok) {
      setOrdenesPorSenal((prev) => ({
        ...prev,
        [s.id]: { ...orden, estado: "cancelada", mensaje_estado: "Cancelada manualmente por el usuario." },
      }));
    } else {
      setEstadoReg((prev) => ({
        ...prev,
        [s.id]: { estado: "error", mensaje: r.error || "No se pudo cancelar la orden." },
      }));
    }
  }

  async function confirmarBoletoHecho(s, orden) {
    const cuotaReal = parsearCuotaDecimal(orden?.cuota_encontrada);
    const guardada = await entrarEnSenal(s, cuotaReal, orden?.casa || casaElegida);
    if (!guardada) return;
    sonidoCelebracion();
    lanzarConfeti();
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

  const realtimeVivo = estadoRealtime === "SUBSCRIBED";

  return (
    <Pagina
      titulo="Señales"
      subtitulo="Picks en tiempo real desde Telegram y Picks Propios IA"
      ancho="ancha"
      insignia={
        <Insignia tono={realtimeVivo ? (items.length > 0 ? "exito" : "info") : "atencion"}>
          {lista.length} visibles · {realtimeVivo ? "en vivo" : "reconectando…"}
        </Insignia>
      }
      acciones={
        <>
          <Boton
            href="/senales/analista-craft"
            icono="rayo"
            title="Abrir laboratorio cuantitativo C.R.A.F.T."
          >
            Laboratorio C.R.A.F.T.
          </Boton>
          <Boton
            onClick={alternarSonidoEv}
            icono={prefs.alertasSonorasEv ? "sonido" : "silencio"}
            title="Activar o silenciar alertas sonoras para señales EV+"
          >
            {prefs.alertasSonorasEv ? "Sonido EV+" : "Silenciado"}
          </Boton>
          <Boton onClick={() => setVista(vista === "bandeja" ? "ranking" : "bandeja")}>
            {vista === "bandeja" ? "Ver ranking de grupos" : "Volver a señales"}
          </Boton>
          <Boton onClick={refrescar} disabled={cargando}>{cargando ? "Actualizando…" : "Actualizar"}</Boton>
        </>
      }
    >
      {errorCarga ? (
        <div className="banner critico" style={{ marginBottom: 14 }}>
          <div className="crece">
            <p className="fuerte" style={{ margin: 0 }}>Error cargando señales</p>
            <p className="chico" style={{ margin: "3px 0 0" }}>{errorCarga}</p>
          </div>
          <Boton onClick={refrescar} disabled={cargando}>Reintentar</Boton>
        </div>
      ) : null}

      {avisoRealtime ? (
        <div className="banner exito" style={{ marginBottom: 14 }}>
          <div className="crece">
            <p style={{ margin: 0 }}><strong>{avisoRealtime.texto}</strong></p>
          </div>
          <div className="fila" style={{ gap: 6 }}>
            <Boton tipo="primario" onClick={() => abrirSenalDesdeAviso(avisoRealtime.id)}>
              Ver señal
            </Boton>
            <Boton tipo="plano" onClick={() => setAvisoRealtime(null)}>Cerrar</Boton>
          </div>
        </div>
      ) : null}

      {items.length === 0 ? (
        <Tarjeta titulo={errorCarga ? "No se pudieron cargar las señales" : "Sin señales todavía"}>
          <p className="suave" style={{ margin: 0, lineHeight: 1.6 }}>
            {errorCarga
              ? "Revisa tu conexión o pulsa Reintentar arriba para volver a consultar Supabase."
              : <>Esta bandeja está conectada en tiempo real a Supabase (<code className="codigo">senales_hq</code>). En cuanto tu bot analice un pick de Telegram, aparecerá aquí al instante.</>}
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
                <button
                  key={f.id}
                  className={`pestana ${f.id === filtro ? "activa" : ""}`}
                  onClick={() => setFiltro(f.id)}
                >
                  {f.label} ({conteosFiltros[f.id] ?? 0})
                </button>
              ))}
            </div>

            {/* Buscador rápido + ordenación */}
            <div className="filtro" style={{ flexWrap: "wrap" }}>
              <input
                type="search"
                className="campo"
                style={{ minWidth: 160 }}
                placeholder="Buscar equipo, selección o grupo…"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                aria-label="Buscar señales por equipo o selección"
              />
              <select
                className="campo"
                style={{ flex: "0 0 auto", width: 155 }}
                value={ordenLista}
                onChange={(e) => setOrdenLista(e.target.value)}
                aria-label="Ordenar señales"
              >
                <option value="recientes">Más recientes</option>
                <option value="ev">Mayor EV+</option>
              </select>
            </div>

            {/* Filtro limpio por grupo en chips con conteo */}
            {gruposChips.length > 1 ? (
              <div className="chips-grupo">
                <button
                  type="button"
                  className={`chip-grupo ${grupoFiltro === "TODOS" ? "activo" : ""}`}
                  onClick={() => setGrupoFiltro("TODOS")}
                >
                  Todos ({itemsBuscados.length})
                </button>
                {gruposChips.map((gr) => (
                  <button
                    key={gr.nombre}
                    type="button"
                    className={`chip-grupo ${grupoFiltro === gr.nombre ? "activo" : ""}`}
                    onClick={() => setGrupoFiltro(gr.nombre)}
                  >
                    {gr.nombre} ({gr.total})
                  </button>
                ))}
              </div>
            ) : null}

            <div
              className="lista senales-bandeja-lista"
              style={{ maxHeight: "calc(100vh - 210px)", overflowY: "auto" }}
            >
              {lista.length === 0 ? (
                <div className="lista-item chico suave">No hay señales en este filtro.</div>
              ) : (
                lista.map((x) => {
                  const esSuper = x.veredicto === "BUENA" && Number(x.ev) >= 0.08;
                  const esEv = x.veredicto === "BUENA";
                  const claseEv = esSuper ? "senal-fila-super-ev" : esEv ? "senal-fila-ev" : "";
                  return (
                    <button
                      key={x.id}
                      className={`lista-item lista-item-interactivo ${claseEv}`}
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
                          <span className="fuerte" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {esSuper ? "🔥 " : ""}
                            {x.evento}
                          </span>
                          <span className="chico tenue">{hace(x.fecha, ahoraIso)}</span>
                        </div>
                        <div className="chico suave" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {x.fuente} · {x.seleccion}
                          {x.ev != null ? (
                            <span className={x.ev >= 0 ? " sube fuerte" : " baja"}> · EV {pct(x.ev, true)}</span>
                          ) : null}
                        </div>
                      </div>
                      <div className="fila" style={{ gap: 4 }}>
                        {x.resultadoPick !== "pendiente" ? (
                          <Insignia tono={x.resultadoPick === "ganada" ? "exito" : x.resultadoPick === "perdida" ? "critico" : "info"}>
                            {x.resultadoPick.toUpperCase()}
                          </Insignia>
                        ) : null}
                        <Insignia tono={tonoVeredicto(x.veredicto)}>{etiquetaVeredicto(x.veredicto)}</Insignia>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {m ? (
            <div className="pila senales-detalle-sticky">
              <Tarjeta titulo="Revisión de la señal">
                {revision.error ? <p role="alert">{revision.error}</p> : (
                  <div className="pila">
                    <div style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{revision.resumen}</div>
                    <span className="chico suave">Comprueba el mercado y la cuota en {casaElegida === "Cloudbet" ? "Cloudbet" : "KingDeportes"}. Copiar el resumen no genera una reserva.</span>
                    <div className="fila" style={{ flexWrap: "wrap", gap: 12 }}>
                      <Boton onClick={copiarResumenHQ}>Copiar resumen</Boton>
                    </div>
                    {copiaHQ?.texto === revision.resumen && <span role="status">{copiaHQ.ok ? "Resumen copiado." : "Selecciona el resumen y cópialo manualmente."}</span>}
                  </div>
                )}
              </Tarjeta>
              <Tarjeta
                titulo={m.evento}
                accion={
                  <div className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
                    <AvatarGrupo origen={m.origen} nombre={m.fuente} avatarUrl={m.avatarUrl} tamano={24} />
                    <span className="chico suave">{m.fuente} · {hace(m.fecha, ahoraIso)}</span>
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
                <div className="burbuja" style={{ padding: "8px 12px", fontSize: 12.5 }}>{m.texto}</div>
                {m.resultadoPick !== "pendiente" ? (
                  <div className="fila" style={{ marginTop: 8, gap: 8 }}>
                    <Insignia tono={m.resultadoPick === "ganada" ? "exito" : m.resultadoPick === "perdida" ? "critico" : "info"}>
                      Resultado: {m.resultadoPick.toUpperCase()}
                    </Insignia>
                    {m.marcador ? <span className="chico suave">Marcador: {m.marcador}</span> : null}
                  </div>
                ) : null}
              </Tarjeta>

              <Tarjeta
                titulo="Análisis del bot"
                className={
                  m.veredicto === "BUENA" && Number(evEnVivo ?? m.ev) >= 0.08
                    ? "tarjeta-super-ev"
                    : m.veredicto === "BUENA"
                      ? "tarjeta-ev-plus"
                      : ""
                }
                accion={<Insignia tono={tonoVeredicto(m.veredicto)}>{etiquetaVeredicto(m.veredicto)}</Insignia>}
              >
                <Datos
                  filas={[
                    ["Selección", m.seleccion],
                    [
                      "Cuota actual",
                      cuotaActiva
                        ? `@${cuotaActiva.toFixed(2)}`
                        : casaElegida === "Cloudbet"
                          ? "La fija Cloudbet vía API al preparar"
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

                <MedidorEV ev={evEnVivo} veredicto={m.veredicto} />

                {/* Acción rápida ARRIBA de Razones y Riesgos */}
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--borde)" }}>
                  <div className="fila entre" style={{ marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
                    <div className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
                      <span className="chico fuerte">Acción rápida</span>
                      {casaElegida === "Cloudbet" && saldoCloudbet ? (
                        <Insignia tono="exito">{`Cloudbet · Saldo: ${saldoCloudbet}`}</Insignia>
                      ) : null}
                    </div>
                    <a
                      href={casaElegida === "Cloudbet" ? "https://www.cloudbet.com/es/sports" : "https://kingdeportes.com/altenar#/sport/66"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="enlace chico"
                    >
                      {casaElegida === "Cloudbet" ? "Abrir Cloudbet ↗" : "Abrir KingDeportes ↗"}
                    </a>
                  </div>
                  <div className="fila" style={{ flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
                    {casaElegida !== "KingDeportes" && casaElegida !== "Cloudbet" ? (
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
                        <option value="Cloudbet">Cloudbet</option>
                        <option value="KingDeportes">KingDeportes</option>
                        <option value="Bet365">Bet365</option>
                        <option value="Pinnacle">Pinnacle</option>
                        <option value="1xBet">1xBet</option>
                        <option value="Codere">Codere</option>
                        <option value="Betfair">Betfair</option>
                      </select>
                    </div>
                    <div style={{ flex: "1 1 240px", display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
                      {(casaElegida === "KingDeportes" || casaElegida === "Cloudbet") ? (() => {
                        const ord = ordenesPorSenal[m.id];
                        const tsOrd = ord?.actualizado_en || ord?.creado_en;
                        const edadMs = tsOrd ? ahoraTick - new Date(tsOrd).getTime() : 0;
                        const enCurso = ord?.estado === "pendiente" || ord?.estado === "en_proceso";
                        const enCursoReciente = enCurso && edadMs < 45000;
                        const etiquetaPrep =
                          casaElegida === "Cloudbet"
                            ? `⚡ Preparar en Cloudbet (API) (${dinero(montoFinal || 0)})`
                            : `🤖 Preparar en KingDeportes (${dinero(montoFinal || 0)})`;
                        return (
                          <Boton
                            tipo="primario"
                            onClick={() => prepararEnCasa(m, casaElegida)}
                            disabled={Boolean(revision.error) || enviandoOrden[m.id] || enCursoReciente}
                          >
                            {enviandoOrden[m.id]
                              ? "Enviando…"
                              : enCurso && !enCursoReciente
                                ? `Reintentar en ${casaElegida} (${dinero(montoFinal || 0)})`
                                : etiquetaPrep}
                          </Boton>
                        );
                      })() : null}
                      {estadoReg[m.id]?.estado === "ok" ? (
                        <span className="chico fuerte sube" style={{ alignSelf: "center" }}>
                          ✓ Registrada ({dinero(estadoReg[m.id].monto)}) ·{" "}
                          <Link className="enlace" href="/apuestas/pendientes">Pendientes →</Link>
                        </span>
                      ) : (
                        <Boton
                          tipo={(casaElegida === "KingDeportes" || casaElegida === "Cloudbet") ? "secundario" : "primario"}
                          onClick={() => entrarEnSenal(m)}
                          disabled={estadoReg[m.id]?.estado === "guardando"}
                        >
                          {estadoReg[m.id]?.estado === "guardando" ? "Guardando…" : "Registrar hecha"}
                        </Boton>
                      )}
                    </div>
                  </div>

                  {ordenesPorSenal[m.id] ? (() => {
                    const ord = ordenesPorSenal[m.id];
                    const casaOrd = ord.casa || "KingDeportes";
                    const cuotaEncont = parsearCuotaDecimal(ord.cuota_encontrada);
                    const cuotaEsp = ord.cuota_esperada != null ? Number(ord.cuota_esperada) : m.cuota;
                    const difiereCuota = cuotaEncont != null && cuotaEsp != null && Math.abs(cuotaEncont - cuotaEsp) >= 0.01;
                    const bajoCuota = cuotaEncont != null && cuotaEsp != null && cuotaEncont < cuotaEsp - 0.02;
                    const evRealBoleto = cuotaEncont != null && m.probReal != null ? m.probReal * cuotaEncont - 1 : null;
                    const esPendienteOEnProceso = ord.estado === "pendiente" || ord.estado === "en_proceso";
                    const claseCaja =
                      ord.estado === "listo_para_confirmar"
                        ? "listo"
                        : ord.estado === "error"
                          ? "error"
                          : "";
                    return (
                      <div className={`caja-orden-king ${claseCaja}`}>
                        <StepperBoleto estado={ord.estado} mensajeEstado={ord.mensaje_estado} />
                        <div className="fila entre" style={{ gap: 8, flexWrap: "wrap" }}>
                          <div className="chico" style={{ lineHeight: 1.45 }}>
                            <strong>
                              {ord.estado === "pendiente"
                                ? `⏳ En cola para tu asistente (${casaOrd})`
                                : ord.estado === "en_proceso"
                                  ? `🔍 Preparando boleto en ${casaOrd}…`
                                  : ord.estado === "listo_para_confirmar"
                                    ? `✅ Boleto listo en tu Chrome (${casaOrd}) — revisa y pulsa Realizar apuesta`
                                    : ord.estado === "completada"
                                      ? "✓ Apuesta confirmada y guardada"
                                      : ord.estado === "cancelada"
                                        ? "🚫 Orden cancelada"
                                        : "⚠️ No se pudo preparar automáticamente"}
                            </strong>
                            {ord.mensaje_estado ? (
                              <div className="suave" style={{ marginTop: 2 }}>{ord.mensaje_estado}</div>
                            ) : null}
                            {ord.estado === "listo_para_confirmar" && cuotaEncont != null ? (
                              <div className="fila" style={{ marginTop: 6, gap: 6, flexWrap: "wrap" }}>
                                <Insignia tono={bajoCuota ? "aviso" : "info"}>
                                  {bajoCuota ? "⚠️ Bajó cuota: " : `Cuota ${casaOrd}: `}@{cuotaEncont.toFixed(2)}
                                  {difiereCuota ? ` (esperada @${cuotaEsp.toFixed(2)})` : ""}
                                </Insignia>
                                {evRealBoleto != null ? (
                                  <Insignia tono={evRealBoleto >= 0 ? "exito" : "critico"}>
                                    EV real: {pct(evRealBoleto, true)}
                                  </Insignia>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                          <div className="fila" style={{ gap: 6 }}>
                            {esPendienteOEnProceso ? (
                              <Boton
                                tipo="plano"
                                onClick={() => cancelarOrdenBoleto(m, ord)}
                                disabled={Boolean(cancelandoOrden[m.id])}
                              >
                                {cancelandoOrden[m.id] ? "Cancelando…" : "Cancelar"}
                              </Boton>
                            ) : null}
                            {ord.estado === "listo_para_confirmar" && estadoReg[m.id]?.estado !== "ok" ? (
                              <Boton tipo="primario" onClick={() => confirmarBoletoHecho(m, ord)}>
                                {`✓ Ya la confirmé en ${casaOrd}`}
                              </Boton>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })() : null}

                  {estadoReg[m.id]?.estado === "error" ? (
                    <p className="chico baja" style={{ marginTop: 6, marginBottom: 0 }}>{estadoReg[m.id].mensaje}</p>
                  ) : null}
                </div>

                {m.razones.length > 0 ? (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--borde)" }}>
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
              </Tarjeta>
            </div>
          ) : null}
        </div>
      )}
    </Pagina>
  );
}
