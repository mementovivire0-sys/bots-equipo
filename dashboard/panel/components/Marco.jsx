"use client";

// Marco estilo Shopify 2026 con sesiones independientes (Supabase Auth o modo demo):
// - En /login renderiza a pantalla completa sin sidebar.
// - Sin sesión redirige automáticamente a /login.
// - En el sidebar abajo muestra el usuario activo con menú para cambiar de cuenta o cerrar sesión.
// - Incluye el selector "Mi cuenta" | "Todo el equipo".
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Icono from "./Icono";
import LogoHQ from "./LogoHQ";
import nav from "@/lib/navegacion.json";
import { colorDe, hace, iniciales } from "@/lib/formato";
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { useSesion } from "./SesionContext";

function estaActivo(ruta, href) {
  if (href === "/") return ruta === "/";
  return ruta === href || ruta.startsWith(href + "/");
}

function ItemNav({ item, ruta, alNavegar, contadores }) {
  const activo = estaActivo(ruta, item.href);
  const hijoActivo = item.hijos?.some((h) => estaActivo(ruta, h.href));
  const contador = item.insignia ? contadores[item.insignia] : null;
  return (
    <>
      <Link
        id={`nav-${item.id}`}
        href={item.href}
        onClick={alNavegar}
        className={`nav-item ${activo && !hijoActivo ? "activo" : ""}`}
      >
        <Icono nombre={item.icono} tam={17} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.titulo}</span>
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

export default function Marco({ children }) {
  const ruta = usePathname() || "/";
  const router = useRouter();
  const { usuario, cargando, alcance, setAlcance, cerrarSesion, datosVista } = useSesion();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [busq, setBusq] = useState("");
  const [busqAbierta, setBusqAbierta] = useState(false);
  const [notiAbierta, setNotiAbierta] = useState(false);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const refBusq = useRef(null);

  const resultados = useMemo(() => {
    const t = busq.trim().toLowerCase();
    return (t ? TODAS.filter((x) => x.titulo.toLowerCase().includes(t)) : TODAS).slice(0, 7);
  }, [busq]);

  const [avisos, setAvisos] = useState([]);

  useEffect(() => {
    if (!SUPABASE_ACTIVO || !supabase || !usuario) return;
    let cancelado = false;
    supabase
      .from("senales_hq")
      .select("id, evento, seleccion, grupo, ev, creado_en")
      .eq("veredicto", "BUENA")
      .order("creado_en", { ascending: false })
      .limit(5)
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
            setAvisos((prev) => [payload.new, ...prev.filter((x) => x.id !== payload.new.id)].slice(0, 5));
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
        refBusq.current?.focus();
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

  return (
    <div className="marco hq-zoom-entrada">
      <aside className={`lateral ${menuAbierto ? "abierto" : ""}`} aria-label="Menú principal">
        <div className="lateral-top">
          <Link href="/" className="logo" id="logo" onClick={cerrar}>
            <LogoHQ tam={24} />
            HeadQuarters
          </Link>
          <button className="boton-oscuro" aria-label="Menú" onClick={() => setMenuAbierto(false)}>
            <Icono nombre="sidebar" tam={16} />
          </button>
        </div>

        {/* Selector rápido de alcance en el sidebar: Mi cuenta vs Todo el equipo */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 2,
            padding: 2,
            marginBottom: 8,
            borderRadius: 8,
            background: "#161616",
            border: "1px solid #262626",
          }}
        >
          <button
            id="alcance-personal"
            type="button"
            onClick={() => setAlcance("personal")}
            style={{
              border: 0,
              borderRadius: 6,
              height: 24,
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
              background: alcance === "personal" ? "#2e2e2e" : "transparent",
              color: alcance === "personal" ? "#ffffff" : "#8c8c8c",
            }}
          >
            Mi cuenta
          </button>
          <button
            id="alcance-equipo"
            type="button"
            onClick={() => setAlcance("equipo")}
            style={{
              border: 0,
              borderRadius: 6,
              height: 24,
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
              background: alcance === "equipo" ? "#2e2e2e" : "transparent",
              color: alcance === "equipo" ? "#ffffff" : "#8c8c8c",
            }}
          >
            Todo el equipo
          </button>
        </div>

        <div style={{ position: "relative" }}>
          <label className="buscador-lateral">
            <Icono nombre="buscar" tam={15} />
            <input
              ref={refBusq}
              id="buscador-global"
              placeholder="Buscar"
              value={busq}
              onChange={(e) => setBusq(e.target.value)}
              onFocus={() => setBusqAbierta(true)}
              onBlur={() => setTimeout(() => setBusqAbierta(false), 150)}
            />
            <span className="atajo">⌘K</span>
          </label>
          {busqAbierta ? (
            <div className="tarjeta aparecer" style={{ position: "absolute", top: 38, left: 0, width: 280, zIndex: 40, color: "var(--texto)", boxShadow: "var(--sombra-flotante)" }}>
              <div className="lista">
                {resultados.map((x) => (
                  <Link key={x.href} href={x.href} className="lista-item" onClick={() => { setBusqAbierta(false); cerrar(); }}>
                    <span className="crece chico">{x.titulo}</span>
                    <span className="codigo">{x.href}</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="nav-grupo">
          {nav.principal.map((item) => (
            <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} contadores={contadores} />
          ))}
        </div>

        {nav.canales.length > 0 ? (
          <>
            <div className="nav-titulo">
              {nav.canales_titulo} <Icono nombre="flecha_der" tam={12} />
            </div>
            <div className="nav-grupo">
              {nav.canales.map((item) => (
                <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} contadores={contadores} />
              ))}
            </div>
          </>
        ) : null}

        {nav.apps.length > 0 ? (
          <>
            <div className="nav-titulo">
              {nav.apps_titulo} <Icono nombre="flecha_der" tam={12} />
            </div>
            <div className="nav-grupo">
              {nav.apps.map((item) => (
                <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} contadores={contadores} />
              ))}
            </div>
          </>
        ) : null}

        <div className="lateral-pie">
          {nav.final.map((item) => (
            <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} contadores={contadores} />
          ))}
          <div className="cuenta-lateral" style={{ position: "relative" }}>
            <button
              type="button"
              id="boton-cuenta"
              onClick={() => setCuentaAbierta((v) => !v)}
              className="fila"
              style={{ flex: 1, border: 0, background: "transparent", cursor: "pointer", padding: 0, textAlign: "left", color: "inherit", minWidth: 0 }}
            >
              <span className="avatar" style={{ background: colorDe(usuario.nombre) }}>{iniciales(usuario.nombre)}</span>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{usuario.nombre}</span>
            </button>
            <button
              id="boton-notificaciones"
              className="campana-lateral"
              aria-label="Notificaciones"
              onClick={() => setNotiAbierta((v) => !v)}
            >
              <Icono nombre="campana" tam={16} />
              {avisos.length ? <span className="punto" /> : null}
            </button>

            {cuentaAbierta ? (
              <div className="tarjeta aparecer" style={{ position: "fixed", left: 232, bottom: 16, width: 250, color: "var(--texto)", boxShadow: "var(--sombra-flotante)", zIndex: 50 }}>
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

            {notiAbierta ? (
              <div className="tarjeta aparecer" style={{ position: "fixed", left: 232, bottom: 16, width: 320, color: "var(--texto)", boxShadow: "var(--sombra-flotante)", zIndex: 50 }}>
                <div className="tarjeta-cabeza" style={{ paddingBottom: 10 }}>
                  <h2>Avisos</h2>
                  <button className="boton plano icono" onClick={() => setNotiAbierta(false)}>
                    <Icono nombre="cerrar" tam={15} />
                  </button>
                </div>
                <div className="lista" style={{ borderTop: "1px solid var(--borde)" }}>
                  {avisos.length === 0 ? (
                    <div className="lista-item chico suave">Sin señales BUENA (EV+) recientes.</div>
                  ) : (
                    avisos.map((a) => (
                      <Link
                        key={a.id}
                        href="/senales"
                        onClick={() => setNotiAbierta(false)}
                        className="lista-item"
                        style={{ textDecoration: "none", color: "inherit" }}
                      >
                        <span className="insignia exito">EV+</span>
                        <div className="crece">
                          <div className="chico fuerte" style={{ whiteSpace: "normal" }}>{a.evento}</div>
                          <div className="chico suave" style={{ whiteSpace: "normal" }}>{a.seleccion}</div>
                          <div className="chico tenue">{a.grupo || "Bot"} · {hace(a.creado_en, new Date().toISOString())}</div>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      <main className="contenido" id="contenido">
        <div className="solo-movil" style={{ padding: "10px 14px", borderBottom: "1px solid var(--borde)", alignItems: "center", gap: 10 }}>
          <button className="boton icono" aria-label="Abrir menú" onClick={() => setMenuAbierto(true)}>
            <Icono nombre="menu" tam={16} />
          </button>
          <span className="fuerte">HeadQuarters</span>
        </div>
        {children}
        {ruta !== "/" ? (
          <Link href="/" className="asistente-flotante" title="Preguntar al asistente del equipo">
            <span className="asistente-icono">
              <Icono nombre="ia" tam={13} />
            </span>
            <span>Trabaja con tu asistente IA</span>
          </Link>
        ) : null}
      </main>
    </div>
  );
}
