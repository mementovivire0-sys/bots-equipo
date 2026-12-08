"use client";

// DETALLE DE BOT (Shopify: ficha de producto) — descripción, estado, uso de hoy, estrategias y eventos.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import Actividad from "@/components/Actividad";
import { Banner, Boton, Datos, Insignia, Pagina, Progreso, Tarjeta, Vacio } from "@/components/ui";
import { BOTS, ESTRATEGIAS, EVENTOS, AHORA } from "@/lib/demo";
import { dinero, hace, pct } from "@/lib/formato";

export default function DetalleBot() {
  const { id } = useParams();
  const b = BOTS.find((x) => x.id === id);
  const [estado, setEstado] = useState(b?.estado);
  if (!b)
    return (
      <Pagina titulo="Bot no encontrado" volver="/bots">
        <Tarjeta>
          <Vacio titulo="Este bot no existe" texto="Revisa el nombre o vuelve a la lista." accion={<Boton href="/bots">Ver bots</Boton>} />
        </Tarjeta>
      </Pagina>
    );
  const estrategias = ESTRATEGIAS.filter((e) => e.bot === b.id);
  const eventos = EVENTOS.filter((e) => e.bot === b.id);

  return (
    <Pagina
      titulo={b.nombre}
      volver="/bots"
      insignia={<Insignia>{estado}</Insignia>}
      acciones={
        <>
          <Boton icono="copiar">Duplicar</Boton>
          <Boton icono={b.vivo ? "pausa" : "play"}>{b.vivo ? "Pausar" : "Encender"}</Boton>
        </>
      }
    >
      <div className="dos-columnas">
        <div className="pila">
          {!b.vivo && b.estado !== "Archivado" ? (
            <Banner tono="aviso" titulo="Este bot no está mandando señales de vida">
              {b.latido ? `Último evento “estado” ${hace(b.latido, AHORA)}.` : "Todavía no se ha encendido nunca."} Revisa la PC donde corre ({b.pc}).
            </Banner>
          ) : null}
          <Tarjeta titulo="Descripción">
            <p>{b.descripcion}</p>
          </Tarjeta>

          <Tarjeta titulo="Uso de hoy">
            <div className="rejilla-3">
              <div>
                <div className="suave chico">Señales recibidas</div>
                <div className="metrica-valor num">{b.hoy.senales}</div>
              </div>
              <div>
                <div className="suave chico">Aceptadas</div>
                <div className="metrica-valor num">{b.hoy.aceptadas}</div>
                <div className="chico suave">{b.hoy.senales ? pct(b.hoy.aceptadas / b.hoy.senales) : "—"} del total</div>
              </div>
              <div>
                <div className="suave chico">Análisis IA / tope</div>
                <div className="metrica-valor num">{b.hoy.senales}<span className="suave" style={{ fontSize: 14 }}> / {b.hoy.topeIA || "—"}</span></div>
                {b.hoy.topeIA ? <Progreso valor={b.hoy.senales} tope={b.hoy.topeIA} /> : null}
              </div>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Estrategias" accion={<Link href="/bots/estrategias" className="enlace">Gestionar</Link>} sinPadding>
            <div className="lista" style={{ marginTop: 8 }}>
              {estrategias.length ? (
                estrategias.map((e) => (
                  <div key={e.id} className="lista-item">
                    <div className="crece">
                      <div className="fuerte">{e.nombre}</div>
                      <div className="chico suave">{e.condiciones}</div>
                    </div>
                    <span className={`num ${e.roi >= 0 ? "sube" : "baja"}`}>{pct(e.roi, true)}</span>
                    <Insignia>{e.estado}</Insignia>
                  </div>
                ))
              ) : (
                <div className="lista-item suave">Sin estrategias todavía.</div>
              )}
            </div>
          </Tarjeta>

          <Tarjeta titulo="Últimos eventos" sinPadding>
            <div style={{ marginTop: 8 }}>
              {eventos.length ? <Actividad eventos={eventos} /> : <div className="lista-item suave">Este bot aún no ha enviado eventos.</div>}
            </div>
          </Tarjeta>
        </div>

        <div className="pila">
          <Tarjeta titulo="Estado">
            <label className="campo">
              <select id="estado-bot" value={estado} onChange={(e) => setEstado(e.target.value)}>
                <option>Activo</option>
                <option>Borrador</option>
                <option>Archivado</option>
              </select>
            </label>
            <p className="ayuda">Solo cambia aquí en la vista de ejemplo; aún no apaga el bot de verdad.</p>
          </Tarjeta>
          <Tarjeta titulo="Organización">
            <Datos
              filas={[
                ["Área", b.area],
                ["Versión", <span className="codigo">v{b.version}</span>],
                ["Último en tocarlo", b.duenio],
                ["Dónde corre", b.pc],
                ["Carpeta", <span className="codigo">bots/{b.id}/</span>],
              ]}
            />
          </Tarjeta>
          <Tarjeta titulo="Este mes">
            <div className={`metrica-valor num ${b.beneficioMes >= 0 ? "" : "baja"}`}>{dinero(b.beneficioMes)}</div>
            <div className="chico suave">beneficio neto</div>
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  );
}
