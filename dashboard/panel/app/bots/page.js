"use client";

// BOTS (Shopify: Products) — centro de control real en la nube (Supabase) + catálogo de bots del equipo.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Tabla from "@/components/Tabla";
import { useSesion } from "@/components/SesionContext";
import { Boton, Insignia, Miniatura, Pagina, Tarjeta } from "@/components/ui";
import { BOTS, AHORA } from "@/lib/demo";
import { cargarEstadoBots, enviarComandoBot, esBotVivo } from "@/lib/bots_hq";
import { dinero, hace } from "@/lib/formato";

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

  const analista = botsReales.find((b) => b.bot_id === "analista_apuestas");
  const analistaVivo = esBotVivo(analista?.ultimo_latido);
  const analistaPausado = analista?.estado === "pausado";

  async function mandarComando(comando, etiqueta) {
    setEnviandoCmd(comando);
    setAviso("");
    const r = await enviarComandoBot({ botId: "analista_apuestas", comando, usuario });
    if (r.ok) {
      setAviso(`Comando «${etiqueta}» enviado. El bot lo ejecutará en su próximo latido (≤30 s).`);
      await refrescar();
    } else {
      setAviso(r.error || "No se pudo enviar el comando.");
    }
    setEnviandoCmd("");
  }

  return (
    <Pagina
      titulo="Bots"
      subtitulo="Control remoto en tiempo real vía Supabase (Opción B · 24/7 en la nube)"
      ancho="ancha"
      acciones={
        <>
          <Boton onClick={refrescar} disabled={cargando}>{cargando ? "Actualizando…" : "Actualizar estado"}</Boton>
          <Boton tipo="primario" href="/senales">Ver señales en vivo</Boton>
        </>
      }
    >
      {/* Panel en vivo del Analista de apuestas conectado por Supabase */}
      <Tarjeta
        titulo="Analista de apuestas · Conexión en la nube"
        accion={
          analista ? (
            <Insignia tono={analistaVivo ? (analistaPausado ? "atencion" : "exito") : "critico"}>
              {analistaVivo ? (analistaPausado ? "En pausa" : "Vivo") : "Sin señal reciente"}
            </Insignia>
          ) : (
            <Insignia tono="atencion">Esperando primer latido</Insignia>
          )
        }
        style={{ marginBottom: 16 }}
      >
        {analista ? (
          <div className="pila" style={{ gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
              <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                <div className="chico suave">Último latido</div>
                <div className="fuerte num" style={{ marginTop: 2 }}>{hace(analista.ultimo_latido, new Date().toISOString())}</div>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                <div className="chico suave">Motor IA</div>
                <div className="fuerte" style={{ marginTop: 2 }}>{analista.motor_ia || "—"}</div>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                <div className="chico suave">Análisis hoy</div>
                <div className="fuerte num" style={{ marginTop: 2 }}>{analista.picks_hoy} / {analista.max_analisis_dia}</div>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: "var(--fondo-suave)", border: "1px solid var(--borde)" }}>
                <div className="chico suave">Grupos escuchando</div>
                <div className="fuerte num" style={{ marginTop: 2 }}>{(analista.grupos_escuchando || []).length}</div>
              </div>
            </div>

            <div className="fila" style={{ flexWrap: "wrap", gap: 8 }}>
              <Boton
                tipo="primario"
                onClick={() => mandarComando(analistaPausado ? "reanudar" : "pausar", analistaPausado ? "Reanudar" : "Pausar")}
                disabled={Boolean(enviandoCmd)}
              >
                {analistaPausado ? "Reanudar análisis" : "Pausar análisis"}
              </Boton>
              <Boton onClick={() => mandarComando("tanda_propios", "Lanzar Picks Propios")} disabled={Boolean(enviandoCmd)}>
                Lanzar Picks Propios ahora
              </Boton>
              <Boton onClick={() => mandarComando("repasar", "Repasar últimas 6h")} disabled={Boolean(enviandoCmd)}>
                Repasar últimas 6h
              </Boton>
            </div>
          </div>
        ) : (
          <div className="pila" style={{ gap: 8 }}>
            <p className="suave" style={{ margin: 0 }}>
              HeadQuarters ya tiene las tablas en vivo en Supabase (<code className="codigo">bots_estado</code>,{" "}
              <code className="codigo">senales_hq</code> y <code className="codigo">bots_comandos</code>). En cuanto despliegues{" "}
              <code className="codigo">bots/analista_apuestas/</code> en Railway/Render (guía{" "}
              <code className="codigo">DESPLEGAR_NUBE.md</code>) con tus variables de entorno, el bot aparecerá aquí como{" "}
              <strong>Vivo</strong> en menos de 30 segundos.
            </p>
            <div className="fila" style={{ flexWrap: "wrap", gap: 8 }}>
              <Boton onClick={() => mandarComando("tanda_propios", "Lanzar Picks Propios")} disabled={!usuario || Boolean(enviandoCmd)}>
                Dejar comando de prueba en cola
              </Boton>
              <Boton href="/senales/analista-craft">Abrir Maqueta C.R.A.F.T.</Boton>
            </div>
          </div>
        )}

        {aviso ? <p className="chico" style={{ marginTop: 10, marginBottom: 0 }}>{aviso}</p> : null}

        {comandos.length > 0 ? (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--borde)" }}>
            <div className="chico fuerte" style={{ marginBottom: 6 }}>Últimos comandos enviados desde HQ</div>
            <div className="pila" style={{ gap: 6 }}>
              {comandos.slice(0, 5).map((c) => (
                <div key={c.id} className="fila entre chico" style={{ gap: 8 }}>
                  <span>
                    <code className="codigo">{c.comando}</code> · por {c.solicitado_por_nombre || "Socio"}
                    {c.respuesta ? <span className="suave"> — {c.respuesta}</span> : null}
                  </span>
                  <Insignia tono={c.estado === "ejecutado" ? "exito" : c.estado === "error" ? "critico" : "atencion"}>
                    {c.estado}
                  </Insignia>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Tarjeta>

      <Tabla
        id="tabla-bots"
        filas={BOTS.map((b) =>
          b.id === "analista_apuestas" && analista
            ? {
                ...b,
                estado: analistaPausado ? "Borrador" : "Activo",
                vivo: analistaVivo,
                latido: analista.ultimo_latido,
                version: analista.version || b.version,
              }
            : b
        )}
        buscarEn={["nombre", "duenio", "area"]}
        enlace={(b) => `/bots/${b.id}`}
        accionesMasivas={["Encender", "Apagar", "Archivar"]}
        pestanas={[
          { titulo: "Todos" },
          { titulo: "Activos", filtro: (b) => b.estado === "Activo" },
          { titulo: "Borradores", filtro: (b) => b.estado === "Borrador" },
          { titulo: "Archivados", filtro: (b) => b.estado === "Archivado" },
        ]}
        columnas={[
          { clave: "nombre", titulo: "Bot", render: (b) => (
              <Link href={`/bots/${b.id}`} className="fila" style={{ gap: 12 }}>
                <Miniatura texto={b.nombre} />
                <span className="fuerte">{b.nombre}</span>
              </Link>
            ) },
          { clave: "estado", titulo: "Estado", render: (b) => <Insignia>{b.estado}</Insignia> },
          { clave: "vivo", titulo: "Señal de vida", render: (b) =>
              b.estado === "Archivado" ? <span className="tenue">—</span> : (
                <span className="fila">
                  {b.vivo ? <span className="latido" /> : <span style={{ width: 8, height: 8, borderRadius: 4, background: "#b5b5b5" }} />}
                  <span className={b.vivo ? "" : "suave"}>{b.latido ? hace(b.latido, AHORA) : "nunca"}</span>
                </span>
              ) },
          { clave: "area", titulo: "Área" },
          { clave: "version", titulo: "Versión", render: (b) => <span className="codigo">v{b.version}</span> },
          { clave: "duenio", titulo: "Último en tocarlo" },
          { clave: "estrategias", titulo: "Estrategias", derecha: true },
          { clave: "beneficioMes", titulo: "Beneficio (mes)", derecha: true, render: (b) => <span className={b.beneficioMes >= 0 ? "" : "baja"}>{dinero(b.beneficioMes)}</span> },
        ]}
      />
    </Pagina>
  );
}
