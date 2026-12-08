"use client";

// BOTS (Shopify: Products) — catálogo de bots del equipo con su estado, versión y dueño.
import Link from "next/link";
import Tabla from "@/components/Tabla";
import { Boton, Insignia, Miniatura, Pagina } from "@/components/ui";
import { BOTS, AHORA } from "@/lib/demo";
import { dinero, hace } from "@/lib/formato";

export default function Bots() {
  return (
    <Pagina
      titulo="Bots"
      ancho="ancha"
      acciones={
        <>
          <Boton icono="exportar">Exportar</Boton>
          <Boton tipo="primario" icono="mas">Añadir bot</Boton>
        </>
      }
    >
      <Tabla
        id="tabla-bots"
        filas={BOTS}
        buscarEn={["nombre", "duenio", "area"]}
        enlace={(b) => `/bots/${b.id}`}
        accionesMasivas={["Encender", "Apagar", "Archivar"]}
        pestanas={[
          { titulo: "Todos" },
          { titulo: "Activos", filtro: (b) => b.estado === "Activo" },
          { titulo: "Borradores", filtro: (b) => b.estado === "Borrador" },
          { titulo: "Archivados", filtro: (b) => b.estado === "Archivado" },
        ]}
        columnas={[
          { clave: "nombre", titulo: "Bot", render: (b) => (
              <Link href={`/bots/${b.id}`} className="fila" style={{ gap: 12 }}>
                <Miniatura texto={b.nombre} />
                <span className="fuerte">{b.nombre}</span>
              </Link>
            ) },
          { clave: "estado", titulo: "Estado", render: (b) => <Insignia>{b.estado}</Insignia> },
          { clave: "vivo", titulo: "Señal de vida", render: (b) =>
              b.estado === "Archivado" ? <span className="tenue">—</span> : (
                <span className="fila">
                  {b.vivo ? <span className="latido" /> : <span style={{ width: 8, height: 8, borderRadius: 4, background: "#b5b5b5" }} />}
                  <span className={b.vivo ? "" : "suave"}>{b.latido ? hace(b.latido, AHORA) : "nunca"}</span>
                </span>
              ) },
          { clave: "area", titulo: "Área" },
          { clave: "version", titulo: "Versión", render: (b) => <span className="codigo">v{b.version}</span> },
          { clave: "duenio", titulo: "Último en tocarlo" },
          { clave: "estrategias", titulo: "Estrategias", derecha: true },
          { clave: "beneficioMes", titulo: "Beneficio (mes)", derecha: true, render: (b) => <span className={b.beneficioMes >= 0 ? "" : "baja"}>{dinero(b.beneficioMes)}</span> },
        ]}
      />
    </Pagina>
  );
}
