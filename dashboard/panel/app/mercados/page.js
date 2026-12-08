"use client";

// MERCADOS (Shopify: Markets) — deportes y mercados financieros en los que opera el equipo.
import Tabla from "@/components/Tabla";
import { Boton, Insignia, Pagina } from "@/components/ui";
import { MERCADOS_LISTA } from "@/lib/demo";

export default function Mercados() {
  return (
    <Pagina
      titulo="Mercados"
      subtitulo="Deportes y activos donde operan los bots"
      ancho="ancha"
      acciones={<Boton tipo="primario" icono="mas">Crear mercado</Boton>}
    >
      <Tabla
        id="tabla-mercados"
        filas={MERCADOS_LISTA}
        buscarEn={["nombre", "incluye", "bot", "reglas"]}
        accionesMasivas={["Activar", "Pasar a borrador"]}
        pestanas={[
          { titulo: "Todos" },
          { titulo: "Activos", filtro: (m) => m.estado === "Activo" },
          { titulo: "Borradores", filtro: (m) => m.estado === "Borrador" },
        ]}
        columnas={[
          { clave: "nombre", titulo: "Mercado", render: (m) => <span className="fuerte">{m.nombre}</span> },
          { clave: "estado", titulo: "Estado", render: (m) => <Insignia>{m.estado}</Insignia> },
          { clave: "incluye", titulo: "Incluye", render: (m) => <span className="suave">{m.incluye}</span> },
          { clave: "bot", titulo: "Bot" },
          { clave: "reglas", titulo: "Personalizaciones", render: (m) => <span className="chico suave">{m.reglas}</span> },
        ]}
      />
    </Pagina>
  );
}
