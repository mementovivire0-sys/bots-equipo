"use client";

// EN VIVO (Shopify: Live View) — lo que está pasando ahora: bots encendidos, dinero en juego y eventos al momento.
import Actividad from "@/components/Actividad";
import { Insignia, Metricas, Pagina, Tarjeta } from "@/components/ui";
import { BOTS, EVENTOS, PENDIENTES, AHORA } from "@/lib/demo";
import { dinero, hace } from "@/lib/formato";

export default function EnVivo() {
  const enJuego = PENDIENTES.reduce((a, m) => a + m.stake, 0);
  return (
    <Pagina
      titulo="En vivo"
      volver="/analitica"
      ancho="ancha"
      insignia={
        <span className="insignia exito">
          <span className="latido" style={{ width: 6, height: 6 }} /> En directo
        </span>
      }
      subtitulo="Se actualizará solo cuando el panel lea los eventos reales de los bots"
    >
      <div className="pila">
        <Metricas
          elementos={[
            { titulo: "Bots encendidos", valor: `${BOTS.filter((b) => b.vivo).length} / ${BOTS.filter((b) => b.estado !== "Archivado").length}` },
            { titulo: "En juego ahora", valor: dinero(enJuego) },
            { titulo: "Pendientes", valor: PENDIENTES.length },
            { titulo: "Eventos (últimas 8 h)", valor: EVENTOS.length },
          ]}
        />
        <div className="dos-columnas">
          <Tarjeta titulo="Todos los eventos" accion={<span className="chico suave">orden: más reciente primero</span>} sinPadding>
            <div style={{ marginTop: 8 }}>
              <Actividad eventos={EVENTOS} limite={50} />
            </div>
          </Tarjeta>
          <Tarjeta titulo="Latido de los bots" sinPadding>
            <div className="lista" style={{ marginTop: 8 }}>
              {BOTS.filter((b) => b.estado !== "Archivado").map((b) => (
                <div key={b.id} className="lista-item">
                  {b.vivo ? <span className="latido" /> : <span style={{ width: 8, height: 8, borderRadius: 4, background: "#b5b5b5" }} />}
                  <span className="crece">
                    <div className="fuerte">{b.nombre}</div>
                    <div className="chico suave">{b.latido ? hace(b.latido, AHORA) : "sin datos"}</div>
                  </span>
                  <Insignia>{b.vivo ? "Vivo" : "Caído"}</Insignia>
                </div>
              ))}
            </div>
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  );
}
