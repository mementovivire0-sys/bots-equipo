"use client";

// Lista de eventos del contrato v1 (lo que los bots le cuentan al panel).
import Link from "next/link";
import Icono from "./Icono";
import { Insignia } from "./ui";
import { AHORA } from "@/lib/demo";
import { dinero, hace, pct } from "@/lib/formato";

const NOMBRES_BOT = { analista_apuestas: "Analista", copytrading: "Copytrading", dashboard: "Panel", otro: "Otro" };

export function describir(e) {
  const d = e.datos;
  switch (e.tipo) {
    case "pick":
      return { icono: "senales", tono: "", titulo: `${d.evento} @${d.cuota}`, sub: `${d.fuente || "Fuente"} · veredicto ${d.veredicto}${d.ev != null ? " · EV " + pct(d.ev, true) : ""}`, insignia: d.veredicto };
    case "resultado":
      return { icono: d.ganado ? "check" : "cerrar", titulo: d.ganado ? "Pick ganado" : "Pick perdido", sub: d.beneficio != null ? dinero(d.beneficio, true) : d.pick_id, insignia: d.ganado ? "Ganada" : "Perdida" };
    case "operacion":
      return { icono: "analitica", titulo: `${d.lado === "compra" ? "Compra" : "Venta"} ${d.simbolo} · ${d.lote} lotes`, sub: d.fuente ? `Copiado de ${d.fuente}` : "", insignia: "Abierta" };
    case "estado":
      return { icono: "bots", titulo: d.vivo ? "Bot encendido" : "Bot apagado", sub: d.detalle || "", insignia: d.vivo ? "Vivo" : "Caído" };
    case "error":
      return { icono: "alerta", titulo: "Error", sub: d.mensaje, insignia: "Error" };
    default:
      return { icono: "info", titulo: "Resumen", sub: d.texto, insignia: null };
  }
}

export default function Actividad({ eventos, limite = 8 }) {
  return (
    <div className="lista">
      {eventos.slice(0, limite).map((e) => {
        const x = describir(e);
        return (
          <div key={e.id} className="lista-item">
            <span className="miniatura">
              <Icono nombre={x.icono} tam={18} />
            </span>
            <div className="crece">
              <div className="fuerte" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{x.titulo}</div>
              <div className="chico suave" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                {NOMBRES_BOT[e.bot]} v{e.version_bot} · {x.sub}
              </div>
            </div>
            <div className="pila derecha" style={{ gap: 4, alignItems: "flex-end" }}>
              {x.insignia ? <Insignia>{x.insignia}</Insignia> : null}
              <span className="chico tenue">{hace(e.ts, AHORA)}</span>
            </div>
          </div>
        );
      })}
      <Link href="/analitica/en-vivo" className="lista-item enlace" style={{ justifyContent: "center" }}>
        Ver toda la actividad
      </Link>
    </div>
  );
}
