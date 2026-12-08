"use client";

// INTEGRACIONES (Shopify: Apps) — servicios externos que usan los bots. Nunca se muestra el valor de una clave.
import { useState } from "react";
import Icono from "@/components/Icono";
import { Boton, Insignia, Miniatura, Pagina, Tarjeta } from "@/components/ui";
import { INTEGRACIONES } from "@/lib/demo";

export default function Integraciones() {
  const [categoria, setCategoria] = useState("Todas");
  const categorias = ["Todas", ...new Set(INTEGRACIONES.map((i) => i.categoria))];
  const filtro = (i) => categoria === "Todas" || i.categoria === categoria;
  const instaladas = INTEGRACIONES.filter((i) => i.instalada && filtro(i));
  const sugeridas = INTEGRACIONES.filter((i) => !i.instalada && filtro(i));

  return (
    <Pagina titulo="Integraciones" subtitulo="Servicios externos conectados. Solo se muestra si la clave está puesta, nunca su valor." acciones={<Boton tipo="primario" icono="mas">Añadir integración</Boton>}>
      <div className="pila">
        <div className="fila envolver">
          {categorias.map((c) => (
            <button key={c} className={`boton ${c === categoria ? "" : "plano"}`} onClick={() => setCategoria(c)}>{c}</button>
          ))}
        </div>
        <Tarjeta titulo={`Instaladas (${instaladas.length})`} sinPadding>
          <div className="lista" style={{ marginTop: 8 }}>
            {instaladas.map((i) => (
              <div key={i.id} className="lista-item">
                <Miniatura texto={i.nombre} />
                <div className="crece">
                  <div className="fuerte">{i.nombre}</div>
                  <div className="chico suave" style={{ whiteSpace: "normal" }}>{i.descripcion}</div>
                </div>
                <Insignia>{i.estado}</Insignia>
                <Boton icono="puntos" aria-label={`Opciones de ${i.nombre}`} tipo="plano" />
              </div>
            ))}
            {!instaladas.length ? <div className="lista-item suave">Nada instalado en esta categoría.</div> : null}
          </div>
        </Tarjeta>
        {sugeridas.length ? (
          <>
            <h2 className="fuerte" style={{ fontSize: 14, marginTop: 8 }}>Recomendadas para el equipo</h2>
            <div className="rejilla-3">
              {sugeridas.map((i) => (
                <section key={i.id} className="tarjeta">
                  <div className="tarjeta-cuerpo pila" style={{ gap: 10 }}>
                    <div className="fila" style={{ gap: 10 }}>
                      <Miniatura texto={i.nombre} />
                      <div>
                        <div className="fuerte">{i.nombre}</div>
                        <div className="chico suave">{i.categoria}</div>
                      </div>
                    </div>
                    <p className="suave">{i.descripcion}</p>
                    <div>
                      <Boton icono="mas">Instalar</Boton>
                    </div>
                  </div>
                </section>
              ))}
            </div>
          </>
        ) : null}
        <p className="chico suave fila" style={{ justifyContent: "center", marginTop: 8 }}>
          <Icono nombre="llave" tam={16} /> Las claves viven en config.json / .env de cada PC, nunca en el repo.
        </p>
      </div>
    </Pagina>
  );
}
