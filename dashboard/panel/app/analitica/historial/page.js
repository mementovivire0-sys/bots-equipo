"use client";

// HISTORIAL DE JUGADAS — todas las jugadas que sube el lector de WhatsApp (bots/lector_jugadas → Supabase)
// y el % de acierto por mercado, liga y mes. Solo cuentan las «verificadas» ya resueltas (ganadas / (ganadas + perdidas)).
// Las «dudosas» se revisan aquí: un manager las da por buenas o las descarta.
import { useEffect, useMemo, useState } from "react";
import JugadaHQ, { TONO_RESULTADO } from "@/components/JugadaHQ";
import { useSesion } from "@/components/SesionContext";
import { Banner, Insignia, Metricas, Pagina, Tarjeta, Vacio } from "@/components/ui";
import { HQ_ACTIVO, estadisticas, grupoMercado, leerJugadas, porcentaje, revisarJugada, textoTipo } from "@/lib/jugadas_hq";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const mesDe = (j) => { const [a, m] = String(j.fecha_partido).split("-"); return `${a}-${m}`; };
const textoMes = (k) => { const [a, m] = k.split("-"); return `${MESES[+m - 1] || m} ${a}`; };

function TablaAcierto({ titulo, filas, nombre }) {
  return (
    <Tarjeta titulo={titulo} sinPadding>
      {filas.length ? (
        <table className="tabla-simple">
          <thead><tr><th>{nombre}</th><th className="num">Jugadas</th><th className="num">Ganadas</th><th className="num">Perdidas</th><th className="num">Nulas</th><th className="num">Pend.</th><th className="num">% acierto</th></tr></thead>
          <tbody>
            {filas.map((g) => (
              <tr key={g.id}>
                <td>{g.etiqueta || g.grupo}</td><td className="num">{g.total}</td><td className="num">{g.ganadas}</td><td className="num">{g.perdidas}</td>
                <td className="num">{g.nulas}</td><td className="num">{g.pendientes}</td>
                <td className="num"><b>{porcentaje(g.acierto)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="chico suave" style={{ padding: 16, margin: 0 }}>Sin jugadas resueltas todavía.</p>}
    </Tarjeta>
  );
}

export default function Historial() {
  const { usuario } = useSesion();
  const [r, setR] = useState(null);
  const [abierta, setAbierta] = useState(null);
  const [vista, setVista] = useState("todas");
  const cargar = () => leerJugadas().then(setR);
  useEffect(() => { cargar(); }, []);

  const jugadas = (r && r.jugadas) || [];
  const total = useMemo(() => estadisticas(jugadas, () => "Todas")[0], [jugadas]);
  const porMercado = useMemo(() => estadisticas(jugadas, grupoMercado), [jugadas]);
  const porLiga = useMemo(() => estadisticas(jugadas, (j) => j.liga || "Sin liga"), [jugadas]);
  const porMes = useMemo(() => estadisticas(jugadas, mesDe).sort((a, b) => b.grupo.localeCompare(a.grupo)).map((g) => ({ ...g, etiqueta: textoMes(g.grupo) })), [jugadas]);
  const dudosas = jugadas.filter((j) => j.estado === "dudosa");
  const lista = vista === "dudosas" ? dudosas : jugadas.filter((j) => j.estado !== "descartada");

  const revisar = async (j, cambios) => { await revisarJugada(j.id, cambios, usuario && usuario.id); cargar(); };

  return (
    <Pagina titulo="Historial de jugadas" volver="/analitica" ancho="ancha" subtitulo="Todas las jugadas del grupo y el % de acierto por mercado">
      <div className="pila">
        {!HQ_ACTIVO ? (
          <Banner titulo="Modo demo">El historial se llena cuando el panel está conectado a Supabase y el lector de jugadas está en marcha.</Banner>
        ) : r === null ? <p className="chico suave">Cargando…</p> : r.error ? (
          <Banner tono="aviso" titulo="No pude leer las jugadas">{r.error.includes("jugadas_hq") ? "Falta crear la tabla: ejecuta dashboard/supabase/jugadas_hq.sql en Supabase." : r.error}</Banner>
        ) : null}

        <Metricas elementos={[
          { titulo: "% acierto total", valor: porcentaje(total && total.acierto), ayuda: "ganadas / (ganadas + perdidas), solo verificadas" },
          { titulo: "Jugadas verificadas", valor: total ? total.total : 0 },
          { titulo: "Ganadas · Perdidas · Nulas", valor: total ? `${total.ganadas} · ${total.perdidas} · ${total.nulas}` : "0 · 0 · 0" },
          { titulo: "Pendientes", valor: total ? total.pendientes : 0 },
          { titulo: "Dudosas por revisar", valor: dudosas.length },
        ]} />

        <TablaAcierto titulo="% de acierto por mercado" filas={porMercado} nombre="Mercado" />
        <div className="hq-dos">
          <TablaAcierto titulo="Por liga" filas={porLiga} nombre="Liga" />
          <TablaAcierto titulo="Por mes" filas={porMes} nombre="Mes" />
        </div>

        <Tarjeta titulo="Jugadas" accion={
          <span className="fila" style={{ gap: 6 }}>
            <button type="button" className={"boton" + (vista === "todas" ? " primario" : "")} onClick={() => setVista("todas")}>Todas</button>
            <button type="button" className={"boton" + (vista === "dudosas" ? " primario" : "")} onClick={() => setVista("dudosas")}>Dudosas ({dudosas.length})</button>
          </span>
        } sinPadding>
          {!lista.length ? <Vacio titulo="Nada por aquí" texto={vista === "dudosas" ? "No hay jugadas dudosas." : "Aún no hay jugadas del grupo."} /> : (
            <table className="tabla-simple">
              <thead><tr><th>Fecha</th><th>Partido</th><th>Mercado</th><th>Estado</th><th>Resultado</th><th></th></tr></thead>
              <tbody>
                {lista.map((j) => (
                  <tr key={j.id} className={abierta === j.id ? "abierta" : ""}>
                    <td className="num">{j.fecha_partido}</td>
                    <td>{j.local} vs {j.visitante}<div className="chico suave">{j.liga}</div></td>
                    <td>{textoTipo(j)}</td>
                    <td>{j.estado === "dudosa" ? <Insignia tono="atencion">Dudosa</Insignia> : <Insignia tono="exito">Verificada</Insignia>}</td>
                    <td><Insignia tono={TONO_RESULTADO[j.resultado] || "info"}>{j.resultado}{j.marcador ? " · " + j.marcador : ""}</Insignia></td>
                    <td className="fila" style={{ gap: 6, justifyContent: "flex-end" }}>
                      <button type="button" className="boton plano" onClick={() => setAbierta(abierta === j.id ? null : j.id)}>{abierta === j.id ? "Cerrar" : "Ver"}</button>
                      {j.estado === "dudosa" ? (
                        <>
                          <button type="button" className="boton" onClick={() => revisar(j, { estado: "verificada" })}>✓ Es correcta</button>
                          <button type="button" className="boton plano" onClick={() => revisar(j, { estado: "descartada" })}>Descartar</button>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {abierta ? <div style={{ padding: 16 }}><JugadaHQ j={jugadas.find((x) => x.id === abierta)} conPartido={false} /></div> : null}
        </Tarjeta>
      </div>
    </Pagina>
  );
}
