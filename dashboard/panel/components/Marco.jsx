"use client";

// Marco estilo Shopify 2026: sidebar negro puro a la izquierda (con buscador, menú, Configuración y cuenta)
// y lienzo blanco redondeado a la derecha con la barra flotante del asistente IA abajo.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Icono from "./Icono";
import nav from "@/lib/navegacion.json";
import { PENDIENTES, EVENTOS, AHORA } from "@/lib/demo";
import { colorDe, hace } from "@/lib/formato";

const CONTADORES = { pendientes: PENDIENTES.length };

function estaActivo(ruta, href) {
  if (href === "/") return ruta === "/";
  return ruta === href || ruta.startsWith(href + "/");
}

function ItemNav({ item, ruta, alNavegar }) {
  const activo = estaActivo(ruta, item.href);
  const hijoActivo = item.hijos?.some((h) => estaActivo(ruta, h.href));
  const contador = item.insignia ? CONTADORES[item.insignia] : null;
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
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [busq, setBusq] = useState("");
  const [busqAbierta, setBusqAbierta] = useState(false);
  const [notiAbierta, setNotiAbierta] = useState(false);
  const refBusq = useRef(null);

  const resultados = useMemo(() => {
    const t = busq.trim().toLowerCase();
    return (t ? TODAS.filter((x) => x.titulo.toLowerCase().includes(t)) : TODAS).slice(0, 7);
  }, [busq]);

  const avisos = EVENTOS.filter((e) => e.tipo === "error" || (e.tipo === "estado" && !e.datos.vivo)).slice(0, 4);

  useEffect(() => {
    const tecla = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        refBusq.current?.focus();
      }
      if (e.key === "Escape") {
        setBusqAbierta(false);
        setNotiAbierta(false);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  const cerrar = () => setMenuAbierto(false);

  return (
    <div className="marco">
      <aside className={`lateral ${menuAbierto ? "abierto" : ""}`} aria-label="Menú principal">
        <div className="lateral-top">
          <Link href="/" className="logo" id="logo" onClick={cerrar}>
            <span className="logo-marca">
              <Icono nombre="rayo" tam={14} />
            </span>
            HeadQuarters
          </Link>
          <button className="boton-oscuro" aria-label="Menú" onClick={() => setMenuAbierto(false)}>
            <Icono nombre="sidebar" tam={16} />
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
            <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} />
          ))}
        </div>

        <div className="nav-titulo">
          {nav.canales_titulo} <Icono nombre="flecha_der" tam={12} />
        </div>
        <div className="nav-grupo">
          {nav.canales.map((item) => (
            <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} />
          ))}
        </div>

        <div className="nav-titulo">
          {nav.apps_titulo} <Icono nombre="flecha_der" tam={12} />
        </div>
        <div className="nav-grupo">
          {nav.apps.map((item) => (
            <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} />
          ))}
        </div>

        <div className="lateral-pie">
          {nav.final.map((item) => (
            <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} />
          ))}
          <div className="cuenta-lateral" style={{ position: "relative" }}>
            <span className="avatar" style={{ background: colorDe("Samuel") }}>SB</span>
            <span>Samuel</span>
            <button
              id="boton-notificaciones"
              className="campana-lateral"
              aria-label="Notificaciones"
              onClick={() => setNotiAbierta((v) => !v)}
            >
              <Icono nombre="campana" tam={16} />
              {avisos.length ? <span className="punto" /> : null}
            </button>
            {notiAbierta ? (
              <div className="tarjeta aparecer" style={{ position: "fixed", left: 232, bottom: 16, width: 320, color: "var(--texto)", boxShadow: "var(--sombra-flotante)", zIndex: 50 }}>
                <div className="tarjeta-cabeza" style={{ paddingBottom: 10 }}>
                  <h2>Avisos</h2>
                  <button className="boton plano icono" onClick={() => setNotiAbierta(false)}>
                    <Icono nombre="cerrar" tam={15} />
                  </button>
                </div>
                <div className="lista" style={{ borderTop: "1px solid var(--borde)" }}>
                  {avisos.map((e) => (
                    <div key={e.id} className="lista-item">
                      <span className={`insignia ${e.tipo === "error" ? "critico" : "aviso"}`}>{e.tipo === "error" ? "Error" : "Apagado"}</span>
                      <div className="crece">
                        <div className="chico" style={{ whiteSpace: "normal" }}>{e.datos.mensaje || e.datos.detalle}</div>
                        <div className="chico tenue">{e.bot} · {hace(e.ts, AHORA)}</div>
                      </div>
                    </div>
                  ))}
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
          <span className="fuerte">Bots Equipo</span>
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
