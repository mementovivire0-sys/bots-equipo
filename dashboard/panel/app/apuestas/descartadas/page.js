"use client";

// DESCARTADAS (Shopify: Abandoned checkouts) — señales que llegaron pero no se apostaron, y por qué.
import Tabla from "@/components/Tabla";
import { Insignia, Metricas, Pagina } from "@/components/ui";
import { DESCARTADAS } from "@/lib/demo";
import { fecha, pct } from "@/lib/formato";

export default function Descartadas() {
  const motivos = DESCARTADAS.reduce((a, d) => ({ ...a, [d.motivo]: (a[d.motivo] || 0) + 1 }), {});
  const principal = Object.entries(motivos).sort((a, b) => b[1] - a[1])[0];
  return (
    <Pagina titulo="Señales descartadas" subtitulo="Lo que llegó pero no se apostó. Sirve para ver si los filtros son demasiado estrictos." volver="/apuestas" ancho="ancha">
      <div className="pila">
        <Metricas
          elementos={[
            { titulo: "Descartadas", valor: DESCARTADAS.length },
            { titulo: "Recuperables", valor: DESCARTADAS.filter((d) => d.recuperable).length, ayuda: "Aún se pueden apostar a buena cuota" },
            { titulo: "Motivo principal", valor: <span style={{ fontSize: 15 }}>{principal[0]}</span> },
            { titulo: "EV medio", valor: pct(DESCARTADAS.reduce((a, d) => a + d.ev, 0) / DESCARTADAS.length, true) },
          ]}
        />
        <Tabla
          id="tabla-descartadas"
          filas={DESCARTADAS}
          buscarEn={["id", "titulo", "fuente", "motivo"]}
          accionesMasivas={["Recuperar y apostar", "Ignorar"]}
          columnas={[
            { clave: "id", titulo: "Señal", render: (d) => <span className="fuerte">{d.id}</span> },
            { clave: "fecha", titulo: "Fecha", render: (d) => <span className="suave">{fecha(d.fecha)}</span> },
            { clave: "titulo", titulo: "Evento / símbolo" },
            { clave: "fuente", titulo: "Fuente" },
            { clave: "motivo", titulo: "Motivo", render: (d) => <Insignia tono={d.motivo.includes("Tope") ? "aviso" : ""}>{d.motivo}</Insignia> },
            { clave: "cuota", titulo: "Cuota", derecha: true },
            { clave: "ev", titulo: "EV", derecha: true, render: (d) => <span className={d.ev >= 0 ? "sube" : "baja"}>{pct(d.ev, true)}</span> },
            { clave: "recuperable", titulo: "Recuperable", render: (d) => (d.recuperable ? <Insignia tono="exito">Sí</Insignia> : <span className="tenue">No</span>) },
          ]}
          pestanas={[
            { titulo: "Todas" },
            { titulo: "Recuperables", filtro: (d) => d.recuperable },
            { titulo: "Por topes", filtro: (d) => d.motivo.includes("Tope") },
            { titulo: "No entendidas", filtro: (d) => d.motivo.includes("entendido") },
          ]}
        />
      </div>
    </Pagina>
  );
}
