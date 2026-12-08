"use client";

// DIFUSIÓN (Shopify: Marketing) — canales donde publicamos picks y resúmenes, y cómo responden.
import Tabla from "@/components/Tabla";
import { Boton, Insignia, Metricas, Pagina } from "@/components/ui";
import { CAMPANIAS } from "@/lib/demo";
import { fecha, numero, pct } from "@/lib/formato";

export default function Difusion() {
  const alcance = CAMPANIAS.reduce((a, c) => a + c.alcance, 0);
  const clics = CAMPANIAS.reduce((a, c) => a + c.clics, 0);
  return (
    <Pagina titulo="Difusión" subtitulo="Canales y campañas donde compartimos picks, resultados y resúmenes" ancho="ancha"
      acciones={<><Boton href="/difusion/automatizaciones">Automatizaciones</Boton><Boton tipo="primario" icono="mas">Crear campaña</Boton></>}>
      <div className="pila">
        <Metricas
          elementos={[
            { titulo: "Alcance", valor: numero(alcance), cambio: 0.22 },
            { titulo: "Clics", valor: numero(clics), cambio: 0.09 },
            { titulo: "Conversión media", valor: pct(clics ? 0.052 : 0) },
            { titulo: "Campañas activas", valor: CAMPANIAS.filter((c) => c.estado === "Activa").length },
          ]}
        />
        <Tabla
          id="tabla-campanias"
          filas={CAMPANIAS}
          buscarEn={["nombre", "canal", "estado"]}
          accionesMasivas={["Pausar", "Duplicar"]}
          pestanas={[
            { titulo: "Todas" },
            { titulo: "Activas", filtro: (c) => c.estado === "Activa" },
            { titulo: "Programadas", filtro: (c) => c.estado === "Programada" },
            { titulo: "Borradores", filtro: (c) => c.estado === "Borrador" },
          ]}
          columnas={[
            { clave: "nombre", titulo: "Campaña", render: (c) => <span className="fuerte">{c.nombre}</span> },
            { clave: "canal", titulo: "Canal" },
            { clave: "estado", titulo: "Estado", render: (c) => <Insignia tono={c.estado === "Terminada" ? "" : undefined}>{c.estado}</Insignia> },
            { clave: "alcance", titulo: "Alcance", derecha: true, render: (c) => numero(c.alcance) },
            { clave: "clics", titulo: "Clics", derecha: true, render: (c) => numero(c.clics) },
            { clave: "conversion", titulo: "Conversión", derecha: true, render: (c) => (c.conversion ? pct(c.conversion) : "—") },
            { clave: "inicio", titulo: "Inicio", render: (c) => <span className="suave">{c.inicio ? fecha(c.inicio, false) : "—"}</span> },
          ]}
        />
      </div>
    </Pagina>
  );
}
