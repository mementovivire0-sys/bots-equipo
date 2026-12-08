"use client";

// APUESTAS Y OPERACIONES — muestra las apuestas y montos del usuario activo ("Mi cuenta") o del equipo ("Todo el equipo").
import Tabla from "@/components/Tabla";
import { Boton, Metricas, Pagina } from "@/components/ui";
import { useSesion } from "@/components/SesionContext";
import { dinero, pct } from "@/lib/formato";
import { COLUMNAS_MOVIMIENTOS } from "@/components/columnas";

export default function Apuestas() {
  const { usuario, alcance, datosVista } = useSesion();
  const lista = datosVista.movimientos;

  return (
    <Pagina
      titulo={alcance === "personal" ? `Mis apuestas y operaciones (${usuario?.nombre})` : "Apuestas y operaciones (Equipo)"}
      subtitulo={
        alcance === "personal"
          ? "Solo aparecen las entradas en las que participaste y el monto exacto que decidiste meter."
          : "Vista consolidada de todo el equipo."
      }
      ancho="ancha"
      acciones={
        <>
          <Boton icono="exportar">Exportar</Boton>
          <Boton tipo="primario" icono="mas">Registrar mi entrada</Boton>
        </>
      }
    >
      <div className="pila">
        <Metricas
          elementos={[
            { titulo: alcance === "personal" ? "Mis entradas" : "Entradas equipo", valor: lista.length },
            { titulo: "Pendientes", valor: datosVista.pendientes.length, extra: <span className="chico suave">esperando resultado</span> },
            { titulo: alcance === "personal" ? "Mi arriesgado" : "Arriesgado equipo", valor: dinero(datosVista.apostado) },
            { titulo: alcance === "personal" ? "Mi ganancia / ROI" : "Ganancia / ROI", valor: `${dinero(datosVista.beneficio, true)} · ${pct(datosVista.roi, true)}` },
          ]}
        />
        <Tabla
          id="tabla-apuestas"
          filas={lista}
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
