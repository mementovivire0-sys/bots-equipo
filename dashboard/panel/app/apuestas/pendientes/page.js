"use client";

// PENDIENTES (Shopify: Drafts / Borradores) — picks apostados sin resultado y operaciones abiertas.
import Tabla from "@/components/Tabla";
import { Banner, Pagina } from "@/components/ui";
import { COLUMNAS_MOVIMIENTOS } from "@/components/columnas";
import { useSesion } from "@/components/SesionContext";
import { dinero } from "@/lib/formato";

export default function Pendientes() {
  const { datosVista } = useSesion();
  const pendientes = datosVista.pendientes;
  const enJuego = pendientes.reduce((a, m) => a + m.stake, 0);
  return (
    <Pagina titulo="Pendientes" subtitulo="Apuestas sin resultado y operaciones todavía abiertas" volver="/apuestas" ancho="ancha">
      <div className="pila">
        <Banner titulo={`${dinero(enJuego)} en juego ahora mismo`}>
          Cuando el bot reciba el resultado (evento “resultado” del contrato) o lo liquides desde Apuestas, cada fila se mueve sola a Ganadas o Perdidas.
        </Banner>
        <Tabla
          id="tabla-pendientes"
          filas={pendientes}
          columnas={COLUMNAS_MOVIMIENTOS.filter((c) => c.clave !== "resultado")}
          buscarEn={["id", "titulo", "fuente"]}
          enlace={(m) => `/apuestas/${m.numero}`}
          accionesMasivas={["Marcar ganada", "Marcar perdida", "Marcar nula"]}
          pestanas={[
            { titulo: "Todas" },
            { titulo: "Apuestas", filtro: (m) => m.tipo === "Apuesta" },
            { titulo: "Operaciones abiertas", filtro: (m) => m.tipo === "Operación" },
          ]}
        />
      </div>
    </Pagina>
  );
}
