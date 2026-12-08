// Columnas compartidas por las tablas de apuestas/operaciones (lista, pendientes, detalle de fuente).
import Link from "next/link";
import { Insignia } from "./ui";
import { dinero, fecha } from "@/lib/formato";

export const COLUMNAS_MOVIMIENTOS = [
  { clave: "numero", titulo: "Nº", render: (m) => <Link href={`/apuestas/${m.numero}`} className="fuerte">{m.id}</Link> },
  { clave: "fecha", titulo: "Fecha", render: (m) => <span className="suave">{fecha(m.fecha)}</span> },
  { clave: "titulo", titulo: "Evento / símbolo", render: (m) => (
      <div>
        <div className="fuerte">{m.titulo}</div>
        <div className="chico suave">{m.tipo} · {m.detalle}</div>
      </div>
    ) },
  { clave: "fuente", titulo: "Fuente" },
  { clave: "veredicto", titulo: "IA", render: (m) => <Insignia>{m.veredicto}</Insignia> },
  { clave: "estado", titulo: "Estado", render: (m) => <Insignia punto={["Pendiente", "Abierta"].includes(m.estado) ? "vacio" : "lleno"}>{m.estado}</Insignia> },
  { clave: "stake", titulo: "Arriesgado", derecha: true, render: (m) => dinero(m.stake) },
  { clave: "resultado", titulo: "Resultado", derecha: true, render: (m) =>
      ["Pendiente", "Abierta"].includes(m.estado) ? <span className="tenue">—</span> : <span className={m.resultado >= 0 ? "sube fuerte" : "baja fuerte"}>{dinero(m.resultado, true)}</span> },
];

