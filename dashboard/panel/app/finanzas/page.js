"use client";

// FINANZAS (Shopify: Finances) — saldo total, movimientos recientes, cuentas y gastos de IA/APIs.
import Link from "next/link";
import { Banner, Boton, Insignia, Pagina, Tarjeta } from "@/components/ui";
import { BANKROLL, RESUMEN, TRANSACCIONES } from "@/lib/demo";
import { dinero, fecha } from "@/lib/formato";

export default function Finanzas() {
  const saldoTotal = BANKROLL.reduce((a, c) => a + c.saldo, 0);
  const enJuego = BANKROLL.reduce((a, c) => a + c.enJuego, 0);

  return (
    <Pagina
      titulo="Finanzas"
      acciones={
        <>
          <Boton href="/bots/bankroll">Bankroll por cuenta</Boton>
          <Boton tipo="primario">Registrar movimiento</Boton>
        </>
      }
    >
      <div className="dos-columnas">
        <div className="pila">
          <Banner tono="aviso" titulo="Datos de ejemplo activos">
            Cuando conectemos los bots y las cuentas reales, aquí verás los saldos y movimientos reales en tiempo real.
          </Banner>

          <Tarjeta titulo="Saldo consolidado">
            <div className="fila entre envolver" style={{ gap: 16 }}>
              <div>
                <div style={{ fontSize: 26, fontWeight: 650, letterSpacing: "-0.02em" }} className="num">
                  {dinero(saldoTotal)}
                </div>
                <div className="chico suave" style={{ marginTop: 4 }}>
                  Disponible: {dinero(saldoTotal - enJuego)} · En juego: {dinero(enJuego)}
                </div>
              </div>
              <div style={{ background: "var(--superficie-hundida)", padding: "10px 14px", borderRadius: 10, minWidth: 160 }}>
                <div className="chico suave">USD</div>
                <div className="fuerte num">{dinero(saldoTotal)}</div>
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
          <Tarjeta titulo="Cuentas">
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

          <Tarjeta titulo="Costes de IA y APIs">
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
