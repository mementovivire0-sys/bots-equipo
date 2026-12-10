"use client";

// Componentes visuales de dopamina para HeadQuarters (puros React/SVG/Canvas, 0 dependencias).
// Incluye: NumeroAnimado, MedidorEV, StepperBoleto, CurvaGanancias (+ racha y meta) y lanzarConfeti.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { dinero } from "@/lib/formato";

export function lanzarConfeti() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

  const canvas = document.createElement("canvas");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.style.cssText =
    "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }

  const colores = ["#10b981", "#34d399", "#18a0fb", "#f59e0b", "#a78bfa", "#ffffff"];
  const cx = canvas.width * 0.5;
  const cy = canvas.height * 0.32;
  const particulas = Array.from({ length: 68 }, () => {
    const ang = Math.random() * Math.PI * 2;
    const vel = 4 + Math.random() * 9.5;
    return {
      x: cx + (Math.random() - 0.5) * 140,
      y: cy + (Math.random() - 0.5) * 40,
      vx: Math.cos(ang) * vel,
      vy: Math.sin(ang) * vel - 4.2,
      w: 5 + Math.random() * 5,
      h: 3 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      color: colores[Math.floor(Math.random() * colores.length)],
      vida: 1,
    };
  });

  const inicio = performance.now();
  function frame(ahora) {
    const dt = Math.min(1, (ahora - inicio) / 2100);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particulas) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.vx *= 0.985;
      p.rot += p.vrot;
      p.vida = Math.max(0, 1 - dt * 1.1);
      ctx.save();
      ctx.globalAlpha = p.vida;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (dt < 1) {
      requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  }
  requestAnimationFrame(frame);
}

export function NumeroAnimado({ valor, formato, duracion = 520, className = "" }) {
  const objetivo = Number(valor) || 0;
  const [mostrado, setMostrado] = useState(objetivo);
  const previoRef = useRef(objetivo);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
    ) {
      setMostrado(objetivo);
      previoRef.current = objetivo;
      return;
    }
    const desde = previoRef.current;
    if (desde === objetivo) return;
    let raf = 0;
    const t0 = performance.now();
    const animar = (t) => {
      const p = Math.min(1, (t - t0) / duracion);
      const ease = 1 - Math.pow(1 - p, 3);
      setMostrado(desde + (objetivo - desde) * ease);
      if (p < 1) {
        raf = requestAnimationFrame(animar);
      } else {
        previoRef.current = objetivo;
      }
    };
    raf = requestAnimationFrame(animar);
    return () => cancelAnimationFrame(raf);
  }, [objetivo, duracion]);

  const texto = formato ? formato(mostrado) : String(Math.round(mostrado));
  return <span className={`num ${className}`}>{texto}</span>;
}

export function MedidorEV({ ev, veredicto }) {
  if (ev == null || !Number.isFinite(Number(ev))) return null;
  const val = Number(ev);
  const pctNum = val * 100;
  const porcentajeBarra = Math.max(4, Math.min(100, Math.round(((pctNum + 5) / 20) * 100)));
  const esSuper = val >= 0.08 && veredicto === "BUENA";
  const esPositivo = val > 0;

  return (
    <div className={`medidor-ev ${esSuper ? "super" : esPositivo ? "positivo" : "negativo"}`}>
      <div className="fila entre chico" style={{ marginBottom: 5 }}>
        <span className="fuerte">
          {esSuper
            ? "🔥 Súper Valor (EV+)"
            : esPositivo
              ? "✨ Valor positivo"
              : "⚖️ Sin ventaja matemática"}
        </span>
        <span className={`num fuerte ${esPositivo ? "sube" : "baja"}`}>
          {pctNum >= 0 ? "+" : ""}
          {pctNum.toFixed(1)}% EV
        </span>
      </div>
      <div className="medidor-ev-pista">
        <div className="medidor-ev-relleno" style={{ width: `${porcentajeBarra}%` }} />
      </div>
    </div>
  );
}

