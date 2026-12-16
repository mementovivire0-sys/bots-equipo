"use client";

// CONFIGURACIÓN (estilo Shopify) — ajustes reales de tu cuenta en HeadQuarters:
// alertas sonoras EV+, casa por defecto, gestión de Kelly y grupos ocultos.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSesion } from "@/components/SesionContext";
import { Boton, Insignia, Pagina, Tarjeta } from "@/components/ui";
import { PREFS_DEFECTO, guardarPreferencias, leerPreferencias } from "@/lib/preferencias";
import { sonidoExito } from "@/lib/sonidos";

const SECCIONES = [
  { id: "general", titulo: "General" },
  { id: "notificaciones", titulo: "Alertas y sonidos" },
  { id: "banca", titulo: "Banca y Kelly" },
  { id: "grupos", titulo: "Grupos ocultos" },
];

export default function Configuracion() {
  const { usuario } = useSesion();
  const [seccion, setSeccion] = useState("general");
  const [prefs, setPrefs] = useState(PREFS_DEFECTO);
  const [guardado, setGuardado] = useState("");

  useEffect(() => {
    setPrefs(leerPreferencias(usuario?.id));
  }, [usuario?.id]);

  function actualizar(parcial, mensaje = "Ajuste guardado.") {
    const next = guardarPreferencias(usuario?.id, parcial);
    setPrefs(next);
    setGuardado(mensaje);
    setTimeout(() => setGuardado(""), 2200);
  }

  return (
    <Pagina
      titulo="Configuración"
      subtitulo="Ajustes personales de tu sesión en HeadQuarters (estilo Shopify)"
      ancho="ancha"
      insignia={guardado ? <Insignia tono="exito">{guardado}</Insignia> : null}
    >
      <div className="dos-columnas" style={{ gridTemplateColumns: "220px minmax(0, 1fr)" }}>
        {/* Menú interno de Configuración */}
        <section className="tarjeta" style={{ alignSelf: "start" }}>
          <div className="lista">
            {SECCIONES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSeccion(s.id)}
                className="lista-item lista-item-interactivo"
                style={{
                  border: 0,
                  width: "100%",
                  textAlign: "left",
                  cursor: "pointer",
                  background: seccion === s.id ? "var(--superficie-seleccionada)" : "transparent",
                  fontWeight: seccion === s.id ? 650 : 500,
                }}
              >
                {s.titulo}
              </button>
            ))}
          </div>
        </section>

        {/* Panel derecho de ajustes */}
        <div className="pila">
          {seccion === "general" ? (
            <Tarjeta titulo="Cuenta y visualización">
              <div className="pila" style={{ gap: 14 }}>
                <div className="fila entre">
                  <div>
                    <div className="fuerte">Usuario activo</div>
                    <div className="chico suave">{usuario?.nombre} · {usuario?.correo}</div>
                  </div>
                  <Insignia tono="exito">Sesión real</Insignia>
                </div>

                <div className="fila entre" style={{ paddingTop: 12, borderTop: "1px solid var(--borde)", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div className="fuerte">Apariencia de HeadQuarters</div>
                    <div className="chico suave">Alterna entre el lienzo claro estilo Shopify y el tema nocturno de alto contraste.</div>
                  </div>
                  <div className="fila" style={{ gap: 6 }}>
                    <Boton
                      tipo={prefs.tema !== "oscuro" ? "primario" : undefined}
                      icono="sol"
                      onClick={() => actualizar({ tema: "claro" }, "Tema claro activado.")}
                    >
                      Claro
                    </Boton>
                    <Boton
                      tipo={prefs.tema === "oscuro" ? "primario" : undefined}
                      icono="luna"
                      onClick={() => actualizar({ tema: "oscuro" }, "Tema nocturno activado.")}
                    >
                      Oscuro
                    </Boton>
                  </div>
                </div>

                <div className="fila entre" style={{ paddingTop: 12, borderTop: "1px solid var(--borde)" }}>
                  <div>
                    <div className="fuerte">Ocultar jugadas caducadas en Señales</div>
                    <div className="chico suave">Mantiene tu bandeja principal enfocada solo en partidos que todavía no empiezan.</div>
                  </div>
                  <Boton
                    tipo={prefs.ocultarCaducadas ? "primario" : undefined}
                    onClick={() => actualizar({ ocultarCaducadas: !prefs.ocultarCaducadas })}
                  >
                    {prefs.ocultarCaducadas ? "Activado" : "Desactivado"}
                  </Boton>
                </div>
              </div>
            </Tarjeta>
          ) : null}

          {seccion === "notificaciones" ? (
            <Tarjeta titulo="Alertas y sonidos en tiempo real">
              <div className="pila" style={{ gap: 14 }}>
                <div className="fila entre">
                  <div>
                    <div className="fuerte">Sonido al llegar una señal BUENA (EV+)</div>
                    <div className="chico suave">Reproduce un aviso suave cuando el bot detecta una apuesta con valor positivo real.</div>
                  </div>
                  <div className="fila" style={{ gap: 8 }}>
                    <Boton onClick={() => sonidoExito()}>Probar sonido</Boton>
                    <Boton
                      tipo={prefs.alertasSonorasEv ? "primario" : undefined}
                      onClick={() => actualizar({ alertasSonorasEv: !prefs.alertasSonorasEv })}
                    >
                      {prefs.alertasSonorasEv ? "Activadas" : "Silenciadas"}
                    </Boton>
                  </div>
                </div>
              </div>
            </Tarjeta>
          ) : null}

          {seccion === "banca" ? (
            <Tarjeta titulo="Banca, casa por defecto y Kelly">
              <div className="pila" style={{ gap: 14 }}>
                <div className="fila entre" style={{ flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div className="fuerte">Casa de apuestas por defecto</div>
                    <div className="chico suave">Se preselecciona al registrar jugadas desde Señales.</div>
                  </div>
                  <select
                    className="campo"
                    style={{ width: 170 }}
                    value={prefs.casaPorDefecto}
                    onChange={(e) => actualizar({ casaPorDefecto: e.target.value })}
                  >
                    <option value="Cloudbet">Cloudbet</option>
                    <option value="KingDeportes">KingDeportes</option>
                    <option value="Bet365">Bet365</option>
                    <option value="Pinnacle">Pinnacle</option>
                    <option value="1xBet">1xBet</option>
                    <option value="Codere">Codere</option>
                    <option value="Betfair">Betfair</option>
                  </select>
                </div>

                <div className="fila entre" style={{ paddingTop: 12, borderTop: "1px solid var(--borde)", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div className="fuerte">Fracción de Kelly para cálculo de stake</div>
                    <div className="chico suave">Ajusta qué tan conservador o agresivo es el monto sugerido en Señales.</div>
                  </div>
                  <select
                    className="campo"
                    style={{ width: 210 }}
                    value={prefs.fraccionKelly}
                    onChange={(e) => actualizar({ fraccionKelly: Number(e.target.value) })}
                  >
                    <option value={0.25}>0.25× Kelly (Conservador)</option>
                    <option value={0.35}>0.35× Kelly (Equilibrado)</option>
                    <option value={0.5}>0.50× Kelly (Agresivo)</option>
                  </select>
                </div>

                <div className="fila entre" style={{ paddingTop: 12, borderTop: "1px solid var(--borde)", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div className="fuerte">Meta de bankroll ($)</div>
                    <div className="chico suave">Muestra tu barra de progreso hacia tu objetivo en Inicio y Finanzas.</div>
                  </div>
                  <input
                    type="number"
                    min="100"
                    step="50"
                    className="campo num"
                    style={{ width: 130 }}
                    value={prefs.metaBankroll ?? 1500}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 100) actualizar({ metaBankroll: val }, "Meta actualizada.");
                    }}
                  />
                </div>

                <div className="fila entre" style={{ paddingTop: 12, borderTop: "1px solid var(--borde)", flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div className="fuerte">Bankroll inicial</div>
                    <div className="chico suave">Actualiza tu capital base y revisa tu saldo disponible en Finanzas.</div>
                  </div>
                  <Link href="/finanzas" className="enlace fuerte">
                    Editar mi bankroll →
                  </Link>
                </div>
              </div>
            </Tarjeta>
          ) : null}

          {seccion === "grupos" ? (
            <Tarjeta titulo="Grupos ocultos en Bots">
              {(prefs.gruposOcultos || []).length === 0 ? (
                <p className="suave" style={{ margin: 0 }}>
                  No tienes ningún grupo oculto. Puedes ocultar grupos irrelevantes (como chats personales o facturas) directamente desde <strong>Bots</strong>.
                </p>
              ) : (
                <div className="pila" style={{ gap: 10 }}>
                  <p className="chico suave" style={{ margin: 0 }}>
                    Tienes <strong>{prefs.gruposOcultos.length}</strong> grupo(s) oculto(s) en tu lista de Bots.
                  </p>
                  <div>
                    <Boton onClick={() => actualizar({ gruposOcultos: [] }, "Todos los grupos vuelven a ser visibles.")}>
                      Mostrar todos los grupos ocultos
                    </Boton>
                  </div>
                </div>
              )}
            </Tarjeta>
          ) : null}
        </div>
      </div>
    </Pagina>
  );
}
