"use client";

// JUGADA DEL DÍA — cada partido con su tarjeta en vivo (ESPN), 🔎 Flashscore / WhoScored, 🌐 mini navegador
// y 📊 estadísticas de 4 pestañas. Traído de la «Jugada del día» de la central de ASIGNADORbot (v1.7.244–v1.7.260).
// Los partidos elegidos se guardan en este navegador ("jugadaDelDiaHQ"). También se puede abrir con
// /analitica/jugada-del-dia?local=…&visitante=…&fecha=AAAA-MM-DD&tipo=over&linea=2.5 (lo añade solo).
// v0.8.0: arriba salen SOLAS las jugadas del día que sube el lector de WhatsApp (bots/lector_jugadas → Supabase).
import { useEffect, useState } from "react";
import PartidoVivo from "@/components/PartidoVivo";
import JugadaHQ from "@/components/JugadaHQ";
import { HQ_ACTIVO, leerJugadas } from "@/lib/jugadas_hq";
import MiniNavegador, { MN_PIEZAS, mnGuardar, mnLeer, mnNorm, mnRellena } from "@/components/MiniNavegador";
import { Banner, Pagina, Tarjeta, Vacio } from "@/components/ui";
import { MERCADOS } from "@/lib/mercados";

const CLAVE = "jugadaDelDiaHQ";
const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const idDe = (p) => [p.local, p.visitante, p.fecha].join("|").toLowerCase().normalize("NFKD").replace(/[^a-z0-9|]+/g, "-");

function leer() {
  try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; }
}

function WebFija({ ejemplo }) {
  const [t, setT] = useState("");
  const [ok, setOk] = useState("");
  useEffect(() => setT(mnLeer().fija || ""), []);
  const vista = mnNorm(mnRellena(t, ejemplo));
  const guardar = (valor) => {
    if (valor && !mnNorm(valor)) { setOk("⚠️ Esa dirección no es válida."); return; }
    mnGuardar({ fija: valor });
    setOk(valor ? "✅ Guardada. Los mini navegadores la abrirán solos." : "✅ Sin web fija.");
  };
  return (
    <div>
      <p className="chico suave" style={{ marginTop: 0 }}>
        Se abre sola al desplegar el mini navegador de un partido (si no tiene ya otra web) y con el botón 🏠.
        Para que caiga directo en el partido, pon en la dirección las piezas de la tarjeta (clic para añadirlas):
      </p>
      <div className="fila envolver" style={{ margin: "8px 0" }}>
        {MN_PIEZAS.map((k) => (
          <button key={k} type="button" className="boton" onClick={() => setT((x) => x + `{${k}}`)}>{`{${k}}`}</button>
        ))}
      </div>
      <div className="fila">
        <div className="campo">
          <input value={t} onChange={(e) => setT(e.target.value)} placeholder="https://www.ejemplo.com/buscar?q={local} {visitante}" aria-label="Web fija" />
        </div>
        <button type="button" className="boton primario" onClick={() => guardar(t.trim())}>Guardar</button>
        <button type="button" className="boton" onClick={() => { setT(""); guardar(""); }}>Quitar</button>
      </div>
      <p className="chico suave">
        Así quedaría con <b>{ejemplo.local} vs {ejemplo.visitante}</b>: {vista ? <a className="enlace" href={vista} target="_blank" rel="noopener">{vista}</a> : "—"}
      </p>
      {ok ? <p className="chico">{ok}</p> : null}
      <p className="chico suave" style={{ marginBottom: 0 }}>Lo que navegas se queda solo en este navegador: el panel no lo guarda ni lo envía.</p>
    </div>
  );
}

