// Piezas reutilizables (equivalentes a los componentes de Polaris). Sin estado: sirven en cualquier página.
import Link from "next/link";
import Icono from "./Icono";
import { colorDe, iniciales } from "@/lib/formato";

export function Pagina({ titulo, subtitulo, volver, acciones, ancho, children, insignia }) {
  return (
    <div className={`pagina aparecer ${ancho || ""}`}>
      <div className="cabecera">
        <div>
          <div className="cabecera-titulo">
            {volver ? (
              <Link href={volver} className="volver" aria-label="Volver">
                <Icono nombre="volver" tam={18} />
              </Link>
            ) : null}
            <h1>{titulo}</h1>
            {insignia}
          </div>
          {subtitulo ? <p className="cabecera-sub">{subtitulo}</p> : null}
        </div>
        {acciones ? <div className="cabecera-acciones">{acciones}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function Tarjeta({ titulo, accion, children, pie, sinPadding, style, id, className = "" }) {
  return (
    <section className={`tarjeta ${className}`.trim()} style={style} id={id}>
      {titulo ? (
        <div className="tarjeta-cabeza">
          <h2>{titulo}</h2>
          {accion}
        </div>
      ) : null}
      {sinPadding ? children : <div className="tarjeta-cuerpo">{children}</div>}
      {pie ? <div className="tarjeta-pie">{pie}</div> : null}
    </section>
  );
}

export function Boton({ children, tipo, tam, icono, href, id, onClick, type, className = "", ...resto }) {
  const clase = `boton ${tipo || ""} ${tam === "sm" ? "sm" : ""} ${!children ? "icono" : ""} ${className}`.trim();
  const tamIcono = tam === "sm" ? 14 : 16;
  const dentro = (
    <>
      {icono ? <Icono nombre={icono} tam={tamIcono} /> : null}
      {children}
    </>
  );
  if (href)
    return (
      <Link href={href} className={clase} id={id} onClick={onClick} {...resto}>
        {dentro}
      </Link>
    );
  return (
    <button type={type || "button"} className={clase} id={id} onClick={onClick} {...resto}>
      {dentro}
    </button>
  );
}

// Tono según el texto del estado: así todas las tablas pintan igual "Ganada", "Activa", etc.
const TONOS = {
  exito: ["Ganada", "Activa", "Activo", "Conectada", "Cerrada en ganancia", "BUENA", "Clave configurada", "Sesión activa", "Vivo"],
  critico: ["Perdida", "Cerrada en pérdida", "MALA", "Error", "Desconectada", "Falta clave", "Caído"],
  atencion: ["Pendiente", "Abierta", "En prueba", "Programada", "Programado", "REGULAR", "En revisión", "En espera"],
  info: ["Borrador", "Nula"],
};
export function tonoDe(texto) {
  for (const [tono, lista] of Object.entries(TONOS)) if (lista.includes(texto)) return tono;
  return "";
}

export function Insignia({ children, tono, punto }) {
  const t = tono ?? tonoDe(children);
  return (
    <span className={`insignia ${t}`}>
      {punto ? <span className={`bolita ${punto === "lleno" ? "llena" : ""}`} /> : null}
      {children}
    </span>
  );
}

export function Miniatura({ texto, grande }) {
  return (
    <span className={`miniatura ${grande ? "grande" : ""}`} style={{ background: colorDe(texto), color: "#fff", borderColor: "transparent" }}>
      {iniciales(texto)}
    </span>
  );
}

export function Cambio({ valor }) {
  if (valor === null || valor === undefined) return null;
  const sube = valor >= 0;
  return (
    <span className={`metrica-cambio ${sube ? "sube" : "baja"}`}>
      <Icono nombre={sube ? "sube" : "baja"} tam={14} />
      {Math.abs(Math.round(valor * 100))} %
    </span>
  );
}

export function Metricas({ elementos }) {
  return (
    <div className="metricas">
      {elementos.map((m) => (
        <div className="metrica" key={m.titulo} title={m.ayuda}>
          <span className="metrica-titulo chico">{m.titulo}</span>
          <span className="metrica-valor num">
            {m.valor} <Cambio valor={m.cambio} />
          </span>
          {m.extra ? <div>{m.extra}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Progreso({ valor, tope, color }) {
  const p = Math.min(100, tope ? (valor / tope) * 100 : 0);
  const c = color || (p >= 100 ? "rojo" : p >= 75 ? "ambar" : "verde");
  return (
    <div className={`progreso ${c}`} role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${p}%` }} />
    </div>
  );
}

export function Banner({ tono = "info", titulo, children, accion }) {
  return (
    <div className={`banner ${tono}`}>
      <Icono nombre={tono === "critico" || tono === "aviso" ? "alerta" : "info"} />
      <div className="crece">
        {titulo ? <div className="fuerte">{titulo}</div> : null}
        {children ? <p>{children}</p> : null}
      </div>
      {accion}
    </div>
  );
}

export function Vacio({ titulo, texto, accion, icono = "info" }) {
  return (
    <div className="vacio">
      <span className="miniatura grande">
        <Icono nombre={icono} />
      </span>
      <h3>{titulo}</h3>
      <p>{texto}</p>
      {accion}
    </div>
  );
}

// Lista de "clave: valor" para las columnas laterales.
export function Datos({ filas }) {
  return (
    <div className="pila" style={{ gap: 4 }}>
      {filas.map(([k, v]) => (
        <div key={k} className="fila entre datos-fila" style={{ alignItems: "flex-start" }}>
          <span className="suave">{k}</span>
          <span className="derecha num">{v}</span>
        </div>
      ))}
    </div>
  );
}
