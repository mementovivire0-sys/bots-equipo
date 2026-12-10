"use client";

// PENDIENTES (Shopify: Drafts / Borradores) — picks apostados sin resultado y operaciones abiertas.
import { lanzarConfeti } from "@/components/Dopamina";
import Tabla from "@/components/Tabla";
import { Banner, Pagina } from "@/components/ui";
import { COLUMNAS_MOVIMIENTOS } from "@/components/columnas";
import { useSesion } from "@/components/SesionContext";
import { dinero } from "@/lib/formato";
import { sonidoCelebracion } from "@/lib/sonidos";

export default function Pendientes() {
  const { usuario, datosVista, marcarResultado } = useSesion();
  const pendientes = datosVista.pendientes;
  const enJuego = pendientes.reduce((a, m) => a + m.stake, 0);

  const liquidarGanada = async (m) => {
    const r = await marcarResultado(m, m.tipo === "Operación" ? "Cerrada en ganancia" : "Ganada");
    if (r?.ok !== false) {
      sonidoCelebracion();
      lanzarConfeti();
    }
  };

  const columnas = [
    ...COLUMNAS_MOVIMIENTOS.filter((c) => c.clave !== "resultado"),
    {
      clave: "resultado",
      titulo: "Liquidar",
      derecha: true,
      ordenable: false,
      render: (m) => {
        const puedeLiquidar = m.esReal ? m.usuarioId === usuario?.id : m.esPropiaDemo;
        if (!puedeLiquidar) return <span className="tenue chico">Solo lectura</span>;
        return (
          <div className="fila" style={{ justifyContent: "flex-end", gap: 4 }}>
            <button
              type="button"
              className="boton"
              style={{ height: 24, padding: "0 8px", fontSize: 11, color: "var(--sube)" }}
              onClick={() => liquidarGanada(m)}
            >
              ✓ Ganada
            </button>
            <button
              type="button"
              className="boton"
              style={{ height: 24, padding: "0 8px", fontSize: 11, color: "var(--baja)" }}
              onClick={() => marcarResultado(m, m.tipo === "Operación" ? "Cerrada en pérdida" : "Perdida")}
            >
              ✕ Perdida
            </button>
            <button
              type="button"
              className="boton"
              style={{ height: 24, padding: "0 8px", fontSize: 11 }}
              onClick={() => marcarResultado(m, "Nula")}
            >
              Nula
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <Pagina titulo="Pendientes" subtitulo="Apuestas sin resultado y operaciones todavía abiertas" volver="/apuestas" ancho="ancha">
      <div className="pila">
        <Banner titulo={`${dinero(enJuego)} en juego ahora mismo`}>
          Liquida cada jugada con un clic desde aquí o espera a que el bot reciba el resultado para moverla a Ganadas, Perdidas o Nula.
        </Banner>
        <Tabla
          id="tabla-pendientes"
          filas={pendientes}
          columnas={columnas}
          buscarEn={["id", "titulo", "fuente"]}
          enlace={(m) => `/apuestas/${encodeURIComponent(m.numero ?? m.dbId ?? m.id)}`}
          accionesMasivas={[]}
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
