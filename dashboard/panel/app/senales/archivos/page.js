"use client";

// ARCHIVOS (Shopify: Files) — historiales exportados, capturas y datos que usan los bots.
import Tabla from "@/components/Tabla";
import { Boton, Insignia, Pagina } from "@/components/ui";
import { ARCHIVOS } from "@/lib/demo";
import { fecha } from "@/lib/formato";

export default function Archivos() {
  return (
    <Pagina titulo="Archivos" subtitulo="Nunca subas aquí claves, sesiones de Telegram ni contraseñas (AGENTS.md §4)" volver="/senales" ancho="ancha"
      acciones={<Boton tipo="primario" icono="exportar">Subir archivo</Boton>}>
      <Tabla
        id="tabla-archivos"
        filas={ARCHIVOS}
        buscarEn={["nombre", "tipo", "autor"]}
        accionesMasivas={["Descargar", "Eliminar"]}
        pestanas={[{ titulo: "Todos" }, { titulo: "CSV", filtro: (a) => a.tipo === "CSV" }, { titulo: "Imágenes", filtro: (a) => a.tipo === "Imagen" }, { titulo: "Otros", filtro: (a) => !["CSV", "Imagen"].includes(a.tipo) }]}
        columnas={[
          { clave: "nombre", titulo: "Archivo", render: (a) => <span className="fuerte">{a.nombre}</span> },
          { clave: "tipo", titulo: "Tipo", render: (a) => <Insignia>{a.tipo}</Insignia> },
          { clave: "tam", titulo: "Tamaño", derecha: true },
          { clave: "autor", titulo: "Subido por" },
          { clave: "fecha", titulo: "Fecha", render: (a) => <span className="suave">{fecha(a.fecha)}</span> },
        ]}
      />
    </Pagina>
  );
}
