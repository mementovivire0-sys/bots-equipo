"use client";

// FINANZAS (Shopify: Finances) — bankroll real del socio activo (editable y guardado en Supabase) + resumen del equipo.
import Link from "next/link";
import { useState } from "react";
import { Banner, Boton, Insignia, Pagina, Tarjeta } from "@/components/ui";
import { useSesion } from "@/components/SesionContext";
import { BANKROLL, RESUMEN, TRANSACCIONES } from "@/lib/demo";
import { dinero, fecha } from "@/lib/formato";

export default function Finanzas() {
  const { usuario, alcance, datosVista, actualizarBankroll, supabaseActivo } = useSesion();
  const [editando, setEditando] = useState(false);
  const [nuevoBankroll, setNuevoBankroll] = useState(String(datosVista.bankrollInicial || 1000));
  const [guardando, setGuardando] = useState(false);
  const [errorBankroll, setErrorBankroll] = useState("");

  const enJuego = datosVista.pendientes.reduce((a, m) => a + m.stake, 0);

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
        <>
          <Boton href="/bots/bankroll">Bankroll por cuenta</Boton>
          {alcance === "personal" ? (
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
          ) : null}
        </>
      }
    >
      <div className="dos-columnas">
        <div className="pila">
          {!supabaseActivo ? (
            <Banner tono="aviso" titulo="Modo demo activo">
              Tus cambios de bankroll se guardan en este navegador. Al conectar Supabase en Vercel, se sincronizan en tu cuenta real.
            </Banner>
          ) : null}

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

          <Tarjeta titulo={alcance === "personal" ? `Saldo actual de ${usuario?.nombre}` : "Saldo consolidado del equipo"}>
            <div className="fila entre envolver" style={{ gap: 16 }}>
              <div>
                <div style={{ fontSize: 26, fontWeight: 650, letterSpacing: "-0.02em" }} className="num">
                  {dinero(datosVista.bankroll)}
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

          <Tarjeta titulo="Transacciones recientes" sinPadding>
            <div className="tabla-envoltura" style={{ marginTop: 8 }}>
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Descripción</th>
                    <th>Cuenta</th>
                    <th className="derecha">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {TRANSACCIONES.map((tx) => (
                    <tr key={tx.id}>
                      <td className="suave chico">{fecha(tx.fecha)}</td>
                      <td className="fuerte">{tx.descripcion}</td>
                      <td><Insignia>{tx.cuenta}</Insignia></td>
                      <td className={`derecha num fuerte ${tx.monto >= 0 ? "sube" : "baja"}`}>
                        {dinero(tx.monto, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Tarjeta>
        </div>

        <div className="pila">
          <Tarjeta titulo="Cuentas conectadas">
            <div className="pila" style={{ gap: 10 }}>
              {BANKROLL.map((c) => (
                <div key={c.id} className="fila entre">
                  <span className="fuerte">{c.nombre}</span>
                  <span className="num">{dinero(c.saldo)}</span>
                </div>
              ))}
              <Link href="/casas" className="enlace chico" style={{ marginTop: 4 }}>
                Gestionar casas y exchanges →
              </Link>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Costes de IA y APIs (compartido)">
            <div className="pila" style={{ gap: 8 }}>
              <div className="fila entre">
                <span className="suave">IA hoy</span>
                <span className="num fuerte">{dinero(RESUMEN.gastoIA)}</span>
              </div>
              <div className="fila entre">
                <span className="suave">Tope diario</span>
                <span className="num">{dinero(3)}</span>
              </div>
              <div className="fila entre">
                <span className="suave">APIs fijas / mes</span>
                <span className="num">{dinero(29)}</span>
              </div>
            </div>
          </Tarjeta>
        </div>
      </div>
    </Pagina>
  );
}
