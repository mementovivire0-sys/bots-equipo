"use client";

// SEGMENTOS (Shopify: Customer segments) — grupos de fuentes definidos por una regla.
import { useState } from "react";
import Tabla from "@/components/Tabla";
import { Boton, Pagina, Tarjeta } from "@/components/ui";
import { SEGMENTOS, AHORA } from "@/lib/demo";
import { hace } from "@/lib/formato";

const EJEMPLOS = ["roi > 10 %", "area = trading AND acierto > 55 %", "ultimo_pick > 72 h", "estado = pausada"];

export default function Segmentos() {
  const [regla, setRegla] = useState("");
  return (
    <Pagina titulo="Segmentos" subtitulo="Agrupa fuentes con una regla para filtrarlas, pausarlas o comparar su rendimiento" volver="/fuentes" ancho="ancha"
      acciones={<Boton tipo="primario" icono="mas">Crear segmento</Boton>}>
      <div className="pila">
        <Tarjeta titulo="Nuevo segmento">
          <label className="campo" style={{ fontFamily: "ui-monospace, monospace" }}>
            <input id="regla-segmento" placeholder="Escribe una regla, p. ej. roi > 5 % AND picks ≥ 50" value={regla} onChange={(e) => setRegla(e.target.value)} />
          </label>
          <div className="fila envolver" style={{ marginTop: 10 }}>
            <span className="chico suave">Ejemplos:</span>
            {EJEMPLOS.map((e) => (
              <button key={e} className="boton plano chico" onClick={() => setRegla(e)}>
                <span className="codigo">{e}</span>
              </button>
            ))}
          </div>
        </Tarjeta>
        <Tabla
          id="tabla-segmentos"
          filas={SEGMENTOS}
          buscarEn={["nombre", "regla"]}
          accionesMasivas={["Duplicar", "Eliminar"]}
          columnas={[
            { clave: "nombre", titulo: "Segmento", render: (s) => <span className="fuerte">{s.nombre}</span> },
            { clave: "regla", titulo: "Regla", render: (s) => <span className="codigo">{s.regla}</span> },
            { clave: "cantidad", titulo: "Fuentes", derecha: true },
            { clave: "actualizado", titulo: "Actualizado", render: (s) => <span className="suave">{hace(s.actualizado, AHORA)}</span> },
          ]}
        />
      </div>
    </Pagina>
  );
}
