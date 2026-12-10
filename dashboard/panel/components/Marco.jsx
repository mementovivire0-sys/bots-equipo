"use client";

// Marco estilo Shopify 2026:
// - Al contraer el sidebar queda un rail de 64px solo con iconos (clic en el logo lo expande suavemente).
// - Panel de Alertas estilo Shopify (filtro "Ver solo las no leídas" / "Ver todas", "Marcar todas como leídas"
//   y badge rojo con el número exacto de no leídas).
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Icono from "./Icono";
import LogoHQ from "./LogoHQ";
import nav from "@/lib/navegacion.json";
import { colorDe, hace, iniciales } from "@/lib/formato";
import { aplicarTemaDocumento, guardarPreferencias, leerPreferencias } from "@/lib/preferencias";
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { useSesion } from "./SesionContext";

function estaActivo(ruta, href) {
  if (href === "/") return ruta === "/";
  return ruta === href || ruta.startsWith(href + "/");
}

function ItemNav({ item, ruta, alNavegar, contadores, colapsado }) {
  const activo = estaActivo(ruta, item.href);
  const hijoActivo = item.hijos?.some((h) => estaActivo(ruta, h.href));
  const contador = item.insignia ? contadores[item.insignia] : null;
  return (
    <>
      <Link
        id={`nav-${item.id}`}
        href={item.href}
        onClick={alNavegar}
        title={colapsado ? item.titulo : undefined}
        className={`nav-item ${activo && !hijoActivo ? "activo" : ""}`}
      >
        <Icono nombre={item.icono} tam={17} />
        <span className="nav-texto" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {item.titulo}
        </span>
        {contador ? <span className="contador">{contador}</span> : null}
      </Link>
      {activo && item.hijos
        ? item.hijos.map((h) => (
            <Link key={h.href} href={h.href} onClick={alNavegar} className={`nav-hijo ${estaActivo(ruta, h.href) ? "activo" : ""}`}>
              {h.titulo}
            </Link>
          ))
        : null}
    </>
  );
}

const TODAS = [...nav.principal, ...nav.canales, ...nav.apps, ...nav.final].flatMap((i) => [
  { titulo: i.titulo, href: i.href },
  ...(i.hijos || []).map((h) => ({ titulo: `${i.titulo} › ${h.titulo}`, href: h.href })),
]);

function claveLeidas(uid) {
  return `hq_alertas_leidas_${uid || "anon"}`;
}

