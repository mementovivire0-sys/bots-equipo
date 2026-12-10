"use client";

// INICIO — HeadQuarters (HQ) estilo Shopify 2026 con datos 100% reales de Supabase (0 relleno de ejemplo).
import Link from "next/link";
import { useEffect, useState } from "react";
import { CurvaGanancias, NumeroAnimado } from "@/components/Dopamina";
import { Boton, Insignia, Tarjeta } from "@/components/ui";
import { useSesion } from "@/components/SesionContext";
import { cargarEstadoBots, cargarSenalesReales, esBotVivo } from "@/lib/bots_hq";
import { dinero, hace, pct } from "@/lib/formato";
import { PREFS_DEFECTO, guardarPreferencias, leerPreferencias } from "@/lib/preferencias";

export default function Inicio() {
  const { usuario, alcance, datosVista, supabaseActivo } = useSesion();
  const [botsReales, setBotsReales] = useState([]);
  const [senalesReales, setSenalesReales] = useState([]);
  const [metaBankroll, setMetaBankroll] = useState(PREFS_DEFECTO.metaBankroll);

  useEffect(() => {
    const p = leerPreferencias(usuario?.id);
    if (p.metaBankroll) setMetaBankroll(Number(p.metaBankroll));
    const onPrefs = (ev) => {
      if (ev?.detail?.metaBankroll) setMetaBankroll(Number(ev.detail.metaBankroll));
    };
    window.addEventListener("hq:prefs", onPrefs);
    return () => window.removeEventListener("hq:prefs", onPrefs);
  }, [usuario?.id]);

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

  return (
    <div className="aparecer">
      <div className="inicio-top">
        <div className="fila">
          <Boton href="/leaderboard" tam="sm">
            Ver Leaderboard del equipo
          </Boton>
        </div>

        <div className="inicio-kpis">
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">{alcance === "personal" ? "Mis apuestas" : "Total equipo"}</span>
            <span className="inicio-kpi-val num"><NumeroAnimado valor={picks} /></span>
          </div>
          <div className="inicio-kpi">
            <span className="inicio-kpi-label">{alcance === "personal" ? "Mi ganancia" : "Ganancia equipo"}</span>
            <span className={`inicio-kpi-val num ${beneficio >= 0 ? "sube" : "baja"}`}>
              <NumeroAnimado valor={beneficio} formato={(v) => dinero(v, true)} />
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

        <div className="pildoras-accion">
          <Boton href="/senales" tipo="primario" icono="senales">
            Señales en vivo <span className="codigo" style={{ background: "rgba(255,255,255,0.16)", color: "#fff" }}>{senalesReales.length}</span>
          </Boton>
          <Boton href="/analitica/jugada-del-dia" icono="jugada">
            Jugada del día
          </Boton>
          <Boton href="/apuestas" icono="pedidos">
            {alcance === "personal" ? "Mis Apuestas" : "Apuestas equipo"} <span className="codigo">{datosVista.pendientes.length}</span>
          </Boton>
          <Boton href="/bots" icono="bots">
            Bots <span className="codigo">{vivos}</span>
          </Boton>
        </div>
      </div>

      <div className="inicio-grilla">
        <CurvaGanancias
          movimientos={datosVista.movimientos}
          bankrollActual={datosVista.bankroll}
          metaBankroll={metaBankroll}
          onCambiarMeta={(nuevaMeta) => {
            setMetaBankroll(nuevaMeta);
            guardarPreferencias(usuario?.id, { metaBankroll: nuevaMeta });
          }}
        />

        <div className="rejilla-2">
          <Tarjeta
            titulo="Bots conectados"
            accion={<Insignia tono={vivos > 0 ? "exito" : "info"}>{vivos} en vivo</Insignia>}
          >
            <div className="pila" style={{ gap: 12 }}>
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
          </Tarjeta>

          <Tarjeta
            titulo="Últimas señales reales"
            accion={<Link href="/senales" className="enlace chico">Ver todas</Link>}
          >
            <div className="pila" style={{ gap: 12 }}>
              {senalesReales.length === 0 ? (
                <p className="suave chico" style={{ margin: 0 }}>
                  Sin señales todavía. En cuanto el bot detecte un pick en tus grupos de Telegram, aparecerá aquí listo para entrar con tu bankroll.
                </p>
              ) : (
                <div className="pila" style={{ gap: 8 }}>
                  {senalesReales.slice(0, 4).map((s) => (
                    <Link key={s.id} href={`/senales?id=${encodeURIComponent(s.id)}`} className="fila entre chico datos-fila">
                      <span className="fuerte" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {s.evento} · {s.seleccion}
                      </span>
                      <span className="tenue">{hace(s.creado_en, new Date().toISOString())}</span>
                    </Link>
                  ))}
                </div>
              )}
              <div>
                <Boton href="/senales">Ir a señales</Boton>
              </div>
            </div>
          </Tarjeta>
        </div>

        <div className="rejilla-2">
          <Tarjeta titulo={alcance === "personal" ? "Mi bankroll" : "Bankroll del equipo"}>
            <div className="pila" style={{ gap: 10 }}>
              <div className="metrica-valor num">
                <NumeroAnimado valor={datosVista.bankroll} formato={(v) => dinero(v)} />
              </div>
              <p className="chico suave" style={{ margin: 0 }}>
                {alcance === "personal" ? `Capital independiente de ${usuario?.nombre}.` : "Suma del capital de los socios."}
              </p>
              <div><Boton href="/finanzas">Ver finanzas</Boton></div>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Jugada del día e historial">
            <div className="pila" style={{ gap: 10 }}>
              <p className="chico suave" style={{ margin: 0 }}>
                Seguimiento en vivo con marcadores de ESPN y registro verificado de aciertos por mercado y liga.
              </p>
              <div className="fila" style={{ gap: 8 }}>
                <Boton href="/analitica/jugada-del-dia">Jugada del día</Boton>
                <Boton href="/analitica/historial">Historial</Boton>
              </div>
            </div>
          </Tarjeta>
        </div>
      </div>
    </div>
  );
}
