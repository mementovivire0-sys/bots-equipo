"use client";

// LÍMITES (Shopify: Discounts) — topes de gasto, de riesgo y de IA. Ningún bot los puede saltar.
import Tabla from "@/components/Tabla";
import { Banner, Boton, Insignia, Pagina, Progreso } from "@/components/ui";
import { LIMITES } from "@/lib/demo";
import { numero, pct } from "@/lib/formato";

const valor = (v, u) => (u === "$" ? `${numero(v)} $` : `${numero(v)} ${u}`);

export default function Limites() {
  return (
    <Pagina titulo="Límites" subtitulo="Topes diarios y de riesgo. Regla del equipo: no se suben sin que lo pida un humano." ancho="ancha"
      acciones={<Boton tipo="primario" icono="mas">Crear límite</Boton>}>
      <div className="pila">
        <Banner tono="aviso" titulo="Los topes protegen el dinero y el gasto en IA">
          Cambiar un tope aquí todavía no cambia el bot: los valores reales viven en el config.json de cada bot (clave entre paréntesis).
        </Banner>
        <Tabla
          id="tabla-limites"
          filas={LIMITES}
          buscarEn={["titulo", "nombre", "modulo"]}
          accionesMasivas={["Pausar", "Activar"]}
          pestanas={[
            { titulo: "Todos" },
            { titulo: "Cerca del tope", filtro: (l) => l.usado / l.tope >= 0.75 },
            { titulo: "Apuestas", filtro: (l) => l.modulo !== "Copytrading" },
            { titulo: "Trading", filtro: (l) => l.modulo !== "Analista de apuestas" },
          ]}
          columnas={[
            { clave: "titulo", titulo: "Límite", render: (l) => (
                <div>
                  <div className="fuerte">{l.titulo}</div>
                  <div className="chico"><span className="codigo">{l.nombre}</span></div>
                </div>
              ) },
            { clave: "estado", titulo: "Estado", render: (l) => <Insignia>{l.estado}</Insignia> },
            { clave: "modulo", titulo: "Se aplica a" },
            { clave: "uso", titulo: "Uso hoy", ordenable: false, render: (l) => (
                <div style={{ width: 160 }}>
                  <div className="fila entre chico">
                    <span>{valor(l.usado, l.unidad)}</span>
                    <span className="suave">{pct(l.usado / l.tope)}</span>
                  </div>
                  <Progreso valor={l.usado} tope={l.tope} />
                </div>
              ) },
            { clave: "tope", titulo: "Tope", derecha: true, render: (l) => <span className="fuerte">{valor(l.tope, l.unidad)}</span> },
          ]}
        />
      </div>
    </Pagina>
  );
}
