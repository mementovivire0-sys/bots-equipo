"use client";

// PLANTILLAS (Shopify: Metaobjects) — formatos para leer mensajes de entrada y para publicar mensajes de salida.
import { useState } from "react";
import { Boton, Insignia, Pagina, Tarjeta } from "@/components/ui";
import { PLANTILLAS } from "@/lib/demo";

export default function Plantillas() {
  const [elegida, setElegida] = useState(PLANTILLAS[0]);
  return (
    <Pagina titulo="Plantillas" subtitulo="Cómo se leen los mensajes que llegan y cómo se escriben los que publicamos" volver="/senales"
      acciones={<Boton tipo="primario" icono="mas">Nueva plantilla</Boton>}>
      <div className="dos-columnas" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
        <section className="tarjeta">
          <div className="lista">
            {PLANTILLAS.map((p) => (
              <button
                key={p.id}
                className="lista-item"
                onClick={() => setElegida(p)}
                style={{ border: 0, borderTop: "1px solid var(--borde)", width: "100%", textAlign: "left", cursor: "pointer", background: p.id === elegida.id ? "var(--superficie-seleccionada)" : "transparent" }}
              >
                <div className="crece">
                  <div className="fuerte">{p.nombre}</div>
                  <div className="chico suave">{p.campos.length} campos · usada {p.usos} veces</div>
                </div>
                <Insignia tono={p.tipo === "Lectura" ? "info" : "exito"}>{p.tipo}</Insignia>
              </button>
            ))}
          </div>
        </section>
        <div className="pila">
          <Tarjeta titulo={elegida.nombre} accion={<Insignia tono={elegida.tipo === "Lectura" ? "info" : "exito"}>{elegida.tipo}</Insignia>}>
            <span className="etiqueta">Campos</span>
            <div className="fila envolver" style={{ marginBottom: 12 }}>
              {elegida.campos.map((c) => (
                <span key={c} className="codigo">{`{${c}}`}</span>
              ))}
            </div>
            <span className="etiqueta">Formato</span>
            <div className="burbuja" style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}>{elegida.ejemplo.replace(/\\n/g, "\n")}</div>
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  );
}
