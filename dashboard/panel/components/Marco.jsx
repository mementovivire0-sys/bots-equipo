"use client";

// Marco del panel: barra superior negra + menú lateral gris + zona de contenido (igual que el admin de Shopify).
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
        title={`En Shopify: ${item.shopify}`}
      >
        <Icono nombre={item.icono} />
        <span>{item.titulo}</span>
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

// Todas las páginas del menú, para el buscador de arriba.
const TODAS = [...nav.principal, ...nav.canales, ...nav.apps, ...nav.final].flatMap((i) => [
  { titulo: i.titulo, href: i.href, grupo: "Secciones" },
  ...(i.hijos || []).map((h) => ({ titulo: `${i.titulo} › ${h.titulo}`, href: h.href, grupo: "Secciones" })),
]);

function Buscador() {
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  const resultados = useMemo(() => {
    const t = texto.trim().toLowerCase();
    if (!t) return TODAS.slice(0, 6);
    return TODAS.filter((x) => x.titulo.toLowerCase().includes(t)).slice(0, 8);
  }, [texto]);

  useEffect(() => {
    const tecla = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.querySelector("input")?.focus();
      }
      if (e.key === "Escape") setAbierto(false);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  return (
    <div ref={ref} style={{ position: "relative", justifySelf: "center", width: "min(100%, 560px)" }}>
      <label className="buscador" style={{ width: "100%" }}>
        <Icono nombre="buscar" tam={18} />
        <input
          id="buscador-global"
          placeholder="Buscar secciones, fuentes, apuestas…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onFocus={() => setAbierto(true)}
          onBlur={() => setTimeout(() => setAbierto(false), 150)}
        />
        <span className="atajo">Ctrl K</span>
      </label>
      {abierto ? (
        <div className="tarjeta aparecer" style={{ position: "absolute", top: 42, left: 0, right: 0, boxShadow: "var(--sombra-flotante)", color: "var(--texto)" }}>
          <div className="chico suave" style={{ padding: "10px 16px 4px", fontWeight: 650 }}>Ir a</div>
          <div className="lista">
            {resultados.length ? (
              resultados.map((x) => (
                <Link key={x.href} href={x.href} className="lista-item" onClick={() => setAbierto(false)}>
                  <Icono nombre="flecha_der" tam={16} className="tenue" />
                  <span className="crece">{x.titulo}</span>
                  <span className="codigo">{x.href}</span>
                </Link>
              ))
            ) : (
              <div className="lista-item suave">Sin resultados para “{texto}”.</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Notificaciones() {
  const [abierto, setAbierto] = useState(false);
  const avisos = EVENTOS.filter((e) => e.tipo === "error" || (e.tipo === "estado" && !e.datos.vivo)).slice(0, 4);
  return (
    <div style={{ position: "relative" }}>
      <button id="boton-notificaciones" className="icono-barra" aria-label="Notificaciones" onClick={() => setAbierto((v) => !v)}>
        <Icono nombre="campana" />
        {avisos.length ? <span className="punto" /> : null}
      </button>
      {abierto ? (
        <div className="tarjeta aparecer" style={{ position: "absolute", right: 0, top: 42, width: 340, color: "var(--texto)", boxShadow: "var(--sombra-flotante)" }}>
          <div className="tarjeta-cabeza" style={{ paddingBottom: 12 }}>
            <h2>Notificaciones</h2>
            <button className="boton plano icono" aria-label="Cerrar" onClick={() => setAbierto(false)}>
              <Icono nombre="cerrar" tam={16} />
            </button>
          </div>
          <div className="lista" style={{ borderTop: "1px solid var(--borde)" }}>
            {avisos.map((e) => (
              <div key={e.id} className="lista-item">
                <span className={`insignia ${e.tipo === "error" ? "critico" : "aviso"}`}>{e.tipo === "error" ? "Error" : "Apagado"}</span>
                <div className="crece">
                  <div style={{ whiteSpace: "normal" }}>{e.datos.mensaje || e.datos.detalle}</div>
                  <div className="chico suave">
                    {e.bot} · {hace(e.ts, AHORA)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function Marco({ children }) {
  const ruta = usePathname() || "/";
  const [menuAbierto, setMenuAbierto] = useState(false);
  const cerrar = () => setMenuAbierto(false);

  return (
    <>
      <header className="barra">
        <div className="fila">
          <button className="icono-barra solo-movil" aria-label="Abrir menú" onClick={() => setMenuAbierto((v) => !v)}>
            <Icono nombre="menu" />
          </button>
          <Link href="/" className="logo" id="logo">
            <span className="logo-marca">
              <Icono nombre="rayo" tam={16} />
            </span>
            Bots Equipo <small>panel</small>
          </Link>
        </div>
        <Buscador />
        <div className="barra-acciones">
          <Notificaciones />
          <button className="cuenta" id="boton-cuenta">
            <span className="avatar" style={{ background: colorDe("Samuel") }}>SB</span>
            <span className="cuenta-nombre">Samuel</span>
          </button>
        </div>
      </header>

      <div className="cuerpo">
        <nav className={`lateral ${menuAbierto ? "abierto" : ""}`} aria-label="Menú principal">
          <div className="nav-grupo">
            {nav.principal.map((item) => (
              <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} />
            ))}
          </div>

          <div className="nav-titulo">
            {nav.canales_titulo} <Icono nombre="flecha_der" tam={16} />
          </div>
          <div className="nav-grupo">
            {nav.canales.map((item) => (
              <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} />
            ))}
          </div>

          <div className="nav-titulo">
            {nav.apps_titulo} <Icono nombre="flecha_der" tam={16} />
          </div>
          <div className="nav-grupo">
            {nav.apps.map((item) => (
              <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} />
            ))}
          </div>

          <div className="nav-grupo lateral-pie">
            {nav.final.map((item) => (
              <ItemNav key={item.id} item={item} ruta={ruta} alNavegar={cerrar} />
            ))}
          </div>
        </nav>

        <main className="contenido" id="contenido">
          {children}
        </main>
      </div>
    </>
  );
}
