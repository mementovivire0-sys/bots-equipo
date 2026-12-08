"use client";

// FUENTES (Shopify: Customers) — tipsters, grupos y traders que seguimos, con su historial.
import Link from "next/link";
import { Racha } from "@/components/Graficos";
import Tabla from "@/components/Tabla";
import { Boton, Insignia, Miniatura, Pagina } from "@/components/ui";
import { FUENTES, AHORA } from "@/lib/demo";
import { dinero, hace, pct } from "@/lib/formato";

export default function Fuentes() {
  const activas = FUENTES.filter((f) => f.estado === "Activa").length;
  return (
    <Pagina
      titulo="Fuentes"
      subtitulo={`${FUENTES.length} fuentes · ${activas} activas`}
      ancho="ancha"
      acciones={
        <>
          <Boton icono="exportar">Exportar</Boton>
          <Boton tipo="primario" icono="mas">Añadir fuente</Boton>
        </>
      }
    >
      <Tabla
        id="tabla-fuentes"
        filas={FUENTES}
        buscarEn={["nombre", "tipo", "estado"]}
        enlace={(f) => `/fuentes/${f.id}`}
        accionesMasivas={["Pausar", "Activar", "Añadir etiqueta"]}
        pestanas={[
          { titulo: "Todas" },
          { titulo: "Apuestas", filtro: (f) => f.area === "apuestas" },
          { titulo: "Trading", filtro: (f) => f.area === "trading" },
          { titulo: "Rentables", filtro: (f) => f.roi > 0.05 },
          { titulo: "Pausadas", filtro: (f) => f.estado !== "Activa" },
        ]}
        columnas={[
          { clave: "nombre", titulo: "Fuente", render: (f) => (
              <Link href={`/fuentes/${f.id}`} className="fila" style={{ gap: 10 }}>
                <Miniatura texto={f.nombre} />
                <span>
                  <div className="fuerte">{f.nombre}</div>
                  <div className="chico suave">{f.tipo}</div>
                </span>
              </Link>
            ) },
          { clave: "estado", titulo: "Estado", render: (f) => <Insignia>{f.estado}</Insignia> },
          { clave: "racha", titulo: "Últimos 10", ordenable: false, render: (f) => <Racha valores={f.racha} /> },
          { clave: "picks", titulo: "Picks", derecha: true },
          { clave: "acierto", titulo: "Acierto", derecha: true, render: (f) => pct(f.acierto) },
          { clave: "roi", titulo: "ROI", derecha: true, render: (f) => <span className={`fuerte ${f.roi >= 0 ? "sube" : "baja"}`}>{pct(f.roi, true)}</span> },
          { clave: "beneficio", titulo: "Beneficio", derecha: true, render: (f) => dinero(f.beneficio) },
          { clave: "ultimo", titulo: "Último pick", render: (f) => <span className="suave">{hace(f.ultimo, AHORA)}</span> },
        ]}
      />
    </Pagina>
  );
}
