"use client";

// ESPEJO EN VIVO — Flashscore y WhoScored dentro de HQ.
// Un manager abre el partido en SU Chrome con la extensión «HQ Espejo» (dashboard/extension_espejo):
// la extensión lee lo que ya está en pantalla y lo manda a Supabase (espejo_partidos). Aquí se ve al
// instante (Realtime) y los bots lo leen de la misma tabla. HQ no entra a esas webs ni las raspa.
import { useEffect, useMemo, useState } from "react";
import EspejoPartido from "@/components/EspejoPartido";
import { useSesion } from "@/components/SesionContext";
import { Banner, Insignia, Pagina, Tarjeta, Vacio } from "@/components/ui";
import { ESPEJO_ACTIVO, FUENTES, crearCodigoExtension, escucharEspejo, leerEspejo, segundosDesde, textoFase } from "@/lib/espejo_hq";

const RUTA_EXTENSION = "dashboard\\extension_espejo";

function hace(s) {
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  return `hace ${Math.round(s / 3600)} h`;
}

function Conectar({ nombre }) {
  const [codigo, setCodigo] = useState("");
  const [msg, setMsg] = useState("");
  const generar = async () => {
    setMsg("Creando…");
    const r = await crearCodigoExtension(nombre);
    if (!r.ok) {
      setMsg(`⚠️ ${r.error}`);
      return;
    }
    setCodigo(r.codigo);
    try {
      await navigator.clipboard.writeText(r.codigo);
      setMsg("✅ Copiado. Pégalo en la extensión (icono de HQ en Chrome → Conectar).");
    } catch {
      setMsg("Cópialo y pégalo en la extensión (icono de HQ en Chrome → Conectar).");
    }
  };
  return (
    <Tarjeta titulo="🔌 Conectar la extensión HQ Espejo">
      <ol className="chico" style={{ margin: "0 0 10px", paddingLeft: 18 }}>
        <li>En Chrome abre <b>chrome://extensions</b>, activa <b>Modo de desarrollador</b> (arriba a la derecha).</li>
        <li>Pulsa <b>Cargar descomprimida</b> y elige la carpeta <code>{RUTA_EXTENSION}</code> del repo (en el PC de Rafa: <code>Escritorio\bots-equipo\{RUTA_EXTENSION}</code>).</li>
        <li>Pulsa <b>Generar código</b> aquí abajo y pégalo en la extensión (icono verde de HQ → Conectar).</li>
        <li>Abre cualquier partido en <b>Flashscore</b> o <b>WhoScored</b>: sale solo aquí en segundos.</li>
      </ol>
      <div className="fila envolver">
        <button type="button" className="boton primario" onClick={generar}>Generar código</button>
        {msg ? <span className="chico">{msg}</span> : null}
      </div>
      {codigo ? (
        <div className="campo" style={{ marginTop: 8 }}>
          <textarea readOnly rows={2} value={codigo} onFocus={(e) => e.target.select()} aria-label="Código de conexión" />
        </div>
      ) : null}
      <p className="chico suave" style={{ marginBottom: 0 }}>
        Cada código es una llave nueva y sirve solo para mandar partidos. La extensión solo mira las páginas de
        Flashscore y WhoScored que tú abras; nada más de tu navegador.
      </p>
    </Tarjeta>
  );
}

function Partido({ p, abierto, alternar, ahora }) {
  const seg = segundosDesde(p.actualizado);
  const vivo = p.fase === "en_vivo" || p.fase === "descanso";
  const parado = vivo && seg > 180;
  void ahora;
  return (
    <Tarjeta>
      <div className="esp-cab" onClick={alternar} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && alternar()}>
        <div className="esp-equipo">
          {p.datos && p.datos.escudos && p.datos.escudos.local ? <img src={p.datos.escudos.local} alt="" /> : null}
          <b>{p.local || "?"}</b>
        </div>
        <div className="esp-marcador">
          <div className="esp-goles">{p.goles_local ?? "-"} : {p.goles_visitante ?? "-"}</div>
          <div>
            {vivo ? <span className="esp-vivo">● {textoFase(p)}</span> : <Insignia tono={p.fase === "final" ? "" : "info"}>{textoFase(p)}</Insignia>}
          </div>
        </div>
        <div className="esp-equipo derecha">
          <b>{p.visitante || "?"}</b>
          {p.datos && p.datos.escudos && p.datos.escudos.visitante ? <img src={p.datos.escudos.visitante} alt="" /> : null}
        </div>
      </div>
      <div className="fila envolver chico suave" style={{ marginTop: 6 }}>
        <Insignia tono="info">{FUENTES[p.fuente] || p.fuente}</Insignia>
        <span>{p.liga}</span>
        <span>· {parado ? "⚠️ " : ""}actualizado {hace(seg)}{parado ? " (¿pestaña cerrada?)" : ""}</span>
        {p.url ? <a className="enlace" href={p.url} target="_blank" rel="noopener">Abrir en {FUENTES[p.fuente]} ↗</a> : null}
        <button type="button" className="boton" style={{ marginLeft: "auto" }} onClick={alternar}>{abierto ? "Ocultar" : "Ver ficha"}</button>
      </div>
      {abierto ? <div style={{ marginTop: 10 }}><EspejoPartido p={p} /></div> : null}
    </Tarjeta>
  );
}

