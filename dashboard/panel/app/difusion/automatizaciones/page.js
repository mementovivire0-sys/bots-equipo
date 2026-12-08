"use client";

// AUTOMATIZACIONES (Shopify: Marketing automations / Flow) — "cuando pase X, haz Y".
import { useState } from "react";
import Icono from "@/components/Icono";
import { Boton, Pagina } from "@/components/ui";
import { AUTOMATIZACIONES } from "@/lib/demo";

export default function Automatizaciones() {
  const [activas, setActivas] = useState(() => Object.fromEntries(AUTOMATIZACIONES.map((a) => [a.id, a.activa])));
  return (
    <Pagina titulo="Automatizaciones" subtitulo="Reglas “cuando pase esto → haz aquello”" volver="/difusion" acciones={<Boton tipo="primario" icono="mas">Nueva automatización</Boton>}>
      <div className="pila">
        {AUTOMATIZACIONES.map((a) => (
          <section key={a.id} className="tarjeta">
            <div className="tarjeta-cuerpo fila" style={{ gap: 16, alignItems: "flex-start" }}>
              <span className="miniatura grande">
                <Icono nombre="rayo" />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="fuerte">{a.nombre}</div>
                <div className="fila envolver chico" style={{ marginTop: 6, gap: 6 }}>
                  <span className="insignia info">Cuando</span>
                  <span>{a.disparador}</span>
                  <Icono nombre="flecha_der" tam={14} className="tenue" />
                  <span className="insignia exito">Entonces</span>
                  <span>{a.accion}</span>
                </div>
                <div className="chico tenue" style={{ marginTop: 6 }}>{a.ejecuciones} ejecuciones</div>
              </div>
              <button
                id={`interruptor-${a.id}`}
                className={`interruptor ${activas[a.id] ? "on" : ""}`}
                role="switch"
                aria-checked={activas[a.id]}
                aria-label={`Activar ${a.nombre}`}
                onClick={() => setActivas((s) => ({ ...s, [a.id]: !s[a.id] }))}
              />
            </div>
          </section>
        ))}
      </div>
    </Pagina>
  );
}
