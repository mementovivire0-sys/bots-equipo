"use client";

// CASAS Y EXCHANGES (Shopify: Sales channels) — dónde se apuesta u opera, y cómo está conectada cada cuenta.
import Link from "next/link";
import { Boton, Datos, Insignia, Miniatura, Pagina } from "@/components/ui";
import { CASAS } from "@/lib/demo";
import { dinero } from "@/lib/formato";

export default function Casas() {
  return (
    <Pagina titulo="Casas y exchanges" subtitulo="Cuentas donde se apuesta u opera" ancho="ancha"
      acciones={<><Boton href="/bots/bankroll">Ver bankroll</Boton><Boton tipo="primario" icono="mas">Conectar cuenta</Boton></>}>
      <div className="rejilla-3">
        {CASAS.map((c) => (
          <section key={c.id} className="tarjeta" id={`casa-${c.id}`}>
            <div className="tarjeta-cuerpo">
              <div className="fila" style={{ gap: 12, marginBottom: 16 }}>
                <Miniatura texto={c.nombre} grande />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="fuerte">{c.nombre}</div>
                  <div className="chico suave">{c.tipo}</div>
                </div>
                <Insignia punto={c.estado === "Conectada" ? "lleno" : "vacio"}>{c.estado}</Insignia>
              </div>
              <Datos
                filas={[
                  ["Modo", c.modo],
                  ["Saldo", dinero(c.saldo)],
                  ["En juego", dinero(c.enJuego)],
                ]}
              />
            </div>
            <div className="tarjeta-pie fila entre">
              <Link href="/bots/bankroll" className="enlace">Movimientos</Link>
              <Boton>{c.estado === "Desconectada" ? "Conectar" : "Ajustes"}</Boton>
            </div>
          </section>
        ))}
      </div>
    </Pagina>
  );
}
