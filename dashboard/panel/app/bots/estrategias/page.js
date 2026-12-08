"use client";

// ESTRATEGIAS (Shopify: Collections) — grupos de picks/operaciones definidos por condiciones.
import Tabla from "@/components/Tabla";
import { Boton, Insignia, Pagina } from "@/components/ui";
import { BOTS, ESTRATEGIAS } from "@/lib/demo";
import { pct } from "@/lib/formato";

const nombreBot = (id) => BOTS.find((b) => b.id === id)?.nombre || id;

export default function Estrategias() {
  return (
    <Pagina titulo="Estrategias" subtitulo="Reglas que deciden qué señales entran (como las colecciones automáticas de Shopify)" volver="/bots" ancho="ancha"
      acciones={<Boton tipo="primario" icono="mas">Crear estrategia</Boton>}>
      <Tabla
        id="tabla-estrategias"
        filas={ESTRATEGIAS}
        buscarEn={["nombre", "condiciones"]}
        accionesMasivas={["Activar", "Pausar", "Archivar"]}
        pestanas={[
          { titulo: "Todas" },
          { titulo: "Apuestas", filtro: (e) => e.bot !== "copytrading" },
          { titulo: "Trading", filtro: (e) => e.bot === "copytrading" },
        ]}
        columnas={[
          { clave: "nombre", titulo: "Estrategia", render: (e) => <span className="fuerte">{e.nombre}</span> },
          { clave: "condiciones", titulo: "Condiciones", render: (e) => <span className="suave">{e.condiciones}</span> },
          { clave: "bot", titulo: "Bot", render: (e) => nombreBot(e.bot) },
          { clave: "elementos", titulo: "Picks/ops", derecha: true },
          { clave: "roi", titulo: "ROI", derecha: true, render: (e) => <span className={e.roi >= 0 ? "sube fuerte" : "baja fuerte"}>{pct(e.roi, true)}</span> },
          { clave: "estado", titulo: "Estado", render: (e) => <Insignia>{e.estado}</Insignia> },
        ]}
      />
    </Pagina>
  );
}
