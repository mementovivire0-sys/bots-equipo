"use client";

// INICIO — HeadQuarters (HQ) estilo Shopify 2026 con datos 100% reales de Supabase (0 relleno de ejemplo).
import Link from "next/link";
import { useEffect, useState } from "react";
import Icono from "@/components/Icono";
import { Boton, Insignia } from "@/components/ui";
import { useSesion } from "@/components/SesionContext";
import { cargarEstadoBots, cargarSenalesReales, esBotVivo } from "@/lib/bots_hq";
import { dinero, hace, pct } from "@/lib/formato";

export default function Inicio() {
  const { usuario, alcance, setAlcance, datosVista, supabaseActivo } = useSesion();
  const [consulta, setConsulta] = useState("");
  const [respuesta, setRespuesta] = useState("");
  const [botsReales, setBotsReales] = useState([]);
  const [senalesReales, setSenalesReales] = useState([]);

  useEffect(() => {
    if (!supabaseActivo) return;
    let cancelado = false;
    Promise.all([cargarEstadoBots(), cargarSenalesReales(6)]).then(([b, s]) => {
      if (cancelado) return;
      if (b.ok) setBotsReales(b.bots);
      if (s.ok) setSenalesReales(s.senales);
    });
    return () => {
      cancelado = true;
    };
  }, [supabaseActivo]);

  const beneficio = datosVista.beneficio;
  const picks = datosVista.movimientos.length;
  const vivos = botsReales.filter((b) => esBotVivo(b.ultimo_latido) && b.estado !== "pausado").length;

  const preguntar = (e) => {
    e.preventDefault();
    if (!consulta.trim()) return;
    setRespuesta(
      `Vista ${alcance === "personal" ? `de ${usuario?.nombre}` : "de todo el equipo"}: ${datosVista.pendientes.length} pendientes, beneficio ${dinero(beneficio, true)} (ROI ${pct(datosVista.roi, true)}), bankroll ${dinero(datosVista.bankroll)} y ${vivos} bot(s) en vivo.`
    );
    setConsulta("");
  };

  return (
    <div className="aparecer">
      <div className="inicio-top">
        <div className="fila">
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
            <span className="inicio-kpi-label">{alcance === "personal" ? "Mis apuestas" : "Total equipo"}</span>
            <span className="inicio-kpi-val num">{picks}</span>
          </div>
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">{alcance === "personal" ? "Mi ganancia" : "Ganancia equipo"}</span>
            <span className={`inicio-kpi-val num ${beneficio >= 0 ? "sube" : "baja"}`}>
              {dinero(beneficio, true)}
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

        <Link href="/bots" className="fila chico suave">
          {vivos > 0 ? (
            <>
              {vivos} bot{vivos > 1 ? "s" : ""} en vivo <span className="latido" />
            </>
          ) : (
            "Sin bots encendidos"
          )}
        </Link>
      </div>

      <div className="inicio-hero">
        <h1>
          ¡Hola, {usuario?.nombre || "equipo"}!
          <br />
          {alcance === "personal" ? "Tu panel real en HeadQuarters." : "Resumen real de todo el equipo."}
        </h1>

        <form className="caja-ia" onSubmit={preguntar}>
          <input
            id="asistente-input"
            placeholder="Pregunta sobre tus apuestas, cuánto llevas ganado o el estado de los bots…"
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
          <Boton href="/senales">
            Señales en vivo <span className="codigo">{senalesReales.length}</span>
          </Boton>
          <Boton href="/analitica/jugada-del-dia">
            Jugada del día
          </Boton>
        </div>
      </div>

      <div className="inicio-grilla">
        <div className="rejilla-2">
          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 12 }}>
              <div className="fila entre">
                <span className="fuerte">Bots conectados</span>
                <Insignia tono={vivos > 0 ? "exito" : "info"}>{vivos} en vivo</Insignia>
              </div>
              {botsReales.length === 0 ? (
                <p className="suave chico" style={{ margin: 0 }}>
                  Ningún bot conectado todavía. Cuando enciendas tu bot en la nube (Railway/Render), aparecerá aquí con su señal de vida en tiempo real.
                </p>
              ) : (
                <div className="pila" style={{ gap: 8 }}>
                  {botsReales.map((b) => {
                    const vivo = esBotVivo(b.ultimo_latido);
                    return (
                      <div key={b.bot_id} className="fila entre chico">
                        <span className="fuerte">{b.nombre}</span>
                        <Insignia tono={vivo ? (b.estado === "pausado" ? "atencion" : "exito") : "critico"}>
                          {vivo ? (b.estado === "pausado" ? "En pausa" : "Vivo") : "Desconectado"}
                        </Insignia>
                      </div>
                    );
                  })}
                </div>
              )}
              <div>
                <Boton href="/bots">Abrir bots</Boton>
              </div>
            </div>
          </section>

          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 12 }}>
              <div className="fila entre">
                <span className="fuerte">Últimas señales reales</span>
                <Link href="/senales" className="enlace chico">Ver todas</Link>
              </div>
              {senalesReales.length === 0 ? (
                <p className="suave chico" style={{ margin: 0 }}>
                  Sin señales todavía. En cuanto el bot detecte un pick en tus grupos de Telegram, aparecerá aquí listo para entrar con tu bankroll.
                </p>
              ) : (
                <div className="pila" style={{ gap: 8 }}>
                  {senalesReales.slice(0, 4).map((s) => (
                    <div key={s.id} className="fila entre chico">
                      <span className="fuerte" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {s.evento} · {s.seleccion}
                      </span>
                      <span className="tenue">{hace(s.creado_en, new Date().toISOString())}</span>
                    </div>
                  ))}
                </div>
              )}
              <div>
                <Boton href="/senales">Ir a señales</Boton>
              </div>
            </div>
          </section>
        </div>

        <div className="rejilla-2">
          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 10 }}>
              <span className="fuerte">{alcance === "personal" ? "Mi bankroll" : "Bankroll del equipo"}</span>
              <div className="metrica-valor num">{dinero(datosVista.bankroll)}</div>
              <p className="chico suave" style={{ margin: 0 }}>
                {alcance === "personal" ? `Capital independiente de ${usuario?.nombre}.` : "Suma del capital de los socios."}
              </p>
              <div><Boton href="/finanzas">Ver finanzas</Boton></div>
            </div>
          </section>

          <section className="tarjeta">
            <div className="tarjeta-cuerpo pila" style={{ gap: 10 }}>
              <span className="fuerte">Jugada del día e historial</span>
              <p className="chico suave" style={{ margin: 0 }}>
                Seguimiento en vivo con marcadores de ESPN y registro verificado de aciertos por mercado y liga.
              </p>
              <div className="fila" style={{ gap: 8 }}>
                <Boton href="/analitica/jugada-del-dia">Jugada del día</Boton>
                <Boton href="/analitica/historial">Historial</Boton>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
