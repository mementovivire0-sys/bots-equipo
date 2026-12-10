"use client";

// APUESTAS Y OPERACIONES — permite registrar tus propias entradas (monto, cuota, casa) y liquidarlas en 1 clic.
// Guarda en Supabase cuando está conectado, o en localStorage separado por usuario en modo demo.
import { useEffect, useState } from "react";
import Link from "next/link";
import { lanzarConfeti } from "@/components/Dopamina";
import Tabla from "@/components/Tabla";
import { Banner, Boton, Insignia, Metricas, Pagina, Tarjeta } from "@/components/ui";
import { useSesion } from "@/components/SesionContext";
import { dinero, fecha, pct } from "@/lib/formato";
import { PREFS_DEFECTO, leerPreferencias } from "@/lib/preferencias";
import { sonidoCelebracion } from "@/lib/sonidos";

export default function Apuestas() {
  const { usuario, alcance, datosVista, registrarEntrada, marcarResultado, supabaseActivo } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState("Apuesta");
  const [titulo, setTitulo] = useState("");
  const [detalle, setDetalle] = useState("");
  const [fuente, setFuente] = useState("Manual");
  const [casa, setCasa] = useState(PREFS_DEFECTO.casaPorDefecto);
  const [monto, setMonto] = useState("25");
  const [cuota, setCuota] = useState("2.10");
  const [msg, setMsg] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    const prefs = leerPreferencias(usuario?.id);
    if (prefs?.casaPorDefecto) setCasa(prefs.casaPorDefecto);
    const alCambiar = (ev) => {
      if (ev?.detail?.casaPorDefecto) setCasa(ev.detail.casaPorDefecto);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("hq:prefs", alCambiar);
      return () => window.removeEventListener("hq:prefs", alCambiar);
    }
  }, [usuario?.id]);

  const lista = datosVista.movimientos;
  const rutaDetalle = (m) => `/apuestas/${encodeURIComponent(m.numero ?? m.dbId ?? m.id)}`;

  const liquidarGanada = async (m) => {
    const estadoGanado = m.tipo === "Operación" ? "Cerrada en ganancia" : "Ganada";
    const r = await marcarResultado(m, estadoGanado);
    if (r?.ok !== false) {
      sonidoCelebracion();
      lanzarConfeti();
    }
  };

  const guardar = async (e) => {
    e.preventDefault();
    setMsg("");
    setGuardando(true);
    const res = await registrarEntrada({ tipo, titulo, detalle, fuente, casa, monto, cuota });
    setGuardando(false);
    if (!res.ok) return setMsg(res.error || "No se pudo guardar.");
    setTitulo("");
    setDetalle("");
    setAbierto(false);
  };

  const columnas = [
    {
      clave: "id",
      titulo: "Nº",
      render: (m) => (
        <Link href={rutaDetalle(m)} className="fuerte">
          {m.id}
        </Link>
      ),
    },
    { clave: "fecha", titulo: "Fecha", render: (m) => <span className="suave chico">{fecha(m.fecha)}</span> },
    {
      clave: "titulo",
      titulo: "Evento / símbolo",
      render: (m) => (
        <div>
          <Link href={rutaDetalle(m)} className="fuerte enlace">
            {m.titulo}
          </Link>
          <div className="chico suave">
            {m.tipo} · {m.detalle || m.casa}
            {m.cuota ? ` · @${m.cuota}` : ""}
          </div>
        </div>
      ),
    },
    ...(alcance === "equipo" ? [{ clave: "socio", titulo: "Socio", render: (m) => <Insignia>{m.socio || "Equipo"}</Insignia> }] : []),
    { clave: "fuente", titulo: "Fuente" },
    { clave: "estado", titulo: "Estado", render: (m) => <Insignia punto={["Pendiente", "Abierta"].includes(m.estado) ? "vacio" : "lleno"}>{m.estado}</Insignia> },
    { clave: "stake", titulo: "Metido", derecha: true, render: (m) => dinero(m.stake) },
    {
      clave: "resultado",
      titulo: "Resultado",
      derecha: true,
      render: (m) => {
        const esPendiente = ["Pendiente", "Abierta"].includes(m.estado);
        const puedeLiquidar = esPendiente && (m.esReal ? m.usuarioId === usuario?.id : m.esPropiaDemo);
        if (puedeLiquidar) {
          return (
            <div className="fila" style={{ justifyContent: "flex-end", gap: 4 }}>
              <button
                type="button"
                className="boton"
                style={{ height: 24, padding: "0 8px", fontSize: 11, color: "var(--sube)" }}
                onClick={() => liquidarGanada(m)}
              >
                ✓ Ganada
              </button>
              <button
                type="button"
                className="boton"
                style={{ height: 24, padding: "0 8px", fontSize: 11, color: "var(--baja)" }}
                onClick={() => marcarResultado(m, m.tipo === "Operación" ? "Cerrada en pérdida" : "Perdida")}
              >
                ✕ Perdida
              </button>
            </div>
          );
        }
        if (esPendiente) return <span className="tenue">—</span>;
        return <span className={m.resultado >= 0 ? "sube fuerte" : "baja fuerte"}>{dinero(m.resultado, true)}</span>;
      },
    },
  ];

  return (
    <Pagina
      titulo="Mis Apuestas"
      subtitulo="Registro personal guardado en Supabase. Tú controlas cuánto metes y tus resultados."
      ancho="ancha"
      acciones={
        <Boton tipo="primario" icono="mas" id="btn-registrar-entrada" onClick={() => setAbierto((v) => !v)}>
          {abierto ? "Cerrar formulario" : "Registrar mi entrada"}
        </Boton>
      }
    >
      <div className="pila">
        {abierto ? (
          <Tarjeta titulo={`Nueva entrada para ${usuario?.nombre}`}>
            <form className="pila" onSubmit={guardar}>
              {msg ? <Banner tono="critico">{msg}</Banner> : null}
              <div className="rejilla-3">
                <div>
                  <label className="etiqueta">Tipo</label>
                  <div className="campo">
                    <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                      <option>Apuesta</option>
                      <option>Operación</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="etiqueta">{tipo === "Apuesta" ? "Partido / evento" : "Símbolo / par"}</label>
                  <div className="campo">
                    <input required placeholder={tipo === "Apuesta" ? "Ej. Real Madrid vs Barça" : "Ej. BTCUSDT"} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label className="etiqueta">{tipo === "Apuesta" ? "Mercado / pick" : "Lado y lote"}</label>
                  <div className="campo">
                    <input placeholder={tipo === "Apuesta" ? "Ej. Más de 2,5 goles" : "Ej. Compra · 0.05 lotes"} value={detalle} onChange={(e) => setDetalle(e.target.value)} />
                  </div>
                </div>
              </div>
              <div className="rejilla-4">
                <div>
                  <label className="etiqueta">¿Cuánto metiste? ($)</label>
                  <div className="campo">
                    <input type="number" step="0.01" min="0.01" required value={monto} onChange={(e) => setMonto(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label className="etiqueta">Cuota (opcional)</label>
                  <div className="campo">
                    <input type="number" step="0.01" min="1.01" value={cuota} onChange={(e) => setCuota(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label className="etiqueta">Fuente</label>
                  <div className="campo">
                    <input value={fuente} onChange={(e) => setFuente(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label className="etiqueta">Casa / exchange</label>
                  <div className="campo">
                    <input value={casa} onChange={(e) => setCasa(e.target.value)} />
                  </div>
                </div>
              </div>
              <div className="fila" style={{ justifyContent: "flex-end" }}>
                <Boton type="button" onClick={() => setAbierto(false)}>Cancelar</Boton>
                <Boton tipo="primario" type="submit" disabled={guardando}>
                  {guardando ? "Guardando…" : "Guardar entrada"}
                </Boton>
              </div>
            </form>
          </Tarjeta>
        ) : null}

        <Metricas
          elementos={[
            { titulo: alcance === "personal" ? "Mis entradas" : "Entradas equipo", valor: lista.length },
            { titulo: "Pendientes", valor: datosVista.pendientes.length, extra: <span className="chico suave">esperando resultado</span> },
            { titulo: alcance === "personal" ? "Mi arriesgado" : "Arriesgado equipo", valor: dinero(datosVista.apostado) },
            { titulo: alcance === "personal" ? "Mi ganancia / ROI" : "Ganancia / ROI", valor: `${dinero(datosVista.beneficio, true)} · ${pct(datosVista.roi, true)}` },
          ]}
        />
        <Tabla
          id="tabla-apuestas"
          filas={lista}
          columnas={columnas}
          buscarEn={["id", "titulo", "fuente", "detalle", "casa", "estado"]}
          enlace={rutaDetalle}
          accionesMasivas={["Exportar"]}
          textoVacio="Todavía no tienes entradas registradas. Haz clic en “Registrar mi entrada” arriba."
          pestanas={[
            { titulo: "Todas" },
            { titulo: "Apuestas", filtro: (m) => m.tipo === "Apuesta" },
            { titulo: "Operaciones", filtro: (m) => m.tipo === "Operación" },
            { titulo: "Pendientes", filtro: (m) => ["Pendiente", "Abierta"].includes(m.estado) },
            { titulo: "Ganadas", filtro: (m) => m.resultado > 0 },
            { titulo: "Perdidas", filtro: (m) => m.resultado < 0 },
          ]}
        />
      </div>
    </Pagina>
  );
}
