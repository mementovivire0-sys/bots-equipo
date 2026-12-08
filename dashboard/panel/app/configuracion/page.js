"use client";

// CONFIGURACIÓN (Shopify: Settings) — menú de ajustes a la izquierda y el detalle a la derecha.
import { useState } from "react";
import Icono from "@/components/Icono";
import { Banner, Boton, Datos, Insignia, Pagina, Tarjeta } from "@/components/ui";
import { EQUIPO, INTEGRACIONES } from "@/lib/demo";
import { IDIOMA, MONEDA, ZONA, colorDe, iniciales } from "@/lib/formato";

const SECCIONES = [
  { id: "general", titulo: "General", icono: "configuracion" },
  { id: "equipo", titulo: "Equipo y permisos", icono: "fuentes" },
  { id: "notificaciones", titulo: "Notificaciones", icono: "campana" },
  { id: "claves", titulo: "Claves y conexiones", icono: "llave" },
  { id: "eventos", titulo: "Eventos y transporte", icono: "rayo" },
  { id: "reglas", titulo: "Reglas del proyecto", icono: "limites" },
];

function Campo({ etiqueta, valor, ayuda, id }) {
  return (
    <div>
      <label className="etiqueta" htmlFor={id}>{etiqueta}</label>
      <div className="campo">
        <input id={id} defaultValue={valor} />
      </div>
      {ayuda ? <div className="ayuda">{ayuda}</div> : null}
    </div>
  );
}

function Interruptor({ inicial, etiqueta, id }) {
  const [on, setOn] = useState(inicial);
  return (
    <div className="fila entre" style={{ padding: "10px 0", borderTop: "1px solid var(--borde)" }}>
      <span>{etiqueta}</span>
      <button id={id} className={`interruptor ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={etiqueta} onClick={() => setOn(!on)} />
    </div>
  );
}

function Contenido({ seccion }) {
  switch (seccion) {
    case "equipo":
      return (
        <Tarjeta titulo="Equipo" accion={<span className="chico suave">fuente: herramientas/equipo.json</span>} sinPadding>
          <div className="lista" style={{ marginTop: 8 }}>
            {EQUIPO.map((p) => (
              <div key={p.usuario} className="lista-item">
                <span className="avatar" style={{ background: colorDe(p.nombre) }}>{iniciales(p.nombre)}</span>
                <div className="crece">
                  <div className="fuerte">{p.nombre}</div>
                  <div className="chico suave">@{p.usuario} · usa {p.ia}</div>
                </div>
                <Insignia>Puede tocar todo</Insignia>
              </div>
            ))}
          </div>
        </Tarjeta>
      );
    case "notificaciones":
      return (
        <Tarjeta titulo="Avisarme cuando…">
          <Interruptor id="noti-bot-caido" inicial etiqueta="Un bot deja de dar señales de vida" />
          <Interruptor id="noti-error" inicial etiqueta="Un bot manda un evento de error" />
          <Interruptor id="noti-tope" inicial etiqueta="Un límite pasa del 75 %" />
          <Interruptor id="noti-pick" inicial={false} etiqueta="Llega un pick con veredicto BUENA" />
          <Interruptor id="noti-resumen" inicial etiqueta="Resumen diario a las 23:00" />
        </Tarjeta>
      );
    case "claves":
      return (
        <div className="pila">
          <Banner tono="aviso" titulo="Aquí nunca se escribe ni se muestra una clave">
            Solo vemos si está puesta. Las claves viven en config.json / .env / secretos.env de cada PC (ignorados por git).
          </Banner>
          <Tarjeta titulo="Estado de las claves" sinPadding>
            <div className="lista" style={{ marginTop: 8 }}>
              {INTEGRACIONES.filter((i) => i.instalada).map((i) => (
                <div key={i.id} className="lista-item">
                  <Icono nombre="llave" />
                  <span className="crece">{i.nombre}</span>
                  <span className="codigo">••••••••</span>
                  <Insignia>{i.estado}</Insignia>
                </div>
              ))}
            </div>
          </Tarjeta>
        </div>
      );
    case "eventos":
      return (
        <div className="pila">
          <Tarjeta titulo="Contrato de eventos">
            <Datos
              filas={[
                ["Versión del contrato", <span className="codigo">v1</span>],
                ["Tipos", "estado · error · pick · resultado · operacion · resumen"],
                ["Dónde se leen ahora", <span className="codigo">~/.bots_equipo/eventos/*.jsonl</span>],
                ["Fuente de los datos del panel", <Insignia tono="info">Datos de ejemplo</Insignia>],
              ]}
            />
          </Tarjeta>
          <Banner titulo="Pendiente: decisión 0003 (transporte entre PCs)">
            Si cada bot corre en una PC distinta, hay que decidir cómo llegan sus eventos al panel. Hasta entonces el panel muestra datos de ejemplo.
          </Banner>
        </div>
      );
    case "reglas":
      return (
        <Tarjeta titulo="Reglas que el panel respeta">
          <ul className="pila" style={{ margin: 0, paddingLeft: 18, gap: 8 }}>
            <li>Solo lee eventos del contrato; nunca la base de datos de un bot (AVISOS A001).</li>
            <li>No muestra secretos: solo si una clave está puesta.</li>
            <li>Los topes diarios no se suben sin que lo pida un humano.</li>
            <li>Cada cambio lleva test, VERSION, CHANGELOG y entrada en cerebro/log.md.</li>
          </ul>
        </Tarjeta>
      );
    default:
      return (
        <Tarjeta titulo="Detalles del panel">
          <div className="pila">
            <Campo id="cfg-nombre" etiqueta="Nombre" valor="HeadQuarters" />
            <div className="rejilla-3">
              <Campo id="cfg-moneda" etiqueta="Moneda" valor={MONEDA} />
              <Campo id="cfg-idioma" etiqueta="Idioma" valor={IDIOMA} />
              <Campo id="cfg-zona" etiqueta="Zona horaria" valor={ZONA} />
            </div>
            <p className="ayuda">De momento se cambian en dashboard/panel/lib/formato.js.</p>
          </div>
        </Tarjeta>
      );
  }
}

export default function Configuracion() {
  const [seccion, setSeccion] = useState("general");
  return (
    <Pagina titulo="Configuración" ancho="ancha" acciones={<Boton tipo="primario">Guardar</Boton>}>
      <div className="ajustes">
        <nav className="tarjeta ajustes-menu" aria-label="Secciones de configuración">
          {SECCIONES.map((s) => (
            <button key={s.id} id={`ajuste-${s.id}`} className={s.id === seccion ? "activo" : ""} onClick={() => setSeccion(s.id)}>
              <Icono nombre={s.icono} tam={18} /> {s.titulo}
            </button>
          ))}
        </nav>
        <div className="aparecer" key={seccion}>
          <Contenido seccion={seccion} />
        </div>
      </div>
    </Pagina>
  );
}
