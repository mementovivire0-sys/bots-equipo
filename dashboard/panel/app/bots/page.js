"use client";

// BOTS — control en tiempo real de bots reales + gestión visual de grupos de Telegram (Activar / Quitar / Ocultar).
import { useCallback, useEffect, useState } from "react";
import AvatarGrupo from "@/components/AvatarGrupo";
import { useSesion } from "@/components/SesionContext";
import { Boton, Insignia, Pagina, Tarjeta } from "@/components/ui";
import { cargarEstadoBots, enviarComandoBot, esBotVivo, guardarGruposBot } from "@/lib/bots_hq";
import { guardarPreferencias, leerPreferencias } from "@/lib/preferencias";
import { hace } from "@/lib/formato";
import { botsAtrasados, estadoVersionBot, ultimasVersiones } from "@/lib/versiones_bots";

function extraerIdDeTexto(texto) {
  const m = String(texto || "").match(/-?\d{6,16}/);
  return m ? Number(m[0]) : null;
}

const CANALES_PROPIOS_BOT = ["apuestas ia", "analista de picks ia", "picks propios ia"];

export default function Bots() {
  const { usuario, supabaseActivo } = useSesion();
  const [botsReales, setBotsReales] = useState([]);
  const [comandos, setComandos] = useState([]);
  const [gruposConfig, setGruposConfig] = useState({});
  const [gruposError, setGruposError] = useState(false);
  const [gruposErrorMensaje, setGruposErrorMensaje] = useState("");
  const [errorCarga, setErrorCarga] = useState("");
  const [gruposOcultos, setGruposOcultos] = useState([]);
  const [verOcultos, setVerOcultos] = useState(false);
  const [busquedaGrupo, setBusquedaGrupo] = useState({});
  const [nuevoLinkGrupo, setNuevoLinkGrupo] = useState({});
  const [guardandoGrupos, setGuardandoGrupos] = useState("");
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState(null); // { tipo: "exito" | "critico" | "aviso", texto: string }
  const [enviandoCmd, setEnviandoCmd] = useState({});

  useEffect(() => {
    setGruposOcultos(leerPreferencias(usuario?.id).gruposOcultos || []);
  }, [usuario?.id]);

  const refrescar = useCallback(async () => {
    if (!supabaseActivo) return;
    setCargando(true);
    const res = await cargarEstadoBots();
    if (res.ok) {
      setErrorCarga("");
      setBotsReales(res.bots);
      setComandos(res.comandos);
      setGruposError(Boolean(res.gruposError));
      setGruposErrorMensaje(res.gruposErrorMensaje || "");
      if (!res.gruposError) {
        setGruposConfig(res.gruposConfig || {});
      }
    } else {
      setErrorCarga(res.error || "No se pudo consultar el estado de los bots.");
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
    setEnviandoCmd((prev) => ({ ...prev, [botId]: comando }));
    setAviso(null);
    const r = await enviarComandoBot({ botId, comando, usuario });
    if (r.ok) {
      setAviso({
        tipo: "exito",
        texto: `Comando «${etiqueta}» enviado a ${botId}. El bot lo ejecutará en ≤30 s.`,
      });
      await refrescar();
    } else {
      setAviso({
        tipo: "critico",
        texto: r.error || "No se pudo enviar el comando.",
      });
    }
    setEnviandoCmd((prev) => {
      const next = { ...prev };
      delete next[botId];
      return next;
    });
  }

  async function toggleGrupo(botId, chatId) {
    if (gruposError) {
      setAviso({
        tipo: "aviso",
        texto: "No se puede modificar la lista de grupos mientras exista un error leyendo la configuración actual.",
      });
      return;
    }
    const actuales = gruposConfig[botId] || [];
    const existe = actuales.includes(chatId);
    const siguientes = existe ? actuales.filter((id) => id !== chatId) : [...actuales, chatId];
    setGuardandoGrupos(botId);
    setAviso(null);
    const r = await guardarGruposBot({ botId, gruposIds: siguientes, usuario });
    if (r.ok) {
      setGruposConfig((prev) => ({ ...prev, [botId]: r.gruposIds }));
      setAviso({
        tipo: "exito",
        texto: existe
          ? "Grupo quitado de la escucha del equipo. En ≤30 s el bot dejará de escucharlo."
          : "Grupo activado para todo el equipo. En ≤30 s el bot empezará a escucharlo y analizará sus mensajes recientes.",
      });
    } else {
      setAviso({
        tipo: "critico",
        texto: r.error || "No se pudo guardar la selección de grupos.",
      });
    }
    setGuardandoGrupos("");
  }

  function toggleOcultarGrupo(chatId) {
    const yaOculto = gruposOcultos.includes(chatId);
    const siguientes = yaOculto ? gruposOcultos.filter((id) => id !== chatId) : [...gruposOcultos, chatId];
    setGruposOcultos(siguientes);
    guardarPreferencias(usuario?.id, { gruposOcultos: siguientes });
  }

  async function agregarGrupoPorLink(botId) {
    if (gruposError) {
      setAviso({
        tipo: "aviso",
        texto: "Reintenta cargar la configuración de grupos antes de añadir uno nuevo.",
      });
      return;
    }
    const raw = (nuevoLinkGrupo[botId] || "").trim();
    const id = extraerIdDeTexto(raw);
    if (!id) {
      setAviso({
        tipo: "aviso",
        texto: "Pega un enlace de Telegram Web (ej. https://web.telegram.org/a/#-100...) o un ID numérico.",
      });
      return;
    }
    const actuales = gruposConfig[botId] || [];
    if (actuales.includes(id)) {
      setAviso({ tipo: "aviso", texto: "Ese grupo ya está activado." });
      setNuevoLinkGrupo((prev) => ({ ...prev, [botId]: "" }));
      return;
    }
    setGuardandoGrupos(botId);
    setAviso(null);
    const r = await guardarGruposBot({ botId, gruposIds: [...actuales, id], usuario });
    if (r.ok) {
      setGruposConfig((prev) => ({ ...prev, [botId]: r.gruposIds }));
      setNuevoLinkGrupo((prev) => ({ ...prev, [botId]: "" }));
      setAviso({
        tipo: "exito",
        texto: `Grupo ${id} activado para la escucha del equipo. En ≤30 s el bot se conectará y analizará sus últimos mensajes.`,
      });
    } else {
      setAviso({
        tipo: "critico",
        texto: r.error || "No se pudo activar el grupo.",
      });
    }
    setGuardandoGrupos("");
  }

  const ultimas = ultimasVersiones(botsReales);
  const atrasados = botsAtrasados(botsReales);

  return (
    <Pagina
      titulo="Bots"
      subtitulo="Control en tiempo real y gestión visual de grupos de Telegram en 1 clic"
      ancho="ancha"
      acciones={
        <>
          <Boton onClick={refrescar} disabled={cargando}>{cargando ? "Actualizando…" : "Actualizar"}</Boton>
          <Boton tipo="primario" href="/senales">Ver señales</Boton>
        </>
      }
    >
      <div className="pila">
        {errorCarga ? (
          <div className="banner critico">
            <div className="crece">
              <p className="fuerte" style={{ margin: 0 }}>Error cargando estado de los bots</p>
              <p className="chico" style={{ margin: "4px 0 0" }}>{errorCarga}</p>
            </div>
            <Boton onClick={refrescar} disabled={cargando}>Reintentar</Boton>
          </div>
        ) : null}

        {aviso?.texto ? (
          <div className={`banner ${aviso.tipo || "exito"}`}>
            <div className="crece">
              <p style={{ margin: 0 }}>
                <strong>{aviso.tipo === "critico" ? "Error:" : aviso.tipo === "aviso" ? "Aviso:" : "Listo:"}</strong>{" "}
                {aviso.texto}
              </p>
            </div>
            <Boton tipo="plano" onClick={() => setAviso(null)}>Cerrar</Boton>
          </div>
        ) : null}

        {atrasados.length > 0 ? (
          <div className="banner aviso">
            <div className="crece">
              <p className="fuerte" style={{ margin: 0 }}>
                {atrasados.length === 1 ? "Hay un bot atrasado" : `Hay ${atrasados.length} bots atrasados`}
              </p>
              {atrasados.map(({ bot, v }) => (
                <p key={bot.bot_id} className="chico" style={{ margin: "4px 0 0" }}>
                  {bot.nombre} corre v{v.version} y la última aprobada es v{v.ultima}. {v.actualizacion.texto}
                </p>
              ))}
            </div>
          </div>
        ) : null}

        {botsReales.length === 0 ? (
          <Tarjeta titulo={errorCarga ? "No se pudo conectar con Supabase" : "Sin bots conectados todavía"}>
            <p className="suave" style={{ margin: 0, lineHeight: 1.6 }}>
              {errorCarga
                ? "Revisa tu conexión o pulsa Reintentar para volver a consultar el estado de los bots."
                : <>Todavía no hay ningún bot encendido enviando señal de vida a HeadQuarters. En cuanto enciendas <code className="codigo">bots/analista_apuestas/</code> con tus claves de Telegram, IA y Supabase, aparecerá aquí automáticamente en menos de 30 segundos.</>}
            </p>
          </Tarjeta>
        ) : (
          botsReales.map((bot) => {
            const vivo = esBotVivo(bot.ultimo_latido);
            const ver = estadoVersionBot(bot, ultimas);
            const pausado = bot.estado === "pausado";
            const disponibles = (Array.isArray(bot.grupos_disponibles) ? bot.grupos_disponibles : []).filter((g) => {
              const nm = String(g.nombre || "").toLowerCase();
              return !CANALES_PROPIOS_BOT.some((p) => nm.includes(p));
            });
            const activosIds = gruposConfig[bot.bot_id] || [];
            const filtroTxt = (busquedaGrupo[bot.bot_id] || "").trim().toLowerCase();
            const visibles = disponibles.filter((g) => {
              const gid = Number(g.id);
              const estaOculto = gruposOcultos.includes(gid) && !activosIds.includes(gid);
              if (estaOculto && !verOcultos) return false;
              return !filtroTxt || String(g.nombre || "").toLowerCase().includes(filtroTxt) || String(g.id).includes(filtroTxt);
            });
            const ordenados = [...visibles].sort((a, b) => {
              const aOn = activosIds.includes(Number(a.id)) ? 0 : 1;
              const bOn = activosIds.includes(Number(b.id)) ? 0 : 1;
              if (aOn !== bOn) return aOn - bOn;
              return String(a.nombre || "").localeCompare(String(b.nombre || ""));
            });

            return (
              <Tarjeta
                key={bot.bot_id}
                titulo={bot.nombre}
                accion={
                  <div className="fila" style={{ gap: 8 }}>
                    <span className="codigo chico" title={ver.commit ? `commit ${ver.commit}` : undefined}>v{bot.version}</span>
                    <Insignia tono={ver.tono}>{ver.atrasado ? "Atrasado" : ver.etiqueta}</Insignia>
                    <Insignia tono={vivo ? (pausado ? "atencion" : "exito") : "critico"}>
                      {vivo ? (pausado ? "En pausa" : "Vivo") : "Sin señal reciente"}
                    </Insignia>
                  </div>
                }
              >
                <div className="pila" style={{ gap: 14 }}>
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

                  <div
                    className="fila"
                    style={{ gap: 10, flexWrap: "wrap", padding: 10, borderRadius: 10, border: "1px solid var(--borde)" }}
                  >
                    <div className="crece" style={{ minWidth: 220 }}>
                      <div className="chico suave">Versión</div>
                      <div className="fuerte" style={{ marginTop: 2 }}>
                        v{ver.version}
                        {ver.commit ? <span className="chico tenue num"> · {ver.commit}</span> : null}
                        {ver.atrasado ? <span className="chico" style={{ color: "var(--critico-texto)" }}> · la última aprobada es v{ver.ultima}</span> : null}
                      </div>
                      <div className="chico suave" style={{ marginTop: 4 }}>{ver.actualizacion.texto}</div>
                    </div>
                    <Insignia tono={ver.actualizacion.tono}>
                      {ver.modo === "automatico" ? "Se actualiza solo" : "Se actualiza a mano"}
                    </Insignia>
                  </div>

                  <div className="fila" style={{ flexWrap: "wrap", gap: 8 }}>
                    <Boton
                      tipo="primario"
                      onClick={() => mandarComando(bot.bot_id, pausado ? "reanudar" : "pausar", pausado ? "Reanudar" : "Pausar")}
                      disabled={Boolean(enviandoCmd[bot.bot_id])}
                    >
                      {enviandoCmd[bot.bot_id] === (pausado ? "reanudar" : "pausar")
                        ? "Enviando…"
                        : pausado
                          ? "Reanudar análisis"
                          : "Pausar análisis"}
                    </Boton>
                    <Boton
                      onClick={() => mandarComando(bot.bot_id, "tanda_propios", "Lanzar Picks Propios")}
                      disabled={Boolean(enviandoCmd[bot.bot_id])}
                    >
                      {enviandoCmd[bot.bot_id] === "tanda_propios" ? "Enviando…" : "Lanzar Picks Propios ahora"}
                    </Boton>
                    <Boton
                      onClick={() => mandarComando(bot.bot_id, "repasar", "Repasar últimas 6h")}
                      disabled={Boolean(enviandoCmd[bot.bot_id])}
                    >
                      {enviandoCmd[bot.bot_id] === "repasar" ? "Enviando…" : "Repasar últimas 6h"}
                    </Boton>
                  </div>

                  <div style={{ paddingTop: 14, borderTop: "1px solid var(--borde)" }}>
                    <div className="fila entre" style={{ marginBottom: 8, flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <div className="fuerte">Grupos y canales de Telegram</div>
                        <div className="chico suave">
                          <strong>Activar / Quitar</strong> cambia la <strong>Escucha del equipo</strong> (afecta a todos los socios).{" "}
                          <strong>Ocultar solo aquí</strong> esconde el grupo únicamente en tu navegador.
                        </div>
                      </div>
                      <div className="fila" style={{ gap: 8 }}>
                        {gruposOcultos.length > 0 ? (
                          <Boton onClick={() => setVerOcultos((v) => !v)}>
                            {verOcultos ? "Esconder ocultos" : `Ver ocultos (${gruposOcultos.length})`}
                          </Boton>
                        ) : null}
                        <Insignia tono="info">{activosIds.length} en escucha del equipo</Insignia>
                      </div>
                    </div>

                    {gruposError ? (
                      <div className="banner aviso" style={{ marginBottom: 10 }}>
                        <div className="crece">
                          <p className="fuerte" style={{ margin: 0 }}>
                            No se pudo leer la configuración actual de grupos
                          </p>
                          <p className="chico" style={{ margin: "3px 0 0" }}>
                            Los botones Activar/Quitar y Añadir grupo están deshabilitados para evitar sobrescribir o borrar grupos activos accidentalmente.
                            {gruposErrorMensaje ? ` (${gruposErrorMensaje})` : ""}
                          </p>
                        </div>
                        <Boton onClick={refrescar} disabled={cargando}>Reintentar</Boton>
                      </div>
                    ) : null}

                    <div className="fila" style={{ gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
                      <input
                        className="campo"
                        style={{ flex: "1 1 260px" }}
                        placeholder="Pega enlace de Telegram (https://web.telegram.org/a/#-100...) o ID del grupo"
                        value={nuevoLinkGrupo[bot.bot_id] || ""}
                        onChange={(e) => setNuevoLinkGrupo((prev) => ({ ...prev, [bot.bot_id]: e.target.value }))}
                        disabled={gruposError}
                      />
                      <Boton
                        tipo="primario"
                        onClick={() => agregarGrupoPorLink(bot.bot_id)}
                        disabled={gruposError || guardandoGrupos === bot.bot_id}
                      >
                        Añadir grupo
                      </Boton>
                    </div>

                    {disponibles.length > 0 ? (
                      <>
                        <input
                          className="campo"
                          style={{ marginBottom: 8 }}
                          placeholder={`Buscar entre los ${visibles.length} grupos visibles…`}
                          value={busquedaGrupo[bot.bot_id] || ""}
                          onChange={(e) => setBusquedaGrupo((prev) => ({ ...prev, [bot.bot_id]: e.target.value }))}
                        />
                        <div style={{ maxHeight: 280, overflowY: "auto", border: "1px solid var(--borde)", borderRadius: 10 }}>
                          {ordenados.map((g) => {
                            const gid = Number(g.id);
                            const activoPorHq = activosIds.includes(gid);
                            const oculto = gruposOcultos.includes(gid);
                            return (
                              <div
                                key={gid}
                                className="fila entre lista-item-interactivo"
                                style={{
                                  padding: "9px 12px",
                                  borderBottom: "1px solid var(--borde)",
                                  background: activoPorHq ? "rgba(16, 185, 129, 0.06)" : "transparent",
                                  gap: 10,
                                }}
                              >
                                <div className="fila" style={{ gap: 10, minWidth: 0 }}>
                                  <AvatarGrupo nombre={g.nombre} avatarUrl={g.avatar_url} />
                                  <div style={{ minWidth: 0 }}>
                                    <div className="fuerte chico" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                      {g.nombre}
                                    </div>
                                    <div className="chico tenue num">
                                      {g.tipo || "Grupo"} · {gid}
                                      {activoPorHq ? " · Escucha del equipo" : ""}
                                    </div>
                                  </div>
                                </div>
                                <div className="fila" style={{ gap: 6 }}>
                                  {!activoPorHq ? (
                                    <Boton
                                      onClick={() => toggleOcultarGrupo(gid)}
                                      title="Solo cambia tu vista local en este navegador"
                                    >
                                      {oculto ? "Mostrar" : "Ocultar solo aquí"}
                                    </Boton>
                                  ) : null}
                                  <Boton
                                    tipo={activoPorHq ? undefined : "primario"}
                                    onClick={() => toggleGrupo(bot.bot_id, gid)}
                                    disabled={gruposError || guardandoGrupos === bot.bot_id}
                                    title="Escucha del equipo (compartido con todos los socios)"
                                  >
                                    {activoPorHq ? "Quitar" : "Activar"}
                                  </Boton>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <p className="chico suave" style={{ margin: 0 }}>
                        Esperando lista de grupos del bot… mientras tanto puedes pegar el enlace del grupo arriba.
                      </p>
                    )}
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
