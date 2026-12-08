"use client";

// APUESTAS Y OPERACIONES (Shopify: Orders) — cada pick apostado y cada operación copiada.
import Tabla from "@/components/Tabla";
import { Boton, Insignia, Metricas, Pagina } from "@/components/ui";
import { MOVIMIENTOS, RESUMEN } from "@/lib/demo";
import { dinero, pct } from "@/lib/formato";
import { COLUMNAS_MOVIMIENTOS } from "@/components/columnas";

export default function Apuestas() {
  const hoy = MOVIMIENTOS.filter((m) => new Date(m.fecha) > new Date(Date.parse(MOVIMIENTOS[0].fecha) - 86400e3));
  return (
    <Pagina
      titulo="Apuestas y operaciones"
      ancho="ancha"
      acciones={
        <>
          <Boton icono="exportar">Exportar</Boton>
          <Boton tipo="primario" icono="mas">Registrar manual</Boton>
        </>
      }
    >
      <div className="pila">
        <Metricas
          elementos={[
            { titulo: "Hoy", valor: hoy.length, extra: <span className="chico suave">movimientos</span> },
            { titulo: "Pendientes", valor: RESUMEN.pendientes, extra: <span className="chico suave">esperando resultado</span> },
            { titulo: "Arriesgado (cerradas)", valor: dinero(RESUMEN.apostado) },
            { titulo: "ROI", valor: pct(RESUMEN.roi), cambio: 0.04 },
          ]}
        />
        <Tabla
          id="tabla-apuestas"
          filas={MOVIMIENTOS}
          columnas={COLUMNAS_MOVIMIENTOS}
          buscarEn={["id", "titulo", "fuente", "detalle", "casa", "estado"]}
          enlace={(m) => `/apuestas/${m.numero}`}
          accionesMasivas={["Marcar resultado", "Exportar", "Archivar"]}
          pestanas={[
            { titulo: "Todas" },
            { titulo: "Apuestas", filtro: (m) => m.tipo === "Apuesta" },
            { titulo: "Operaciones", filtro: (m) => m.tipo === "Operación" },
            { titulo: "Pendientes", filtro: (m) => ["Pendiente", "Abierta"].includes(m.estado) },
            { titulo: "Ganadas", filtro: (m) => m.resultado > 0 },
            { titulo: "Perdidas", filtro: (m) => m.resultado < 0 },
          ]}
        />
      </div>
    </Pagina>
  );
}
