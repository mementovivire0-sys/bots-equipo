"use client";

// ANALÍTICA (Shopify: Analytics) — tablero de gráficos: beneficio, ROI, por deporte, por fuente, costes.
import Link from "next/link";
import { useState } from "react";
import Icono from "@/components/Icono";
import { GraficoBarras, GraficoLineas } from "@/components/Graficos";
import { Boton, Cambio, Pagina, Progreso, Tarjeta } from "@/components/ui";
import { FUENTES, POR_DEPORTE, RESUMEN, SERIE_30D } from "@/lib/demo";
import { dinero, pct } from "@/lib/formato";

function Kpi({ titulo, valor, cambio, children }) {
  return (
    <section className="tarjeta">
      <div className="tarjeta-cuerpo">
        <div className="metrica-titulo chico" style={{ marginBottom: 6 }}>{titulo}</div>
        <div className="metrica-valor num">
          {valor} <Cambio valor={cambio} />
        </div>
        {children ? <div style={{ marginTop: 12 }}>{children}</div> : null}
      </div>
    </section>
  );
}

export default function Analitica() {
  const [dias, setDias] = useState(30);
  const serie = SERIE_30D.slice(-dias);
  const beneficio = serie.reduce((a, d) => a + d.beneficio, 0);
  const picks = serie.reduce((a, d) => a + d.picks, 0);
  const maxDep = Math.max(...POR_DEPORTE.map((d) => Math.abs(d.valor)));
  const fuentes = [...FUENTES].sort((a, b) => b.beneficio - a.beneficio);

  return (
    <Pagina
      titulo="Analítica"
      ancho="ancha"
      acciones={
        <>
          {[7, 14, 30].map((d) => (
            <Boton key={d} tipo={d === dias ? "" : "plano"} icono={d === dias ? "calendario" : undefined} onClick={() => setDias(d)}>
              {d} días
            </Boton>
          ))}
          <Boton href="/analitica/informes" tipo="primario">Ver informes</Boton>
        </>
      }
    >
      <div className="pila">
        <div className="rejilla-4">
          <Kpi titulo="Beneficio neto" valor={dinero(beneficio)} cambio={0.18} />
          <Kpi titulo="Picks + operaciones" valor={picks + serie.reduce((a, d) => a + d.operaciones, 0)} cambio={0.07} />
          <Kpi titulo="ROI" valor={pct(RESUMEN.roi)} cambio={0.04} />
          <Kpi titulo="Gasto de IA" valor={dinero(RESUMEN.gastoIA * dias)} cambio={-0.1} />
        </div>

        <div className="rejilla-2">
          <Tarjeta titulo="Beneficio acumulado" accion={<Link href="/analitica/informes" className="enlace">Ver informe</Link>}>
            <GraficoLineas datos={serie} clave="acumulado" clavePrevia="acumuladoPrevio" formato={(v) => dinero(v)} etiqueta="Beneficio acumulado" alto={200} />
          </Tarjeta>
          <Tarjeta titulo="Beneficio por día" accion={<span className="chico suave">pasa el ratón por las barras</span>}>
            <GraficoBarras datos={serie} clave="beneficio" formato={(v) => dinero(v)} alto={200} />
          </Tarjeta>
        </div>

        <div className="rejilla-3">
          <Tarjeta titulo="Beneficio por deporte / mercado">
            <div className="pila" style={{ gap: 12 }}>
              {POR_DEPORTE.map((d) => (
                <div key={d.nombre}>
                  <div className="fila entre chico">
                    <span>{d.nombre}</span>
                    <span className={`num fuerte ${d.valor >= 0 ? "" : "baja"}`}>{dinero(d.valor)}</span>
                  </div>
                  <Progreso valor={Math.abs(d.valor)} tope={maxDep} color={d.valor >= 0 ? "verde" : "rojo"} />
                </div>
              ))}
            </div>
          </Tarjeta>
          <Tarjeta titulo="Fuentes por beneficio" sinPadding>
            <div className="lista" style={{ marginTop: 8 }}>
              {fuentes.slice(0, 6).map((f, i) => (
                <Link key={f.id} href={`/fuentes/${f.id}`} className="lista-item">
                  <span className="tenue num" style={{ width: 16 }}>{i + 1}</span>
                  <span className="crece">{f.nombre}</span>
                  <span className={`num ${f.beneficio >= 0 ? "" : "baja"}`}>{dinero(f.beneficio)}</span>
                </Link>
              ))}
            </div>
          </Tarjeta>
          <Tarjeta titulo="Veredictos de la IA vs resultado">
            <div className="pila" style={{ gap: 12 }}>
              {[
                ["BUENA", 0.61, "ganaron"],
                ["REGULAR", 0.49, "ganaron"],
                ["MALA", 0.38, "habrían ganado"],
              ].map(([v, p, t]) => (
                <div key={v}>
                  <div className="fila entre chico">
                    <span className="fuerte">{v}</span>
                    <span className="suave">{pct(p)} {t}</span>
                  </div>
                  <Progreso valor={p} tope={1} color={v === "BUENA" ? "verde" : v === "MALA" ? "rojo" : "ambar"} />
                </div>
              ))}
              <p className="chico suave" style={{ display: "flex", gap: 6 }}>
                <Icono nombre="info" tam={16} /> Si “MALA” gana a menudo, la IA está siendo demasiado estricta.
              </p>
            </div>
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  );
}
