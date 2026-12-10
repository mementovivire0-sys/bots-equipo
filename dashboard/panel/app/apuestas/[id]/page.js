"use client";

// DETALLE DE APUESTA / OPERACIÓN (Shopify: detalle de un pedido).
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { lanzarConfeti } from "@/components/Dopamina";
import Icono from "@/components/Icono";
import { Boton, Datos, Insignia, Miniatura, Pagina, Tarjeta, Vacio } from "@/components/ui";
import { useSesion } from "@/components/SesionContext";
import { dinero, fecha, pct, unidades } from "@/lib/formato";
import { sonidoCelebracion } from "@/lib/sonidos";

export default function DetalleApuesta() {
  const { id } = useParams();
  const { usuario, datosVista, marcarResultado } = useSesion();
  const lista = datosVista.movimientos;
  const idDecodificado = decodeURIComponent(String(id || ""));
  const m = lista.find(
    (x) =>
      String(x.numero) === idDecodificado ||
      String(x.dbId) === idDecodificado ||
      String(x.id) === idDecodificado
  );
  const [nota, setNota] = useState("");
  const [notas, setNotas] = useState([]);

  if (!m)
    return (
      <Pagina titulo="No encontrada" volver="/apuestas">
        <Tarjeta>
          <Vacio titulo="Esta apuesta no existe" texto="Puede que el número esté mal o que sea de otro periodo." accion={<Boton href="/apuestas">Volver a la lista</Boton>} />
        </Tarjeta>
      </Pagina>
    );

  const rutaDe = (x) => `/apuestas/${encodeURIComponent(x.numero ?? x.dbId ?? x.id)}`;
  const i = lista.indexOf(m);
  const anterior = i >= 0 ? lista[i + 1] : null;
  const siguiente = i > 0 ? lista[i - 1] : null;
  const abierta = ["Pendiente", "Abierta"].includes(m.estado);
  const puedeLiquidar = abierta && (m.esReal ? m.usuarioId === usuario?.id : m.esPropiaDemo);
  const pasos = [
    { t: "Mensaje recibido de " + m.fuente, h: m.fecha, icono: "telegram" },
    { t: `IA: veredicto ${m.veredicto}${m.ev != null ? ` (EV ${pct(m.ev, true)})` : ""}`, h: m.fecha, icono: "ia" },
    { t: `${m.tipo === "Apuesta" ? "Apostado" : "Orden enviada"} en ${m.casa}`, h: m.fecha, icono: "check" },
    ...(abierta ? [] : [{ t: `Resultado: ${m.estado} (${dinero(m.resultado, true)})`, h: m.fecha, icono: m.resultado >= 0 ? "sube" : "baja" }]),
  ];

  return (
    <Pagina
      titulo={m.id}
      volver="/apuestas"
      insignia={
        <span className="fila">
          <Insignia punto={abierta ? "vacio" : "lleno"}>{m.estado}</Insignia>
          <Insignia tono={m.tipo === "Apuesta" ? "" : "info"}>{m.tipo}</Insignia>
        </span>
      }
      subtitulo={`${fecha(m.fecha)} · desde ${m.fuente}`}
      acciones={
        <>
          <Boton href="/apuestas">Todas las apuestas</Boton>
          {anterior ? <Boton icono="flecha_izq" href={rutaDe(anterior)} aria-label="Anterior" /> : null}
          {siguiente ? <Boton icono="flecha_der" href={rutaDe(siguiente)} aria-label="Siguiente" /> : null}
        </>
      }
    >
      <div className="dos-columnas">
        <div className="pila">
          <Tarjeta titulo={abierta ? "Esperando resultado" : m.resultado >= 0 ? "Ganada" : "Cerrada"} accion={<Insignia>{m.estado}</Insignia>}>
            <div className="fila" style={{ gap: 12, alignItems: "flex-start" }}>
              <Miniatura texto={m.titulo} grande />
              <div className="crece" style={{ flex: 1 }}>
                <div className="fuerte">{m.titulo}</div>
                <div className="suave">{m.detalle}</div>
                <div className="chico tenue">{m.deporte || "Trading"} · {m.casa}</div>
              </div>
              <div className="derecha num">
                <div className="fuerte">{m.cuota ? "@" + m.cuota : "—"}</div>
                <div className="suave chico">{m.stakeU ? unidades(m.stakeU) : dinero(m.stake)}</div>
              </div>
            </div>
            {puedeLiquidar ? (
              <div className="fila" style={{ marginTop: 16, justifyContent: "flex-end", gap: 8 }}>
                <Boton onClick={() => marcarResultado(m, "Nula")}>Marcar nula</Boton>
                <Boton onClick={() => marcarResultado(m, m.tipo === "Operación" ? "Cerrada en pérdida" : "Perdida")}>Marcar perdida</Boton>
                <Boton
                  tipo="primario"
                  onClick={async () => {
                    const r = await marcarResultado(m, m.tipo === "Operación" ? "Cerrada en ganancia" : "Ganada");
                    if (r?.ok !== false) {
                      sonidoCelebracion();
                      lanzarConfeti();
                    }
                  }}
                >
                  Marcar ganada
                </Boton>
              </div>
            ) : null}
          </Tarjeta>

          <Tarjeta titulo="Resumen de dinero">
            <Datos
              filas={[
                ["Arriesgado", dinero(m.stake)],
                ["Cuota tomada", m.cuota ?? "—"],
                ["Ganancia posible", m.cuota ? dinero(m.stake * (m.cuota - 1)) : "—"],
                ["Resultado", abierta ? "—" : <span className={`fuerte ${m.resultado >= 0 ? "sube" : "baja"}`}>{dinero(m.resultado, true)}</span>],
              ]}
            />
          </Tarjeta>

          {m.tipo === "Apuesta" && (m.cuotaJusta != null || m.ev != null) ? (
            <Tarjeta titulo="Análisis de la IA" accion={<Insignia>{m.veredicto}</Insignia>}>
              <Datos
                filas={[
                  ["Cuota justa (sin margen de la casa)", m.cuotaJusta ?? "—"],
                  ["Valor esperado (EV)", m.ev != null ? <span className={m.ev >= 0 ? "sube" : "baja"}>{pct(m.ev, true)}</span> : "—"],
                  ["Stake sugerido (Kelly fraccional)", m.stakeU != null ? unidades(m.stakeU) : dinero(m.stake)],
                ]}
              />
              {m.ev != null ? (
                <p className="suave" style={{ marginTop: 12 }}>
                  {m.ev >= 0
                    ? "La cuota ofrecida está por encima de la probabilidad real estimada: a la larga, este tipo de apuesta debería dar ganancia."
                    : "La cuota ofrecida está por debajo de lo que vale: a la larga, este tipo de apuesta pierde dinero."}
                </p>
              ) : null}
            </Tarjeta>
          ) : null}

          <Tarjeta titulo="Cronología">
            <div className="pila" style={{ gap: 0 }}>
              {pasos.map((p, k) => (
                <div key={k} className="fila" style={{ alignItems: "flex-start", gap: 12, paddingBottom: 14, position: "relative" }}>
                  <span className="miniatura" style={{ width: 28, height: 28, zIndex: 1 }}>
                    <Icono nombre={p.icono} tam={14} />
                  </span>
                  {k < pasos.length - 1 ? <span style={{ position: "absolute", left: 13.5, top: 28, bottom: 0, width: 1, background: "var(--borde)" }} /> : null}
                  <div style={{ flex: 1 }}>
                    <div>{p.t}</div>
                    <div className="chico tenue">{fecha(p.h)}</div>
                  </div>
                </div>
              ))}
              {notas.map((n, k) => (
                <div key={"n" + k} className="fila" style={{ gap: 12, paddingBottom: 14 }}>
                  <span className="miniatura" style={{ width: 28, height: 28 }}>
                    <Icono nombre="usuario" tam={14} />
                  </span>
                  <div className="burbuja" style={{ flex: 1 }}>{n}</div>
                </div>
              ))}
            </div>
            <form
              className="fila"
              onSubmit={(e) => {
                e.preventDefault();
                if (nota.trim()) setNotas([...notas, nota.trim()]);
                setNota("");
              }}
            >
              <label className="campo">
                <input id="nueva-nota" placeholder="Deja un comentario para el equipo…" value={nota} onChange={(e) => setNota(e.target.value)} />
              </label>
              <Boton tipo="primario" type="submit">Publicar</Boton>
            </form>
          </Tarjeta>
        </div>

        <div className="pila">
          <Tarjeta titulo="Fuente">
            <div className="pila" style={{ gap: 6 }}>
              <span className="fuerte">{m.fuente || "Manual"}</span>
              <Link href="/apuestas" className="enlace chico">Ver historial de apuestas →</Link>
            </div>
          </Tarjeta>
          <Tarjeta titulo="Casa / exchange">
            <div className="pila" style={{ gap: 6 }}>
              <span className="fuerte">{m.casa || "—"}</span>
              <span className="suave">Bot: {m.bot === "copytrading" ? "Copytrading" : "Analista de apuestas"}</span>
            </div>
          </Tarjeta>
          <Tarjeta titulo="Etiquetas">
            <div className="fila envolver">
              <Insignia>{m.tipo}</Insignia>
              {m.deporte ? <Insignia>{m.deporte}</Insignia> : null}
              <Insignia>{m.veredicto}</Insignia>
            </div>
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  );
}
