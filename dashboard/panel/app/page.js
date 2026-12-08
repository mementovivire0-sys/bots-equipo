"use client";

// INICIO — HeadQuarters (HQ) estilo Shopify 2026 con números adaptados a la sesión activa (Mi cuenta vs Todo el equipo).
import Link from "next/link";
import { useState } from "react";
import Icono from "@/components/Icono";
import { MiniLinea } from "@/components/Graficos";
import { Boton, Insignia, Progreso } from "@/components/ui";
import { useSesion } from "@/components/SesionContext";
import { BOTS, DESCARTADAS, FUENTES, LIMITES, RESUMEN, SERIE_30D } from "@/lib/demo";
import { dinero, pct } from "@/lib/formato";

export default function Inicio() {
  const { usuario, alcance, setAlcance, datosVista } = useSesion();
  const [periodo, setPeriodo] = useState(30);
  const [consulta, setConsulta] = useState("");
  const [respuesta, setRespuesta] = useState("");

  const factor = alcance === "personal" ? (usuario?.factorStake || 1) * 0.67 : 1;
  const serie = SERIE_30D.slice(-periodo);
  const beneficio = datosVista.beneficio;
  const picks = datosVista.movimientos.length;
  const curvaBen = serie.map((d) => d.acumulado * factor);
  const curvaPicks = serie.map((d) => d.picks);
  const vivos = BOTS.filter((b) => b.vivo).length;
  const top = [...FUENTES].sort((a, b) => b.roi - a.roi).slice(0, 3);
  const cercaTope = LIMITES.filter((l) => l.usado / l.tope >= 0.75);

  const preguntar = (e) => {
    e.preventDefault();
    if (!consulta.trim()) return;
    setRespuesta(
      `Vista ${alcance === "personal" ? `de ${usuario?.nombre}` : "de todo el equipo"}: ${datosVista.pendientes.length} pendientes, beneficio ${dinero(beneficio, true)} (ROI ${pct(datosVista.roi, true)}) y bankroll ${dinero(datosVista.bankroll)}.`
    );
    setConsulta("");
  };

  return (
    <div className="aparecer">
      <div className="inicio-top">
        <div className="fila">
          <button className="boton plano" onClick={() => setPeriodo(periodo === 30 ? 7 : 30)} style={{ padding: "0 8px" }}>
            Últimos {periodo} días
          </button>
          <button
            className="boton"
            style={{ height: 24, padding: "0 10px", fontSize: 11 }}
            onClick={() => setAlcance(alcance === "personal" ? "equipo" : "personal")}
          >
            {alcance === "personal" ? `Viendo: ${usuario?.nombre}` : "Viendo: Todo el equipo"}
          </button>
        </div>

        <div className="inicio-kpis">
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">{alcance === "personal" ? "Mis apuestas/ops" : "Total equipo"}</span>
            <span className="inicio-kpi-val num">
              {picks}
              <MiniLinea valores={curvaPicks} ancho={42} alto={14} color="#18a0fb" />
            </span>
          </div>
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">{alcance === "personal" ? "Mi ganancia" : "Ganancia equipo"}</span>
            <span className={`inicio-kpi-val num ${beneficio >= 0 ? "sube" : "baja"}`}>
              {dinero(beneficio, true)}
              <MiniLinea valores={curvaBen} ancho={42} alto={14} color="#18a0fb" />
            </span>
          </div>
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">ROI</span>
            <span className="inicio-kpi-val num">{pct(datosVista.roi, true)}</span>
          </div>
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">Acierto</span>
            <span className="inicio-kpi-val num">{pct(datosVista.acierto)}</span>
          </div>
        </div>

        <Link href="/analitica/en-vivo" className="fila chico suave">
          Bots en vivo <span className="latido" />
        </Link>
      </div>

      <div className="inicio-hero">
        <h1>
          ¡Hola, {usuario?.nombre || "equipo"}!
          <br />
          {alcance === "personal" ? "Así van tus números en HeadQuarters." : "Así va todo el equipo en HeadQuarters."}
        </h1>

        <form className="caja-ia" onSubmit={preguntar}>
          <input
            id="asistente-input"
            placeholder="Pregunta sobre tus picks, cuánto llevas ganado o el rendimiento…"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
          />
          <div className="caja-ia-pie">
            <span className="asistente-icono">
              <Icono nombre="ia" tam={13} />
            </span>
            <div className="fila">
              <span className="chico tenue">{alcance === "personal" ? `Sesión de ${usuario?.nombre}` : "Consolidado equipo"}</span>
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
            {alcance === "personal" ? "Mis pendientes" : "Pendientes equipo"} <span className="codigo">{datosVista.pendientes.length}</span>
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

      <div className="inicio-grilla">
        <div className="rejilla-2">
          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 12 }}>
              <div className="fila entre">
                <span className="fuerte">Bots compartidos</span>
                <Insignia tono="exito">{vivos} en vivo</Insignia>
              </div>
              <p className="suave chico">
                Las señales y análisis de los bots se comparten entre todos; cada socio decide cuánto meter en cada entrada.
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
              <p className="chico suave">38 de 60 análisis diarios usados (compartido).</p>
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
              <span className="fuerte">{alcance === "personal" ? "Mi bankroll" : "Bankroll del equipo"}</span>
              <div className="metrica-valor num">{dinero(datosVista.bankroll)}</div>
              <p className="chico suave">
                {alcance === "personal" ? `Capital independiente de ${usuario?.nombre}.` : "Suma del capital de los 3 socios."}
              </p>
              <div><Boton href="/finanzas">Ver finanzas</Boton></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
