"use client";

// Una jugada subida por el lector: captura + 1.er mensaje de DeepSeek + estado. Debajo, la tarjeta en vivo.
import { useEffect, useState } from "react";
import PartidoVivo from "@/components/PartidoVivo";
import { Insignia } from "@/components/ui";
import { textoTipo, urlCaptura } from "@/lib/jugadas_hq";

export const TONO_RESULTADO = { ganada: "exito", perdida: "critico", nula: "aviso", pendiente: "info", sin_decidir: "atencion" };

export default function JugadaHQ({ j, conPartido = true }) {
  const [img, setImg] = useState("");
  useEffect(() => { let vivo = true; urlCaptura(j.captura).then((u) => vivo && setImg(u)); return () => { vivo = false; }; }, [j.captura]);
  const partido = { id: "hq_" + j.id, local: j.local, visitante: j.visitante, fecha: j.fecha_partido, tipo: j.tipo, linea: j.linea ?? "" };
  return (
    <div className="pila">
      <section className="tarjeta jhq">
        <div className="fila envolver" style={{ justifyContent: "space-between" }}>
          <b>📥 {j.local} vs {j.visitante}</b>
          <span className="fila" style={{ gap: 6 }}>
            <Insignia>{textoTipo(j)}</Insignia>
            {j.estado === "dudosa" ? <Insignia tono="atencion">Dudosa</Insignia> : <Insignia tono="exito">Verificada</Insignia>}
            <Insignia tono={TONO_RESULTADO[j.resultado] || "info"}>{j.resultado}{j.marcador ? " · " + j.marcador : ""}</Insignia>
          </span>
        </div>
        <div className="jhq-cuerpo">
          {img ? <a href={img} target="_blank" rel="noopener"><img className="jhq-captura" src={img} alt="Captura de la jugada" /></a> : <div className="jhq-captura jhq-sin chico suave">Sin captura</div>}
          <div className="jhq-mensaje">{j.mensaje || <span className="suave">Sin mensaje</span>}</div>
        </div>
        {j.dudas && j.dudas.length ? <p className="chico" style={{ color: "var(--atencion-texto)" }}>⚠️ {j.dudas.join(" · ")}</p> : null}
        <p className="chico suave" style={{ margin: 0 }}>
          {j.liga ? j.liga + " · " : ""}{j.fecha_partido}{j.fuente_partido ? " · comprobado en " + j.fuente_partido : ""}{j.lecturas ? ` · ${j.lecturas} lecturas` : ""}
        </p>
      </section>
      {conPartido && j.estado === "verificada" ? <PartidoVivo partido={partido} /> : null}
    </div>
  );
}
