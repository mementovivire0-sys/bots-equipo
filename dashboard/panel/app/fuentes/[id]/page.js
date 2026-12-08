"use client";

// DETALLE DE FUENTE (Shopify: ficha de cliente) — historial, métricas y notas de un tipster/trader.
import { useParams } from "next/navigation";
import { MiniLinea, Racha } from "@/components/Graficos";
import Tabla from "@/components/Tabla";
import { COLUMNAS_MOVIMIENTOS } from "@/components/columnas";
import { Banner, Boton, Datos, Insignia, Miniatura, Pagina, Tarjeta, Vacio } from "@/components/ui";
import { FUENTES, MOVIMIENTOS, AHORA } from "@/lib/demo";
import { dinero, hace, pct } from "@/lib/formato";

export default function DetalleFuente() {
  const { id } = useParams();
  const f = FUENTES.find((x) => x.id === id);
  if (!f)
    return (
      <Pagina titulo="Fuente no encontrada" volver="/fuentes">
        <Tarjeta>
          <Vacio titulo="Esta fuente no existe" texto="Vuelve a la lista de fuentes." accion={<Boton href="/fuentes">Ver fuentes</Boton>} />
        </Tarjeta>
      </Pagina>
    );
  const movs = MOVIMIENTOS.filter((m) => m.fuenteId === f.id);
  let acum = 0;
  const curva = [0, ...movs.slice().reverse().map((m) => (acum += m.resultado))];

  return (
    <Pagina
      titulo={f.nombre}
      volver="/fuentes"
      insignia={<Insignia>{f.estado}</Insignia>}
      subtitulo={`${f.tipo} · último pick ${hace(f.ultimo, AHORA)}`}
      acciones={
        <>
          <Boton icono={f.estado === "Activa" ? "pausa" : "play"}>{f.estado === "Activa" ? "Pausar" : "Activar"}</Boton>
          <Boton icono="puntos" aria-label="Más acciones" />
        </>
      }
    >
      <div className="dos-columnas">
        <div className="pila">
          <section className="metricas" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            <div className="metrica">
              <span className="metrica-titulo chico">Beneficio total</span>
              <span className="metrica-valor num">{dinero(f.beneficio)}</span>
            </div>
            <div className="metrica">
              <span className="metrica-titulo chico">ROI</span>
              <span className={`metrica-valor num ${f.roi >= 0 ? "sube" : "baja"}`}>{pct(f.roi, true)}</span>
            </div>
            <div className="metrica">
              <span className="metrica-titulo chico">Acierto</span>
              <span className="metrica-valor num">{pct(f.acierto)}</span>
            </div>
          </section>
          {f.nota ? <Banner tono="aviso">{f.nota}</Banner> : null}
          <Tarjeta titulo="Evolución reciente" accion={<Racha valores={f.racha} />}>
            {curva.length > 2 ? <MiniLinea valores={curva} ancho={600} alto={90} /> : <p className="suave">Aún no hay suficientes movimientos en el periodo.</p>}
          </Tarjeta>
          {movs.length ? (
            <Tabla
              id="tabla-fuente-movimientos"
              filas={movs}
              columnas={COLUMNAS_MOVIMIENTOS.filter((c) => !["fuente", "tipo"].includes(c.clave))}
              buscarEn={["titulo", "detalle"]}
              enlace={(m) => `/apuestas/${m.numero}`}
              porPagina={8}
              pestanas={[{ titulo: "Últimos movimientos" }]}
            />
          ) : (
            <Tarjeta>
              <Vacio titulo="Sin movimientos" texto="Esta fuente no tiene apuestas ni operaciones en el periodo." />
            </Tarjeta>
          )}
        </div>

        <div className="pila">
          <Tarjeta titulo="Fuente">
            <div className="fila" style={{ gap: 12, marginBottom: 12 }}>
              <Miniatura texto={f.nombre} grande />
              <div>
                <div className="fuerte">{f.nombre}</div>
                <div className="suave chico">{f.tipo}</div>
              </div>
            </div>
            <Datos
              filas={[
                ["Área", f.area === "apuestas" ? "Apuestas" : "Trading"],
                ["Picks totales", f.picks],
                ["Canal", f.tipo.includes("Telegram") || f.tipo.includes("Canal") ? "Telegram" : "Exchange"],
                ["Peso en la IA", f.roi < 0 ? "50 %" : "100 %"],
              ]}
            />
          </Tarjeta>
          <Tarjeta titulo="Etiquetas">
            <div className="fila envolver">
              {f.etiquetas.map((e) => (
                <Insignia key={e} tono={e === "Top" ? "exito" : e === "Vigilar" ? "aviso" : ""}>{e}</Insignia>
              ))}
            </div>
          </Tarjeta>
          <Tarjeta titulo="Notas">
            <p className="suave">{f.nota || "Sin notas. Aquí el equipo puede apuntar por qué sigue o deja esta fuente."}</p>
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  );
}