export default function Espejo() {
  const { usuario } = useSesion();
  const [res, setRes] = useState(null);
  const [abiertos, setAbiertos] = useState({});
  const [filtro, setFiltro] = useState("todos");
  const [ahora, setAhora] = useState(0);
  const [mostrarConectar, setMostrarConectar] = useState(false);

  useEffect(() => {
    let vivo = true;
    const cargar = () => leerEspejo().then((r) => vivo && setRes(r));
    cargar();
    const parar = escucharEspejo((payload) => {
      if (!vivo) return;
      setRes((prev) => {
        const lista = (prev && prev.partidos) || [];
        if (payload.eventType === "DELETE") return { ...prev, partidos: lista.filter((x) => x.id !== payload.old.id) };
        const nuevo = payload.new;
        return { ok: true, partidos: [nuevo, ...lista.filter((x) => x.id !== nuevo.id)] };
      });
    });
    const t = setInterval(cargar, 120e3);
    const r = setInterval(() => setAhora((x) => x + 1), 5e3);
    return () => {
      vivo = false;
      parar();
      clearInterval(t);
      clearInterval(r);
    };
  }, []);

  const partidos = useMemo(() => {
    const l = ((res && res.partidos) || []).slice();
    const peso = (p) => (p.fase === "en_vivo" || p.fase === "descanso" ? 0 : p.fase === "por_empezar" ? 1 : 2);
    l.sort((a, b) => peso(a) - peso(b) || new Date(b.actualizado) - new Date(a.actualizado));
    return l.filter((p) => filtro === "todos" || (filtro === "vivo" ? peso(p) === 0 : p.fuente === filtro));
  }, [res, filtro]);
  const enVivo = ((res && res.partidos) || []).filter((p) => p.fase === "en_vivo" || p.fase === "descanso").length;
  const nombre = (usuario && (usuario.nombre || usuario.correo)) || "";

  return (
    <Pagina
      titulo="Espejo en vivo"
      insignia={enVivo ? <span className="esp-vivo" style={{ marginLeft: 8 }}>● {enVivo} en vivo</span> : null}
      subtitulo="Flashscore y WhoScored dentro de HQ: lo que abres en tu Chrome llega aquí al instante (y a los bots)."
      acciones={
        <button
          type="button"
          className={`boton${mostrarConectar ? " primario" : ""}`}
          onClick={() => setMostrarConectar((v) => !v)}
        >
          🔌 Conectar extensión
        </button>
      }
    >
      <div className="pila">
        {!ESPEJO_ACTIVO ? (
          <Banner tono="aviso" titulo="HQ no está conectado a Supabase">El espejo necesita Supabase (ver CONECTAR_SUPABASE_VERCEL.md).</Banner>
        ) : null}
        {res && !res.ok && !res.demo ? (
          <Banner tono="critico" titulo="No se pudo leer el espejo">
            {res.error}. Si dice que la tabla no existe, falta ejecutar <code>dashboard/supabase/espejo_hq.sql</code> en Supabase.
          </Banner>
        ) : null}

        {mostrarConectar ? <Conectar nombre={nombre} /> : null}

        <div className="pestanas">
          {[["todos", "Todos"], ["vivo", "En vivo"], ["flashscore", "Flashscore"], ["whoscored", "WhoScored"]].map(([k, t]) => (
            <button key={k} type="button" className={`pestana ${filtro === k ? "activa" : ""}`} onClick={() => setFiltro(k)}>{t}</button>
          ))}
        </div>

        {res === null ? <p className="suave">Cargando…</p> : null}
        {res && res.ok && !partidos.length ? (
          <Vacio
            titulo="Todavía no llegó ningún partido"
            texto="Abre un partido en Flashscore o WhoScored con la extensión HQ Espejo conectada."
            accion={
              !mostrarConectar ? (
                <button type="button" className="boton primario" onClick={() => setMostrarConectar(true)}>
                  🔌 Conectar extensión
                </button>
              ) : null
            }
          />
        ) : null}
        {partidos.map((p) => (
          <Partido key={p.id} p={p} ahora={ahora} abierto={Boolean(abiertos[p.id])} alternar={() => setAbiertos((a) => ({ ...a, [p.id]: !a[p.id] }))} />
        ))}

        <details className="tarjeta" style={{ padding: "10px 14px" }}>
          <summary className="chico suave" style={{ cursor: "pointer", fontWeight: 500 }}>
            🤖 Para los bots (información técnica)
          </summary>
          <p className="chico" style={{ margin: "10px 0 0" }}>
            Todo queda en la tabla <code>espejo_partidos</code> de Supabase (una fila por partido y fuente; <code>datos</code> trae
            incidentes, estadísticas, alineaciones con notas, jugadores, H2H y lo de WhoScored). Los bots la leen con su
            clave <i>service_role</i>, igual que <code>jugadas_hq</code>.
          </p>
        </details>
      </div>
    </Pagina>
  );
}
