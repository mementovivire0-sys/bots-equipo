"use client";

// SEÑALES (Shopify: Content) — bandeja de mensajes que llegan de las fuentes y qué hizo la IA con cada uno.
import Link from "next/link";
import { useState } from "react";
import Icono from "@/components/Icono";
import { Boton, Datos, Insignia, Miniatura, Pagina, Tarjeta } from "@/components/ui";
import { MENSAJES, AHORA } from "@/lib/demo";
import { hace, pct } from "@/lib/formato";

const FILTROS = ["Todas", "BUENA", "REGULAR", "MALA", "—"];

export default function Senales() {
  const [filtro, setFiltro] = useState("Todas");
  const lista = MENSAJES.filter((m) => filtro === "Todas" || m.resultado === filtro);
  const [elegido, setElegido] = useState(MENSAJES[0].id);
  const m = MENSAJES.find((x) => x.id === elegido) || lista[0];
  const numero = m?.accion.match(/#(\d+)/)?.[1];

  return (
    <Pagina titulo="Señales" subtitulo="Mensajes recibidos de grupos y canales, con el veredicto de la IA" ancho="ancha"
      acciones={<><Boton href="/senales/plantillas">Plantillas</Boton><Boton icono="mas" tipo="primario">Probar un mensaje</Boton></>}>
      <div className="dos-columnas" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr)" }}>
        <section className="tarjeta">
          <div className="pestanas">
            {FILTROS.map((f) => (
              <button key={f} className={`pestana ${f === filtro ? "activa" : ""}`} onClick={() => setFiltro(f)}>
                {f === "—" ? "Sin pick" : f === "Todas" ? f : f.charAt(0) + f.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
          <div className="lista">
            {lista.map((x) => (
              <button
                key={x.id}
                className="lista-item"
                onClick={() => setElegido(x.id)}
                style={{ border: 0, borderTop: "1px solid var(--borde)", textAlign: "left", cursor: "pointer", background: x.id === m?.id ? "var(--superficie-seleccionada)" : "transparent", width: "100%" }}
              >
                <Miniatura texto={x.fuente} />
                <div className="crece">
                  <div className="fila entre">
                    <span className="fuerte">{x.fuente}</span>
                    <span className="chico tenue">{hace(x.fecha, AHORA)}</span>
                  </div>
                  <div className="chico suave" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.texto.replace(/\n/g, " · ")}</div>
                </div>
                {x.resultado !== "—" ? <Insignia>{x.resultado}</Insignia> : null}
              </button>
            ))}
          </div>
        </section>

        {m ? (
          <div className="pila">
            <Tarjeta titulo="Mensaje original" accion={<span className="chico suave">{m.fuente} · {hace(m.fecha, AHORA)}</span>}>
              <div className="burbuja">{m.texto}</div>
            </Tarjeta>
            <Tarjeta titulo="Lo que entendió la IA" accion={m.resultado !== "—" ? <Insignia>{m.resultado}</Insignia> : null}>
              <Datos
                filas={[
                  ["¿Es un pick?", m.resultado === "—" ? "No" : "Sí"],
                  ["Valor esperado", m.ev == null ? "—" : <span className={m.ev >= 0 ? "sube" : "baja"}>{pct(m.ev, true)}</span>],
                  ["Qué se hizo", numero ? <Link className="enlace" href={`/apuestas/${numero}`}>{m.accion}</Link> : m.accion],
                ]}
              />
            </Tarjeta>
            <div className="banner">
              <Icono nombre="ia" />
              <div className="crece">
                <p>Cada mensaje cuenta para el tope diario de análisis de IA. Los que no son picks se filtran antes, sin gastar IA.</p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Pagina>
  );
}
