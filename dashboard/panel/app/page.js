"use client";

// INICIO — calcado del layout limpio de Shopify 2026:
// tira superior ultrafina con 4 mini-KPIs, saludo + caja del asistente IA centrada y tarjetas aireadas debajo.
import Link from "next/link";
import { useState } from "react";
import Icono from "@/components/Icono";
import { MiniLinea } from "@/components/Graficos";
import { Boton, Insignia, Progreso } from "@/components/ui";
import { BOTS, DESCARTADAS, FUENTES, LIMITES, PENDIENTES, RESUMEN, SERIE_30D } from "@/lib/demo";
import { dinero, pct } from "@/lib/formato";

export default function Inicio() {
  const [periodo, setPeriodo] = useState(30);
  const [consulta, setConsulta] = useState("");
  const [respuesta, setRespuesta] = useState("");

  const serie = SERIE_30D.slice(-periodo);
  const beneficio = serie.reduce((a, d) => a + d.beneficio, 0);
  const picks = serie.reduce((a, d) => a + d.picks, 0);
  const curvaBen = serie.map((d) => d.acumulado);
  const curvaPicks = serie.map((d) => d.picks);
  const vivos = BOTS.filter((b) => b.vivo).length;
  const top = [...FUENTES].sort((a, b) => b.roi - a.roi).slice(0, 3);
  const cercaTope = LIMITES.filter((l) => l.usado / l.tope >= 0.75);

  const preguntar = (e) => {
    e.preventDefault();
    if (!consulta.trim()) return;
    setRespuesta(`Resumen rápido: tienes ${PENDIENTES.length} apuestas/operaciones pendientes, beneficio de ${dinero(beneficio)} en los últimos ${periodo} días (ROI ${pct(RESUMEN.roi)}) y ${vivos} bot en vivo.`);
    setConsulta("");
  };

  return (
    <div className="aparecer">
      {/* Franja superior ultrafina (igual que Shopify 2026) */}
      <div className="inicio-top">
        <button className="boton plano" onClick={() => setPeriodo(periodo === 30 ? 7 : 30)} style={{ padding: "0 8px" }}>
          Últimos {periodo} días · Todos los canales
        </button>

        <div className="inicio-kpis">
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">Picks analizados</span>
            <span className="inicio-kpi-val num">
              {picks} <span className="sube chico">+12 %</span>
              <MiniLinea valores={curvaPicks} ancho={42} alto={14} color="#18a0fb" />
            </span>
          </div>
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">Beneficio total</span>
            <span className="inicio-kpi-val num">
              {dinero(beneficio)}
              <MiniLinea valores={curvaBen} ancho={42} alto={14} color="#18a0fb" />
            </span>
          </div>
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">ROI</span>
            <span className="inicio-kpi-val num">{pct(RESUMEN.roi)}</span>
          </div>
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">Acierto</span>
            <span className="inicio-kpi-val num">{pct(RESUMEN.acierto)}</span>
          </div>
        </div>

        <Link href="/analitica/en-vivo" className="fila chico suave">
          Bots en vivo <span className="latido" />
        </Link>
      </div>

      {/* Centro limpio con saludo + asistente IA + píldoras de acción */}
      <div className="inicio-hero">
        <h1>
          ¡Hola, Samuel!
          <br />
          Sigamos haciendo crecer tu ecosistema.
        </h1>

        <form className="caja-ia" onSubmit={preguntar}>
          <input
            id="asistente-input"
            placeholder="Pregunta sobre tus picks, fuentes o rendimiento…"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
          />
          <div className="caja-ia-pie">
            <span className="asistente-icono">
              <Icono nombre="ia" tam={13} />
            </span>
            <div className="fila">
              <span className="chico tenue">Datos de ejemplo</span>
              <button type="submit" className="boton primario" style={{ height: 26, padding: "0 12px" }}>
                Preguntar
              </button>
            </div>
          </div>
        </form>

        {respuesta ? (
          <div className="banner aparecer" style={{ marginTop: 12, textAlign: "left" }}>
            <Icono nombre="ia" tam={16} />
            <div className="crece">
              <p>{respuesta}</p>
            </div>
          </div>
        ) : null}

        <div className="pildoras-accion">
          <Boton href="/apuestas/pendientes">
            Revisar pendientes <span className="codigo">{PENDIENTES.length}</span>
          </Boton>
          <Boton href="/apuestas/descartadas">
            Descartadas recuperables <span className="codigo">{DESCARTADAS.filter((d) => d.recuperable).length}</span>
          </Boton>
          {cercaTope.length ? (
            <Boton href="/limites">
              Límites cerca del tope <span className="codigo">{cercaTope.length}</span>
            </Boton>
          ) : null}
        </div>
      </div>

      {/* Tarjetas centradas, limpias y con aire (2 arriba + 3 abajo como en Shopify 2026) */}
      <div className="inicio-grilla">
        <div className="rejilla-2">
          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 12 }}>
              <div className="fila entre">
                <span className="fuerte">Estado de los bots</span>
                <Insignia tono="exito">{vivos} en vivo</Insignia>
              </div>
              <p className="suave chico">
                El Analista de apuestas está escuchando grupos de Telegram. Copytrading sigue en borrador esperando código.
              </p>
              <div className="pila" style={{ gap: 8 }}>
                {BOTS.filter((b) => b.estado !== "Archivado").map((b) => (
                  <div key={b.id} className="fila entre chico">
                    <span className="fuerte">{b.nombre}</span>
                    <Insignia punto={b.vivo ? "lleno" : "vacio"}>{b.vivo ? "Vivo" : b.estado}</Insignia>
                  </div>
                ))}
              </div>
              <div>
                <Boton href="/bots">Abrir bots</Boton>
              </div>
            </div>
          </section>

          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 12 }}>
              <div className="fila entre">
                <span className="fuerte">Mejores fuentes del mes</span>
                <Link href="/fuentes" className="enlace chico">Ver todas</Link>
              </div>
              <p className="suave chico">
                Tipsters y traders ordenados por ROI real sobre picks cerrados.
              </p>
              <div className="pila" style={{ gap: 10 }}>
                {top.map((f) => (
                  <div key={f.id}>
                    <div className="fila entre chico" style={{ marginBottom: 4 }}>
                      <Link href={`/fuentes/${f.id}`} className="fuerte">{f.nombre}</Link>
                      <span className="sube num fuerte">{pct(f.roi, true)}</span>
                    </div>
                    <Progreso valor={Math.max(0, f.roi)} tope={top[0].roi} color="verde" />
                  </div>
                ))}
              </div>
              <div>
                <Boton href="/analitica">Explorar analítica</Boton>
              </div>
            </div>
          </section>
        </div>

        <div className="rejilla-3">
          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 10 }}>
              <span className="fuerte">Gasto de IA hoy</span>
              <div className="metrica-valor num">{dinero(RESUMEN.gastoIA)} <span className="chico suave">/ {dinero(3)}</span></div>
              <Progreso valor={RESUMEN.gastoIA} tope={3} />
              <p className="chico suave">38 de 60 análisis diarios usados. Los topes evitan sorpresas.</p>
              <div><Boton href="/limites">Ver límites</Boton></div>
            </div>
          </section>

          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 10 }}>
              <span className="fuerte">Mercados activos</span>
              <div className="metrica-valor num">3 activos <span className="chico suave">· 2 borrador</span></div>
              <p className="chico suave">Fútbol, Cripto y Tenis operando. NBA y Forex en pruebas.</p>
              <div><Boton href="/mercados">Ver mercados</Boton></div>
            </div>
          </section>

          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 10 }}>
              <span className="fuerte">Finanzas y bankroll</span>
              <div className="metrica-valor num">{dinero(20721.25)}</div>
              <p className="chico suave">Repartido entre 5 cuentas conectadas (casas y exchanges).</p>
              <div><Boton href="/finanzas">Ver finanzas</Boton></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
