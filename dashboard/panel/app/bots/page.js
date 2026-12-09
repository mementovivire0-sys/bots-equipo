"use client";

// BOTS — muestra ÚNICAMENTE los bots reales conectados a Supabase (0 datos falsos de ejemplo).
// Soporta múltiples instancias simultáneas (ej. Telegram de Samuel, Italo y Rafa a la vez).
import { useCallback, useEffect, useState } from "react";
import { useSesion } from "@/components/SesionContext";
import { Boton, Insignia, Pagina, Tarjeta } from "@/components/ui";
import { cargarEstadoBots, enviarComandoBot, esBotVivo } from "@/lib/bots_hq";
import { hace } from "@/lib/formato";

export default function Bots() {
  const { usuario, supabaseActivo } = useSesion();
  const [botsReales, setBotsReales] = useState([]);
  const [comandos, setComandos] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [enviandoCmd, setEnviandoCmd] = useState("");

  const refrescar = useCallback(async () => {
    if (!supabaseActivo) return;
    setCargando(true);
    const res = await cargarEstadoBots();
    if (res.ok) {
      setBotsReales(res.bots);
      setComandos(res.comandos);
    }
    setCargando(false);
  }, [supabaseActivo]);

  useEffect(() => {
    refrescar();
    if (!supabaseActivo) return;
    const t = setInterval(refrescar, 30000);
    return () => clearInterval(t);
  }, [refrescar, supabaseActivo]);

  async function mandarComando(botId, comando, etiqueta) {
    setEnviandoCmd(`${botId}:${comando}`);
    setAviso("");
    const r = await enviarComandoBot({ botId, comando, usuario });
    if (r.ok) {
      setAviso(`Comando «${etiqueta}» enviado a ${botId}. El bot lo ejecutará en ≤30 s.`);
      await refrescar();
    } else {
      setAviso(r.error || "No se pudo enviar el comando.");
    }
    setEnviandoCmd("");
  }

  return (
    <Pagina
      titulo="Bots"
      subtitulo="Solo bots reales conectados a HeadQuarters vía Supabase (sin datos de ejemplo)"
      ancho="ancha"
      acciones={
        <>
          <Boton onClick={refrescar} disabled={cargando}>{cargando ? "Actualizando…" : "Actualizar"}</Boton>
          <Boton tipo="primario" href="/senales">Ver señales</Boton>
        </>
      }
    >
      <div className="pila">
        {aviso ? (
          <div className="banner">
            <div className="crece"><p>{aviso}</p></div>
          </div>
        ) : null}

        {botsReales.length === 0 ? (
          <Tarjeta titulo="Sin bots conectados todavía">
            <p className="suave" style={{ margin: 0, lineHeight: 1.6 }}>
              Todavía no hay ningún bot encendido enviando señal de vida a HeadQuarters. En cuanto despliegues{" "}
              <code className="codigo">bots/analista_apuestas/</code> en Railway o Render con tus claves de Telegram, IA y Supabase, aparecerá aquí automáticamente en menos de 30 segundos.
            </p>
            <p className="chico suave" style={{ marginTop: 10, marginBottom: 0 }}>
              Pueden conectarse varios Telegram a la vez (uno por socio) poniendo un <code className="codigo">BOT_ID</code> distinto en cada instancia (ej. <code className="codigo">analista_samuel</code>, <code className="codigo">analista_italo</code>, <code className="codigo">analista_rafa</code>).
            </p>
          </Tarjeta>
        ) : (
          botsReales.map((bot) => {
            const vivo = esBotVivo(bot.ultimo_latido);
            const pausado = bot.estado === "pausado";
            return (
              <Tarjeta
                key={bot.bot_id}
                titulo={bot.nombre}
                accion={
                  <div className="fila" style={{ gap: 8 }}>
                    <span className="codigo chico">v{bot.version}</span>
                    <Insignia tono={vivo ? (pausado ? "atencion" : "exito") : "critico"}>
                      {vivo ? (pausado ? "En pausa" : "Vivo") : "Sin señal reciente"}
                    </Insignia>
                  </div>
                }
              >
                <div className="pila" style={{ gap: 12 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
                    <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                      <div className="chico suave">Último latido</div>
                      <div className="fuerte num" style={{ marginTop: 2 }}>{hace(bot.ultimo_latido, new Date().toISOString())}</div>
                    </div>
                    <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                      <div className="chico suave">Motor IA</div>
                      <div className="fuerte" style={{ marginTop: 2 }}>{bot.motor_ia || "—"}</div>
                    </div>
                    <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                      <div className="chico suave">Análisis hoy</div>
                      <div className="fuerte num" style={{ marginTop: 2 }}>{bot.picks_hoy} / {bot.max_analisis_dia}</div>
                    </div>
                    <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                      <div className="chico suave">Grupos escuchando</div>
                      <div className="fuerte num" style={{ marginTop: 2 }}>{(bot.grupos_escuchando || []).length}</div>
                    </div>
                  </div>

                  {(bot.grupos_escuchando || []).length > 0 ? (
                    <div className="chico suave">
                      <strong>Grupos activos:</strong> {(bot.grupos_escuchando || []).join(" · ")}
                    </div>
                  ) : null}

                  <div className="fila" style={{ flexWrap: "wrap", gap: 8 }}>
                    <Boton
                      tipo="primario"
                      onClick={() => mandarComando(bot.bot_id, pausado ? "reanudar" : "pausar", pausado ? "Reanudar" : "Pausar")}
                      disabled={Boolean(enviandoCmd)}
                    >
                      {pausado ? "Reanudar análisis" : "Pausar análisis"}
                    </Boton>
                    <Boton onClick={() => mandarComando(bot.bot_id, "tanda_propios", "Lanzar Picks Propios")} disabled={Boolean(enviandoCmd)}>
                      Lanzar Picks Propios ahora
                    </Boton>
                    <Boton onClick={() => mandarComando(bot.bot_id, "repasar", "Repasar últimas 6h")} disabled={Boolean(enviandoCmd)}>
                      Repasar últimas 6h
                    </Boton>
                  </div>
                </div>
              </Tarjeta>
            );
          })
        )}

        {comandos.length > 0 ? (
          <Tarjeta titulo="Historial de comandos enviados desde HQ">
            <div className="pila" style={{ gap: 8 }}>
              {comandos.slice(0, 8).map((c) => (
                <div key={c.id} className="fila entre chico" style={{ gap: 8 }}>
                  <span>
                    <code className="codigo">{c.bot_id}</code> · <code className="codigo">{c.comando}</code> · por {c.solicitado_por_nombre || "Socio"}
                    {c.respuesta ? <span className="suave"> — {c.respuesta}</span> : null}
                  </span>
                  <Insignia tono={c.estado === "ejecutado" ? "exito" : c.estado === "error" ? "critico" : "atencion"}>
                    {c.estado}
                  </Insignia>
                </div>
              ))}
            </div>
          </Tarjeta>
        ) : null}
      </div>
    </Pagina>
  );
}