const PASOS_ORDEN = [
  { id: 1, texto: "Abriendo casino" },
  { id: 2, texto: "Buscando partido" },
  { id: 3, texto: "Marcando cuota" },
  { id: 4, texto: "Boleto listo" },
];

export function StepperBoleto({ estado, mensajeEstado = "" }) {
  if (!estado || estado === "cancelada") return null;

  let pasoActual = 1;
  if (estado === "pendiente") pasoActual = 1;
  else if (estado === "en_proceso") {
    const m = String(mensajeEstado || "").match(/\[(\d)\/4\]/);
    if (m) pasoActual = Number(m[1]);
    else if (/cuota|mercado|seleccion/i.test(mensajeEstado)) pasoActual = 3;
    else if (/buscando|partido/i.test(mensajeEstado)) pasoActual = 2;
    else pasoActual = 2;
  } else if (estado === "listo_para_confirmar" || estado === "completada") {
    pasoActual = 4;
  } else if (estado === "error") {
    pasoActual = 2;
  }

  return (
    <div className="stepper-boleto" role="status" aria-live="polite">
      {PASOS_ORDEN.map((p) => {
        const hecho =
          estado === "listo_para_confirmar" ||
          estado === "completada" ||
          (estado !== "error" && p.id < pasoActual);
        const activo =
          estado !== "listo_para_confirmar" &&
          estado !== "completada" &&
          estado !== "error" &&
          p.id === pasoActual;
        const fallo = estado === "error" && p.id === pasoActual;
        return (
          <div
            key={p.id}
            className={`stepper-paso ${hecho ? "hecho" : ""} ${activo ? "activo" : ""} ${fallo ? "error" : ""}`}
          >
            <span className="stepper-punto">
              {hecho ? "✓" : fallo ? "!" : p.id}
            </span>
            <span className="stepper-label">{p.texto}</span>
          </div>
        );
      })}
    </div>
  );
}

