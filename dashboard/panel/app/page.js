"use client";

// INICIO (Shopify: Home) — cómo va el día de un vistazo y qué hay que atender.
import Link from "next/link";
import { useState } from "react";
import Icono from "@/components/Icono";
import Actividad from "@/components/Actividad";
import { GraficoLineas } from "@/components/Graficos";
import { Boton, Insignia, Metricas, Progreso, Tarjeta, Miniatura } from "@/components/ui";
import { BOTS, DESCARTADAS, EVENTOS, FUENTES, LIMITES, PENDIENTES, RESUMEN, SERIE_30D, AHORA } from "@/lib/demo";
import { dinero, hace, pct } from "@/lib/formato";

const PERIODOS = [
  { titulo: "Últimos 7 días", dias: 7 },
  { titulo: "Últimos 30 días", dias: 30 },
];

export default function Inicio() {
  const [periodo, setPeriodo] = useState(1);
  const [area, setArea] = useState("Todo");
  const serie = SERIE_30D.slice(-PERIODOS[periodo].dias);
  const beneficio = serie.reduce((a, d) => a + d.beneficio, 0);
  const previo = serie.reduce((a, d) => a + d.previo, 0);
  const picks = serie.reduce((a, d) => a + d.picks, 0);
  const ops = serie.reduce((a, d) => a + d.operaciones, 0);
  const sinApostar = DESCARTADAS.filter((d) => d.recuperable).length;
  const caidos = BOTS.filter((b) => b.estado !== "Archivado" && !b.vivo);
  const cercaTope = LIMITES.filter((l) => l.usado / l.tope >= 0.75);
  const top = [...FUENTES].sort((a, b) => b.roi - a.roi).slice(0, 4);

  return (
    <div className="pagina aparecer">
      <div className="cabecera">
        <div className="selector-fecha">
          {PERIODOS.map((p, i) => (
            <button key={p.titulo} className={`boton ${i === periodo ? "" : "plano"}`} onClick={() => setPeriodo(i)} id={`periodo-${p.dias}`}>
              <Icono nombre="calendario" tam={16} /> {p.titulo}
            </button>
          ))}
          {["Todo", "Apuestas", "Trading"].map((a) => (
            <button key={a} className={`boton ${a === area ? "" : "plano"}`} onClick={() => setArea(a)}>
              {a}
            </button>
          ))}
        </div>
        <span className="fila chico suave">
          <span className="latido" /> {BOTS.filter((b) => b.vivo).length} bot(s) en vivo
        </span>
      </div>

      <div className="pila">
        <section className="tarjeta">
          <Metricas
            elementos={[
              { titulo: "Beneficio", valor: dinero(beneficio), cambio: previo ? (beneficio - previo) / Math.abs(previo) : null, ayuda: "Ganancia neta cerrada en el periodo" },
              { titulo: area === "Trading" ? "Operaciones" : "Picks analizados", valor: area === "Trading" ? ops : picks, cambio: 0.12 },
              { titulo: "ROI", valor: pct(RESUMEN.roi), cambio: 0.04, ayuda: "Beneficio ÷ dinero arriesgado" },
              { titulo: "Acierto", valor: pct(RESUMEN.acierto), cambio: -0.02 },
            ]}
          />
          <div className="tarjeta-seccion">
            <GraficoLineas
              datos={serie}
              clave="acumulado"
              clavePrevia="acumuladoPrevio"
              etiqueta="Beneficio acumulado"
              formato={(v) => dinero(v)}
              rotulos={periodo ? 6 : 7}
            />
            <div className="leyenda" style={{ marginTop: 8 }}>
              <span><i style={{ background: "#4b9bf5" }} />Beneficio acumulado</span>
              <span><i style={{ background: "#b3d4fb" }} />Periodo anterior</span>
            </div>
          </div>
        </section>

        {/* Tareas pendientes (Shopify: "X pedidos por preparar") */}
        <section className="tarjeta">
          <div className="lista">
            <Link href="/apuestas/pendientes" className="lista-item" id="tarea-pendientes">
              <Icono nombre="pedidos" />
              <span className="crece fuerte">{PENDIENTES.length} apuestas u operaciones esperando resultado</span>
              <Icono nombre="flecha_der" tam={16} className="tenue" />
            </Link>
            <Link href="/apuestas/descartadas" className="lista-item">
              <Icono nombre="senales" />
              <span className="crece fuerte">{sinApostar} señales descartadas que aún se pueden recuperar</span>
              <Icono nombre="flecha_der" tam={16} className="tenue" />
            </Link>
            {caidos.length ? (
              <Link href="/bots" className="lista-item">
                <Icono nombre="alerta" />
                <span className="crece fuerte">{caidos.length} bot(s) sin dar señales de vida</span>
                <Insignia tono="critico">Revisar</Insignia>
              </Link>
            ) : null}
            {cercaTope.length ? (
              <Link href="/limites" className="lista-item">
                <Icono nombre="limites" />
                <span className="crece fuerte">{cercaTope.length} límite(s) por encima del 75 % de su tope hoy</span>
                <Insignia tono="atencion">Atención</Insignia>
              </Link>
            ) : null}
          </div>
        </section>

        <div className="dos-columnas">
          <Tarjeta titulo="Actividad reciente" accion={<span className="chico suave">contrato de eventos v1</span>} sinPadding>
            <div style={{ marginTop: 8 }}>
              <Actividad eventos={EVENTOS.filter((e) => area === "Todo" || (area === "Trading" ? e.bot === "copytrading" : e.bot === "analista_apuestas"))} />
            </div>
          </Tarjeta>

          <div className="pila">
            <Tarjeta titulo="Bots" accion={<Link className="enlace" href="/bots">Ver todos</Link>} sinPadding>
              <div className="lista" style={{ marginTop: 8 }}>
                {BOTS.filter((b) => b.estado !== "Archivado").map((b) => (
                  <Link key={b.id} href={`/bots/${b.id}`} className="lista-item">
                    <Miniatura texto={b.nombre} />
                    <div className="crece">
                      <div className="fuerte">{b.nombre}</div>
                      <div className="chico suave">v{b.version} · {b.latido ? hace(b.latido, AHORA) : "nunca encendido"}</div>
                    </div>
                    <Insignia punto={b.vivo ? "lleno" : "vacio"}>{b.vivo ? "Vivo" : b.estado}</Insignia>
                  </Link>
                ))}
              </div>
            </Tarjeta>

            <Tarjeta titulo="Mejores fuentes" accion={<Link className="enlace" href="/fuentes">Ver todas</Link>}>
              <div className="pila" style={{ gap: 12 }}>
                {top.map((f) => (
                  <div key={f.id}>
                    <div className="fila entre">
                      <Link href={`/fuentes/${f.id}`} className="fuerte">{f.nombre}</Link>
                      <span className={`num fuerte ${f.roi >= 0 ? "sube" : "baja"}`}>{pct(f.roi, true)}</span>
                    </div>
                    <Progreso valor={Math.max(0, f.roi)} tope={top[0].roi} color="verde" />
                  </div>
                ))}
              </div>
            </Tarjeta>

            <Tarjeta titulo="Gasto de IA hoy">
              <div className="fila entre" style={{ marginBottom: 8 }}>
                <span className="metrica-valor num" style={{ fontSize: 20 }}>{dinero(RESUMEN.gastoIA)}</span>
                <span className="suave chico">tope {dinero(3)}</span>
              </div>
              <Progreso valor={RESUMEN.gastoIA} tope={3} />
              <div style={{ marginTop: 12 }}>
                <Boton href="/limites" icono="limites">Ver límites</Boton>
              </div>
            </Tarjeta>
          </div>
        </div>
      </div>
    </div>
  );
}