export default function Marco({ children }) {
  const ruta = usePathname() || "/";
  const router = useRouter();
  const { usuario, cargando, cerrarSesion, datosVista } = useSesion();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [colapsado, setColapsado] = useState(false);
  const [busq, setBusq] = useState("");
  const [busqAbierta, setBusqAbierta] = useState(false);
  const [notiAbierta, setNotiAbierta] = useState(false);
  const [soloNoLeidas, setSoloNoLeidas] = useState(false);
  const [leidasIds, setLeidasIds] = useState([]);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const [tema, setTema] = useState("claro");
  const refBusq = useRef(null);

  useEffect(() => {
    const p = leerPreferencias(usuario?.id);
    const t = p.tema === "oscuro" ? "oscuro" : "claro";
    setTema(t);
    aplicarTemaDocumento(t);
    const onPrefs = (ev) => {
      if (ev?.detail?.tema) {
        const next = ev.detail.tema === "oscuro" ? "oscuro" : "claro";
        setTema(next);
        aplicarTemaDocumento(next);
      }
    };
    window.addEventListener("hq:prefs", onPrefs);
    return () => window.removeEventListener("hq:prefs", onPrefs);
  }, [usuario?.id]);

  function alternarTema() {
    const sig = tema === "oscuro" ? "claro" : "oscuro";
    setTema(sig);
    guardarPreferencias(usuario?.id, { tema: sig });
  }

  const resultados = useMemo(() => {
    const t = busq.trim().toLowerCase();
    return (t ? TODAS.filter((x) => x.titulo.toLowerCase().includes(t)) : TODAS).slice(0, 7);
  }, [busq]);

  const [avisos, setAvisos] = useState([]);

  useEffect(() => {
    if (typeof window === "undefined" || !usuario?.id) return;
    try {
      setLeidasIds(JSON.parse(localStorage.getItem(claveLeidas(usuario.id)) || "[]"));
    } catch {
      setLeidasIds([]);
    }
  }, [usuario?.id]);

  useEffect(() => {
    if (!SUPABASE_ACTIVO || !supabase || !usuario) return;
    let cancelado = false;
    supabase
      .from("senales_hq")
      .select("id, evento, seleccion, grupo, ev, cuota, creado_en")
      .eq("veredicto", "BUENA")
      .order("creado_en", { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (!cancelado && Array.isArray(data)) setAvisos(data);
      });
    const canal = supabase
      .channel("campana-buenas-hq")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "senales_hq" },
        (payload) => {
          if (payload.new?.veredicto === "BUENA") {
            setAvisos((prev) => [payload.new, ...prev.filter((x) => x.id !== payload.new.id)].slice(0, 20));
          }
        }
      )
      .subscribe();
    return () => {
      cancelado = true;
      supabase.removeChannel(canal);
    };
  }, [usuario]);

  const esRutaPublica = ruta === "/login" || ruta === "/privacidad" || ruta === "/terminos";

  useEffect(() => {
    if (!cargando && !usuario && !esRutaPublica) {
      router.replace("/login");
    }
  }, [cargando, usuario, esRutaPublica, router]);

  useEffect(() => {
    const tecla = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setColapsado(false);
        setTimeout(() => refBusq.current?.focus(), 60);
      }
      if (e.key === "Escape") {
        setBusqAbierta(false);
        setNotiAbierta(false);
        setCuentaAbierta(false);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  if (esRutaPublica) return children;
  if (cargando || !usuario) {
    return (
      <div style={{ minHeight: "100vh", background: "#0b0b0b", color: "#9a9a9a", display: "grid", placeItems: "center" }}>
        Cargando HeadQuarters…
      </div>
    );
  }

  const cerrar = () => setMenuAbierto(false);
  const contadores = { pendientes: datosVista.pendientes.length };
  const noLeidas = avisos.filter((a) => !leidasIds.includes(a.id));
  const avisosVisibles = soloNoLeidas ? noLeidas : avisos;

  function guardarLeidas(ids) {
    setLeidasIds(ids);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(claveLeidas(usuario.id), JSON.stringify(ids.slice(-100)));
      } catch {}
    }
  }

  function marcarLeida(id) {
    if (!leidasIds.includes(id)) guardarLeidas([...leidasIds, id]);
  }

  function marcarTodasLeidas() {
    guardarLeidas(Array.from(new Set([...leidasIds, ...avisos.map((a) => a.id)])));
  }

  return (
    <div className={`marco hq-zoom-entrada ${colapsado ? "colapsado" : ""}`}>
      {menuAbierto ? (
        <button
          type="button"
          className="lateral-backdrop"
          aria-label="Cerrar menú"
          onClick={cerrar}
        />
      ) : null}
      <aside className={`lateral ${menuAbierto ? "abierto" : ""}`} aria-label="Menú principal">
        <div className="lateral-top">
          {colapsado ? (
            <button
              type="button"
              id="logo"
              className="logo"
              title="Expandir menú"
              aria-label="Expandir menú"
              onClick={() => setColapsado(false)}
              style={{ border: 0, background: "transparent", cursor: "pointer", padding: 0 }}
            >
              <LogoHQ tam={26} />
            </button>
          ) : (
            <Link href="/" className="logo" id="logo" onClick={cerrar}>
              <LogoHQ tam={24} />
              <span className="logo-texto">HeadQuarters</span>
            </Link>
          )}
          <button
            type="button"
            className="boton-oscuro btn-contraer-sidebar"
            aria-label="Contraer barra lateral"
            title="Contraer barra lateral"
            onClick={() => {
              setMenuAbierto(false);
              setColapsado(true);
            }}
          >
            <Icono nombre="sidebar" tam={16} />
          </button>
        </div>

        {/* Botón lupa cuando está en modo rail de 64px */}
        <button
          type="button"
          className="buscador-rail"
          title="Buscar (⌘K)"
          aria-label="Buscar"
          onClick={() => {
            setColapsado(false);
            setTimeout(() => refBusq.current?.focus(), 80);
          }}
        >
          <Icono nombre="buscar" tam={17} />
        </button>

        <div className="buscador-lateral-expandido" style={{ position: "relative" }}>
          <label className="buscador-lateral">
            <Icono nombre="buscar" tam={15} />
            <input
              ref={refBusq}
              id="buscador"
              placeholder="Buscar"
              value={busq}
              onFocus={() => setBusqAbierta(true)}
              onBlur={() => setTimeout(() => setBusqAbierta(false), 160)}
              onChange={(e) => setBusq(e.target.value)}
            />
            <span className="atajo">⌘K</span>
          </label>
          {busqAbierta ? (
            <div className="resultados-busqueda" style={{ left: 0, right: 0 }}>
              {resultados.map((r) => (
                <Link key={r.href} href={r.href} onClick={() => { setBusq(""); setBusqAbierta(false); cerrar(); }}>
                  {r.titulo}
                </Link>
              ))}
            </div>
          ) : null}
        </div>

        <div className="nav-grupo">
          {nav.principal.map((item) => (
            <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} contadores={contadores} colapsado={colapsado} />
          ))}
        </div>

        {nav.canales.length > 0 ? (
          <>
            {!colapsado && nav.canales_titulo ? (
              <div className="nav-titulo">
                {nav.canales_titulo}
              </div>
            ) : null}
            <div className="nav-grupo">
              {nav.canales.map((item) => (
                <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} contadores={contadores} colapsado={colapsado} />
              ))}
            </div>
          </>
        ) : null}

        {nav.apps.length > 0 ? (
          <>
            {!colapsado && nav.apps_titulo ? (
              <div className="nav-titulo">
                {nav.apps_titulo}
              </div>
            ) : null}
            <div className="nav-grupo">
              {nav.apps.map((item) => (
                <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} contadores={contadores} colapsado={colapsado} />
              ))}
            </div>
          </>
        ) : null}

        <div className="lateral-pie">
          {nav.final.map((item) => (
            <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} contadores={contadores} colapsado={colapsado} />
          ))}
          <div className="cuenta-lateral" style={{ position: "relative" }}>
            <button
              type="button"
              id="boton-cuenta"
              title={colapsado ? usuario.nombre : undefined}
              onClick={() => { setNotiAbierta(false); setCuentaAbierta((v) => !v); }}
              className="fila"
              style={{ flex: colapsado ? "none" : 1, border: 0, background: "transparent", cursor: "pointer", padding: 0, textAlign: "left", color: "inherit", minWidth: 0 }}
            >
              <span className="avatar" style={{ background: colorDe(usuario.nombre) }}>{iniciales(usuario.nombre)}</span>
              <span className="cuenta-nombre" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{usuario.nombre}</span>
            </button>
            <button
              type="button"
              id="boton-tema"
              className="campana-lateral"
              aria-label={tema === "oscuro" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
              title={tema === "oscuro" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
              onClick={alternarTema}
            >
              <Icono nombre={tema === "oscuro" ? "sol" : "luna"} tam={16} />
            </button>
            <button
              type="button"
              id="boton-notificaciones"
              className="campana-lateral"
              aria-label="Alertas"
              title="Alertas"
              style={{ position: "relative" }}
              onClick={() => { setCuentaAbierta(false); setNotiAbierta((v) => !v); }}
            >
              <Icono nombre="campana" tam={17} />
              {noLeidas.length > 0 ? <span className="campana-badge">{noLeidas.length > 9 ? "9+" : noLeidas.length}</span> : null}
            </button>

            {cuentaAbierta ? (
              <div className="tarjeta aparecer cuenta-popover" style={{ position: "fixed", left: colapsado ? 72 : 232, bottom: 16, width: 250, color: "var(--texto)", boxShadow: "var(--sombra-flotante)", zIndex: 55 }}>
                <div className="tarjeta-cuerpo pila" style={{ gap: 10, padding: 14 }}>
                  <div>
                    <div className="fuerte">{usuario.nombre}</div>
                    <div className="chico suave">{usuario.correo}</div>
                  </div>
                  <div style={{ borderTop: "1px solid var(--borde)", paddingTop: 10 }} className="pila">
                    <button
                      type="button"
                      id="boton-cerrar-sesion"
                      className="boton"
                      style={{ width: "100%" }}
                      onClick={async () => {
                        setCuentaAbierta(false);
                        await cerrarSesion();
                        router.replace("/login");
                      }}
                    >
                      Cerrar sesión / cambiar cuenta
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Panel de Alertas estilo Shopify */}
            {notiAbierta ? (
              <div className="alertas-panel aparecer" style={{ left: colapsado ? 72 : 236 }}>
                <div className="alertas-cabeza">
                  <strong style={{ fontSize: 15 }}>Alertas</strong>
                  <div className="fila" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="boton plano"
                      style={{ height: 28, padding: "0 8px", fontSize: 12, background: soloNoLeidas ? "#eef2f6" : "transparent" }}
                      title={soloNoLeidas ? "Ver todas" : "Ver solo las no leídas"}
                      onClick={() => setSoloNoLeidas((v) => !v)}
                    >
                      {soloNoLeidas ? "Solo no leídas" : "Ver todas"}
                    </button>
                    <button
                      type="button"
                      className="boton plano"
                      style={{ height: 28, padding: "0 8px", fontSize: 12 }}
                      onClick={marcarTodasLeidas}
                      disabled={noLeidas.length === 0}
                    >
                      ✓ Marcar todas como leídas
                    </button>
                  </div>
                </div>
                <div className="alertas-lista">
                  {avisosVisibles.length === 0 ? (
                    <div style={{ padding: 24, textAlign: "center" }} className="chico suave">
                      {soloNoLeidas ? "No tienes alertas sin leer." : "Sin señales BUENA (EV+) recientes."}
                    </div>
                  ) : (
                    avisosVisibles.map((a) => {
                      const noLeida = !leidasIds.includes(a.id);
                      const destino = a.id ? `/senales?id=${encodeURIComponent(a.id)}` : "/senales";
                      return (
                        <Link
                          key={a.id}
                          href={destino}
                          onClick={() => {
                            marcarLeida(a.id);
                            setNotiAbierta(false);
                            cerrar();
                          }}
                          className="alerta-fila"
                        >
                          {noLeida ? <span className="alerta-punto-no-leida" /> : <span style={{ width: 8, flexShrink: 0 }} />}
                          <div className="crece" style={{ minWidth: 0 }}>
                            <div className="chico suave" style={{ marginBottom: 3 }}>
                              {a.grupo || "Señal EV+"} · {hace(a.creado_en, new Date().toISOString())}
                            </div>
                            <div className={noLeida ? "fuerte" : ""} style={{ fontSize: 13.5, marginBottom: 3 }}>
                              {a.evento}
                            </div>
                            <div className="chico suave" style={{ lineHeight: 1.45 }}>
                              {a.seleccion}
                              {a.cuota ? ` @${Number(a.cuota).toFixed(2)}` : ""}
                              {a.ev != null ? ` · EV +${(Number(a.ev) * 100).toFixed(1)}%` : ""}
                            </div>
                          </div>
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      <main className="contenido" id="contenido">
        <div className="solo-movil" style={{ padding: "10px 14px", borderBottom: "1px solid var(--borde)", alignItems: "center", gap: 10 }}>
          <button type="button" className="boton icono" aria-label="Abrir menú" onClick={() => setMenuAbierto(true)}>
            <Icono nombre="menu" tam={16} />
          </button>
          <span className="fuerte">HeadQuarters</span>
        </div>
        {children}
      </main>
    </div>
  );
}
