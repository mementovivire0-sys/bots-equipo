"use client";

// BANKROLL (Shopify: Inventory) — cuánto dinero hay en cada casa/exchange, cuánto en juego y cuánto libre.
import Tabla from "@/components/Tabla";
import { Metricas, Pagina, Progreso } from "@/components/ui";
import { BANKROLL } from "@/lib/demo";
import { dinero, pct } from "@/lib/formato";

export default function Bankroll() {
  const total = BANKROLL.reduce((a, c) => a + c.saldo, 0);
  const enJuego = BANKROLL.reduce((a, c) => a + c.enJuego, 0);
  return (
    <Pagina titulo="Bankroll" subtitulo="Dinero por casa de apuestas y exchange (como el inventario por ubicación en Shopify)" volver="/bots" ancho="ancha">
      <div className="pila">
        <Metricas
          elementos={[
            { titulo: "Saldo total", valor: dinero(total) },
            { titulo: "En juego", valor: dinero(enJuego), extra: <span className="chico suave">{pct(enJuego / total)} del total</span> },
            { titulo: "Disponible", valor: dinero(total - enJuego) },
            { titulo: "Cuentas", valor: BANKROLL.length },
          ]}
        />
        <Tabla
          id="tabla-bankroll"
          filas={BANKROLL}
          buscarEn={["nombre", "tipo"]}
          accionesMasivas={["Registrar depósito", "Registrar retiro"]}
          pestanas={[
            { titulo: "Todas" },
            { titulo: "Apuestas", filtro: (c) => c.tipo.includes("apuestas") },
            { titulo: "Trading", filtro: (c) => !c.tipo.includes("apuestas") },
          ]}
          columnas={[
            { clave: "nombre", titulo: "Cuenta", render: (c) => <span className="fuerte">{c.nombre}</span> },
            { clave: "tipo", titulo: "Tipo", render: (c) => <span className="suave">{c.tipo}</span> },
            { clave: "saldo", titulo: "Saldo", derecha: true, render: (c) => dinero(c.saldo) },
            { clave: "enJuego", titulo: "En juego", derecha: true, render: (c) => dinero(c.enJuego) },
            { clave: "disponible", titulo: "Disponible", derecha: true, render: (c) => <span className="fuerte">{dinero(c.disponible)}</span> },
            { clave: "uso", titulo: "Uso", ordenable: false, render: (c) => (
                <div style={{ width: 120 }}>
                  <Progreso valor={c.enJuego} tope={c.saldo} />
                </div>
              ) },
            { clave: "limite", titulo: "Límite por apuesta", derecha: true, render: (c) => dinero(c.limite) },
          ]}
        />
      </div>
    </Pagina>
  );
}