export function CurvaGanancias({
  movimientos = [],
  bankrollActual = 1000,
  metaBankroll = 1500,
  onCambiarMeta,
}) {
  const [editandoMeta, setEditandoMeta] = useState(false);
  const [metaInput, setMetaInput] = useState(String(metaBankroll || 1500));

  useEffect(() => {
    setMetaInput(String(metaBankroll || 1500));
  }, [metaBankroll]);

  const { puntos, rachaActual, mejorRacha, totalGanado } = useMemo(() => {
    const liquidadas = [...movimientos]
      .filter((m) => !["Pendiente", "Abierta"].includes(m.estado) && m.resultado !== undefined)
      .sort((a, b) => Date.parse(a.fecha || 0) - Date.parse(b.fecha || 0));

    let acum = 0;
    const pts = [{ label: "Inicio", valor: 0 }];
    let racha = 0;
    let maxRacha = 0;

    for (const m of liquidadas) {
      const res = Number(m.resultado) || 0;
      acum += res;
      pts.push({ label: m.titulo || "Jugada", valor: Math.round(acum * 100) / 100 });
      if (res > 0) {
        racha = racha > 0 ? racha + 1 : 1;
        if (racha > maxRacha) maxRacha = racha;
      } else if (res < 0) {
        racha = racha < 0 ? racha - 1 : -1;
      }
    }
    return {
      puntos: pts,
      rachaActual: racha,
      mejorRacha: maxRacha,
      totalGanado: Math.round(acum * 100) / 100,
    };
  }, [movimientos]);

  const metaNum = Math.max(100, Number(metaBankroll) || 1500);
  const progresoMeta = Math.max(0, Math.min(100, (Number(bankrollActual) / metaNum) * 100));

  // Coordenadas SVG de la curva
  const w = 440;
  const h = 112;
  const pad = 10;
  const vals = puntos.map((p) => p.valor);
  const minV = Math.min(0, ...vals);
  const maxV = Math.max(1, ...vals);
  const rango = Math.max(1, maxV - minV);

  const coords = puntos.map((p, idx) => {
    const x =
      puntos.length === 1
        ? w - pad
        : pad + (idx / Math.max(1, puntos.length - 1)) * (w - pad * 2);
    const y = h - pad - ((p.valor - minV) / rango) * (h - pad * 2);
    return { ...p, x, y };
  });

  const lineaPath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    coords.length > 0
      ? `${lineaPath} L ${coords[coords.length - 1].x.toFixed(1)} ${(h - pad).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(h - pad).toFixed(1)} Z`
      : "";
  const esPositiva = totalGanado >= 0;
  const colorCurva = esPositiva ? "var(--sube)" : "var(--baja)";

  return (
    <section className="tarjeta tarjeta-ev-plus">
      <div className="tarjeta-cabeza">
        <div className="fila" style={{ gap: 8 }}>
          <h2>Rendimiento y racha</h2>
          {rachaActual >= 2 ? (
            <span className="insignia exito">🔥 {rachaActual} ganadas seguidas</span>
          ) : mejorRacha >= 2 ? (
            <span className="insignia">Mejor racha: {mejorRacha}</span>
          ) : null}
        </div>
        <span className={`num fuerte ${esPositiva ? "sube" : "baja"}`}>
          {dinero(totalGanado, true)}
        </span>
      </div>

      <div className="tarjeta-cuerpo pila" style={{ gap: 14 }}>
        {puntos.length <= 1 ? (
          <div className="curva-vacia">
            <p className="chico suave" style={{ margin: 0 }}>
              Tu curva de ganancias cobrará vida en cuanto liquides tu primera apuesta ganada o perdida en{" "}
              <Link href="/apuestas" className="enlace">Mis Apuestas</Link>.
            </p>
          </div>
        ) : (
          <div style={{ width: "100%", overflow: "hidden" }}>
            <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: 112, display: "block" }}>
              <defs>
                <linearGradient id="hq-curva-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={esPositiva ? "#10b981" : "#ef4444"} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={esPositiva ? "#10b981" : "#ef4444"} stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#hq-curva-grad)" />
              <path
                d={lineaPath}
                fill="none"
                stroke={colorCurva}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {coords.map((c, idx) => (
                <circle
                  key={idx}
                  cx={c.x}
                  cy={c.y}
                  r={idx === coords.length - 1 ? 4.5 : 2.5}
                  fill={colorCurva}
                >
                  <title>{`${c.label}: ${dinero(c.valor, true)}`}</title>
                </circle>
              ))}
            </svg>
          </div>
        )}

        {/* Meta de Bankroll */}
        <div className="meta-bankroll-caja">
          <div className="fila entre chico" style={{ marginBottom: 6, flexWrap: "wrap", gap: 6 }}>
            <span className="suave">
              🎯 Meta de bankroll: <strong style={{ color: "var(--texto)" }}>{dinero(metaNum)}</strong>{" "}
              ({progresoMeta.toFixed(0)}%)
            </span>
            {onCambiarMeta ? (
              editandoMeta ? (
                <form
                  className="fila"
                  style={{ gap: 6 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Number(metaInput);
                    if (Number.isFinite(n) && n >= 100) onCambiarMeta(n);
                    setEditandoMeta(false);
                  }}
                >
                  <input
                    type="number"
                    min="100"
                    step="50"
                    className="campo num"
                    style={{ width: 92, height: 26, fontSize: 12 }}
                    value={metaInput}
                    onChange={(e) => setMetaInput(e.target.value)}
                  />
                  <button type="submit" className="boton sm primario">Guardar</button>
                </form>
              ) : (
                <button
                  type="button"
                  className="enlace chico"
                  style={{ border: 0, background: "transparent", cursor: "pointer", padding: 0 }}
                  onClick={() => setEditandoMeta(true)}
                >
                  Ajustar meta
                </button>
              )
            ) : null}
          </div>
          <div className="progreso verde" role="progressbar" aria-valuenow={Math.round(progresoMeta)} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: `${progresoMeta}%` }} />
          </div>
        </div>
      </div>
    </section>
  );
}