export default function JugadaDelDia() {
  const [partidos, setPartidos] = useState([]);
  const [listo, setListo] = useState(false);
  const [fecha, setFecha] = useState("");
  const [deEspn, setDeEspn] = useState(null);
  const [form, setForm] = useState({ local: "", visitante: "", tipo: "ganador_local", linea: "2.5" });
  const [delGrupo, setDelGrupo] = useState(null);   // jugadas de hoy del lector (null = cargando)

  useEffect(() => {
    let vivo = true;
    const cargar = () => leerJugadas({ desde: hoy() }).then((r) => vivo && setDelGrupo(r));
    cargar();
    const t = setInterval(cargar, 5 * 60e3);        // el lector mira el grupo cada 15 min
    return () => { vivo = false; clearInterval(t); };
  }, []);
  const hoyGrupo = ((delGrupo && delGrupo.jugadas) || []).filter((j) => j.fecha_partido === hoy() && j.estado !== "descartada");
  const dudosas = hoyGrupo.filter((j) => j.estado === "dudosa").length;

  const guardar = (lista) => { setPartidos(lista); try { localStorage.setItem(CLAVE, JSON.stringify(lista)); } catch { /* sin localStorage */ } };
  const anadir = (p, lista) => {
    const n = { local: p.local.trim(), visitante: p.visitante.trim(), fecha: p.fecha, tipo: p.tipo || "otro", linea: p.linea || "" };
    if (!n.local || !n.visitante || !/^\d{4}-\d{2}-\d{2}$/.test(n.fecha)) return lista;
    n.id = idDe(n);
    return [n, ...lista.filter((x) => x.id !== n.id)];
  };

  useEffect(() => {
    let lista = leer();
    const q = new URLSearchParams(window.location.search);
    if (q.get("local") && q.get("visitante")) lista = anadir({ local: q.get("local"), visitante: q.get("visitante"), fecha: q.get("fecha") || hoy(), tipo: q.get("tipo"), linea: q.get("linea") }, lista);
    guardar(lista);
    setFecha(hoy());
    setListo(true);
  }, []);

  useEffect(() => {   // partidos de fútbol de ESPN de ese día, para elegir sin escribir
    if (!fecha) return;
    let vivo = true;
    setDeEspn(null);
    fetch("/api/partido?dia=" + fecha).then((r) => r.json()).then((j) => vivo && setDeEspn(j.ok ? j.partidos : [])).catch(() => vivo && setDeEspn([]));
    return () => { vivo = false; };
  }, [fecha]);

  const m = MERCADOS.find((x) => x.tipo === form.tipo);
  const ejemplo = partidos[0] ? { ...partidos[0], liga: "", hora: "", mercado: "" } : { local: "Aston Villa", visitante: "PSG", liga: "Champions League", fecha: hoy(), hora: "21:00", mercado: "1X2" };

  return (
    <Pagina titulo="Jugada del día" subtitulo="Partido en vivo con datos de ESPN (gratis), estadísticas y mini navegador">
      <div className="pila">
        {/* v0.8.0: las jugadas del grupo, solas (lector de WhatsApp + DeepSeek, comprobadas en ESPN) */}
        {!HQ_ACTIVO ? (
          <Banner titulo="Jugadas automáticas del grupo">Se verán aquí cuando el panel esté conectado a Supabase (modo demo ahora).</Banner>
        ) : delGrupo === null ? (
          <p className="chico suave">Cargando las jugadas de hoy del grupo…</p>
        ) : delGrupo.error ? (
          <Banner tono="aviso" titulo="No pude leer las jugadas del grupo">{delGrupo.error.includes("jugadas_hq") ? "Falta crear la tabla: ejecuta dashboard/supabase/jugadas_hq.sql en Supabase." : delGrupo.error}</Banner>
        ) : !hoyGrupo.length ? (
          <Banner titulo="Hoy aún no hay jugada del grupo">El lector mira el grupo cada 15 min de 7:00 a 15:00. Mientras, puedes añadir un partido a mano.</Banner>
        ) : (
          <>
            {dudosas ? (
              <Banner tono="aviso" titulo={`${dudosas} jugada${dudosas > 1 ? "s" : ""} dudosa${dudosas > 1 ? "s" : ""} por revisar`}
                accion={<a className="boton" href="/analitica/historial">Revisar</a>}>No cuentan en las estadísticas hasta que un manager las dé por buenas.</Banner>
            ) : null}
            {hoyGrupo.map((j) => <JugadaHQ key={j.id} j={j} />)}
          </>
        )}

        <Tarjeta titulo="Añadir partido">
          <div className="fila envolver" style={{ alignItems: "flex-end", gap: 10 }}>
            <label style={{ minWidth: 150 }}>
              <span className="etiqueta">Fecha</span>
              <div className="campo"><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
            </label>
            <label style={{ flex: 1, minWidth: 260 }}>
              <span className="etiqueta">Elegir de ESPN</span>
              <div className="campo">
                <select value="" onChange={(e) => { const p = (deEspn || [])[+e.target.value]; if (p) setForm((f) => ({ ...f, local: p.local, visitante: p.visitante })); }}>
                  <option value="">{deEspn === null ? "Cargando partidos…" : deEspn.length ? `${deEspn.length} partidos ese día — elige uno` : "ESPN no trae partidos ese día"}</option>
                  {(deEspn || []).map((p, i) => (
                    <option key={p.id} value={i}>
                      {new Date(p.inicio).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })} · {p.local} vs {p.visitante}{p.estado === "in" ? " · en vivo" : p.estado === "post" ? " · terminado" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </label>
          </div>
          <div className="fila envolver" style={{ alignItems: "flex-end", gap: 10, marginTop: 10 }}>
            <label style={{ flex: 1, minWidth: 150 }}>
              <span className="etiqueta">Local</span>
              <div className="campo"><input value={form.local} onChange={(e) => setForm({ ...form, local: e.target.value })} placeholder="Real Madrid" /></div>
            </label>
            <label style={{ flex: 1, minWidth: 150 }}>
              <span className="etiqueta">Visitante</span>
              <div className="campo"><input value={form.visitante} onChange={(e) => setForm({ ...form, visitante: e.target.value })} placeholder="Barcelona" /></div>
            </label>
            <label style={{ minWidth: 190 }}>
              <span className="etiqueta">Nuestra jugada</span>
              <div className="campo">
                <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                  {MERCADOS.map((x) => <option key={x.tipo} value={x.tipo}>{x.texto}</option>)}
                </select>
              </div>
            </label>
            {m && m.linea ? (
              <label style={{ width: 90 }}>
                <span className="etiqueta">Línea</span>
                <div className="campo"><input value={form.linea} onChange={(e) => setForm({ ...form, linea: e.target.value })} inputMode="decimal" /></div>
              </label>
            ) : null}
            <button type="button" className="boton primario" disabled={!form.local.trim() || !form.visitante.trim()}
              onClick={() => { guardar(anadir({ ...form, fecha }, partidos)); setForm({ ...form, local: "", visitante: "" }); }}>
              Añadir
            </button>
          </div>
        </Tarjeta>

        {/* v0.7.4: Rafa, 8 dic «haz que el mini navegador igual aparezca»: uno general, siempre visible,
            plegado por defecto para no saturar la vista. Los de cada partido siguen dentro de su tarjeta. */}
        {listo ? (
          <Tarjeta>
            <MiniNavegador id="general" info={{ ...ejemplo, liga: "", hora: "", mercado: "" }} abiertoPorDefecto={false} />
          </Tarjeta>
        ) : null}

        {listo && !partidos.length ? (
          <Tarjeta>
            <Vacio titulo="Sin partidos todavía" texto="Elige un partido de ESPN o escribe los equipos, marca nuestra jugada y pulsa Añadir." />
          </Tarjeta>
        ) : null}
        {partidos.map((p) => (
          <PartidoVivo key={p.id} partido={p} onQuitar={() => guardar(partidos.filter((x) => x.id !== p.id))} />
        ))}

        {listo ? (
          <details className="tarjeta" style={{ padding: "10px 14px" }}>
            <summary className="chico suave" style={{ cursor: "pointer", fontWeight: 500 }}>
              ⚙️ Ajustes del mini navegador (web fija)
            </summary>
            <div style={{ marginTop: 10 }}>
              <WebFija ejemplo={ejemplo} />
            </div>
          </details>
        ) : null}
      </div>
    </Pagina>
  );
}
