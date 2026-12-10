"use client";

// FINANZAS — bankroll y movimientos 100% reales del socio activo guardados en Supabase (sin relleno de demo.js).
import { useEffect, useState } from "react";
import Link from "next/link";
import { CurvaGanancias, NumeroAnimado } from "@/components/Dopamina";
import { Banner, Boton, Insignia, Pagina, Tarjeta } from "@/components/ui";
import { useSesion } from "@/components/SesionContext";
import { dinero, fecha } from "@/lib/formato";
import { PREFS_DEFECTO, guardarPreferencias, leerPreferencias } from "@/lib/preferencias";

export default function Finanzas() {
  const { usuario, alcance, datosVista, actualizarBankroll } = useSesion();
  const [editando, setEditando] = useState(false);
  const [nuevoBankroll, setNuevoBankroll] = useState(String(datosVista.bankrollInicial || 1000));
  const [guardando, setGuardando] = useState(false);
  const [errorBankroll, setErrorBankroll] = useState("");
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

  const enJuego = datosVista.pendientes.reduce((a, m) => a + m.stake, 0);
  const recientes = datosVista.movimientos.slice(0, 15);

  const guardarBankroll = async (e) => {
    e.preventDefault();
    setErrorBankroll("");
    setGuardando(true);
    const res = await actualizarBankroll(nuevoBankroll);
    setGuardando(false);
    if (!res?.ok) return setErrorBankroll(res?.error || "No se pudo guardar el bankroll.");
    setEditando(false);
  };

  return (
    <Pagina
      titulo={alcance === "personal" ? `Mis finanzas (${usuario?.nombre})` : "Finanzas del equipo"}
      acciones={
        alcance === "personal" ? (
          <Boton
            tipo="primario"
            onClick={() => {
              setNuevoBankroll(String(datosVista.bankrollInicial || 1000));
              setErrorBankroll("");
              setEditando((v) => !v);
            }}
          >
            {editando ? "Cancelar" : "Editar mi bankroll"}
          </Boton>
        ) : null
      }
    >
      <div className="pila">
        {editando ? (
          <Tarjeta titulo="Actualizar tu bankroll inicial ($)">
            <div className="pila" style={{ gap: 10 }}>
              {errorBankroll ? <Banner tono="critico">{errorBankroll}</Banner> : null}
              <form className="fila" onSubmit={guardarBankroll}>
                <div className="campo">
                  <input type="number" step="0.01" min="0" required value={nuevoBankroll} onChange={(e) => setNuevoBankroll(e.target.value)} />
                </div>
                <Boton tipo="primario" type="submit" disabled={guardando}>
                  {guardando ? "Guardando…" : "Guardar"}
                </Boton>
              </form>
            </div>
          </Tarjeta>
        ) : null}

        <Tarjeta
          titulo={alcance === "personal" ? `Saldo actual de ${usuario?.nombre}` : "Saldo consolidado del equipo"}
          accion={
            <Link href="/configuracion" className="enlace chico">
              Ajustar Kelly y casa por defecto →
            </Link>
          }
        >
          <div className="fila entre envolver" style={{ gap: 16 }}>
            <div>
              <div style={{ fontSize: 26, fontWeight: 650, letterSpacing: "-0.02em" }} className="num">
                <NumeroAnimado valor={datosVista.bankroll} formato={(v) => dinero(v)} />
              </div>
              <div className="chico suave" style={{ marginTop: 4 }}>
                Inicial: {dinero(datosVista.bankrollInicial)} · Ganancia acumulada:{" "}
                <span className={datosVista.beneficio >= 0 ? "sube fuerte" : "baja fuerte"}>
                  {dinero(datosVista.beneficio, true)}
                </span>{" "}
                · En juego: {dinero(enJuego)}
              </div>
            </div>
            <div style={{ background: "var(--superficie-hundida)", padding: "10px 14px", borderRadius: 10, minWidth: 160 }}>
              <div className="chico suave">Disponible</div>
              <div className="fuerte num">{dinero(datosVista.bankroll - enJuego)}</div>
            </div>
          </div>
        </Tarjeta>

        <CurvaGanancias
          movimientos={datosVista.movimientos}
          bankrollActual={datosVista.bankroll}
          metaBankroll={metaBankroll}
          onCambiarMeta={(nuevaMeta) => {
            setMetaBankroll(nuevaMeta);
            guardarPreferencias(usuario?.id, { metaBankroll: nuevaMeta });
          }}
        />

        <Tarjeta
          titulo="Movimientos recientes"
          accion={
            <Link href="/apuestas" className="enlace chico">
              Ver y liquidar en Apuestas →
            </Link>
          }
          sinPadding={recientes.length > 0}
        >
          {recientes.length === 0 ? (
            <p className="suave" style={{ margin: 0 }}>
              Sin movimientos registrados todavía. Cuando entres en una apuesta o registres una entrada, aparecerá aquí.
            </p>
          ) : (
            <div className="tabla-envoltura" style={{ marginTop: 8 }}>
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Evento</th>
                    <th>Casa</th>
                    <th>Estado</th>
                    <th className="derecha">Monto</th>
                    <th className="derecha">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {recientes.map((m) => (
                    <tr key={m.dbId || m.id}>
                      <td className="suave chico">{fecha(m.fecha)}</td>
                      <td className="fuerte">
                        <Link href={`/apuestas/${encodeURIComponent(m.numero ?? m.dbId ?? m.id)}`} className="enlace">
                          {m.titulo}
                        </Link>
                      </td>
                      <td><Insignia>{m.casa}</Insignia></td>
                      <td><Insignia>{m.estado}</Insignia></td>
                      <td className="derecha num">{dinero(m.stake)}</td>
                      <td className={`derecha num fuerte ${m.resultado > 0 ? "sube" : m.resultado < 0 ? "baja" : "suave"}`}>
                        {["Pendiente", "Abierta"].includes(m.estado) ? "—" : dinero(m.resultado, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>
      </div>
    </Pagina>
  );
}
