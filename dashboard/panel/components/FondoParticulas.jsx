"use client";

// Fondo interactivo de partículas radiales (estilo campo antigravedad) para /login.
// Reacciona suavemente al movimiento del cursor formando anillos de cápsulas orientadas.
import { useEffect, useRef } from "react";

const PALETA = [
  [52, 211, 153],  // esmeralda HQ
  [56, 189, 248],  // cian
  [96, 165, 250],  // azul vivo
  [167, 139, 250], // violeta
];

function interpolarColor(t) {
  const n = PALETA.length;
  const pos = (((t % 1) + 1) % 1) * n;
  const i = Math.floor(pos);
  const f = pos - i;
  const a = PALETA[i % n];
  const b = PALETA[(i + 1) % n];
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}

export default function FondoParticulas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducirMovimiento = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    let rafId = 0;
    let ancho = 0;
    let alto = 0;
    let puntos = [];

    const puntero = {
      objetivoX: 0,
      objetivoY: 0,
      x: 0,
      y: 0,
      activo: false,
    };

    const construirMalla = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ancho = window.innerWidth;
      alto = window.innerHeight;
      canvas.width = Math.floor(ancho * dpr);
      canvas.height = Math.floor(alto * dpr);
      canvas.style.width = `${ancho}px`;
      canvas.style.height = `${alto}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const paso = ancho < 640 ? 34 : 38;
      const nuevos = [];
      let idx = 0;
      for (let y = paso * 0.5; y < alto + paso; y += paso) {
        for (let x = paso * 0.5; x < ancho + paso; x += paso) {
          // Desplazamiento determinístico suave para una distribución más orgánica
          const jx = Math.sin(idx * 12.9898) * 7.5;
          const jy = Math.cos(idx * 78.233) * 7.5;
          nuevos.push({
            bx: x + jx,
            by: y + jy,
            fase: (idx * 0.37) % (Math.PI * 2),
          });
          idx += 1;
        }
      }
      puntos = nuevos;

      if (!puntero.activo) {
        puntero.x = ancho * 0.5;
        puntero.y = alto * 0.48;
        puntero.objetivoX = puntero.x;
        puntero.objetivoY = puntero.y;
      }
    };

    const alMover = (e) => {
      puntero.activo = true;
      puntero.objetivoX = e.clientX;
      puntero.objetivoY = e.clientY;
    };

    const alSalir = () => {
      puntero.activo = false;
    };

    const dibujar = (ahora) => {
      const t = ahora * 0.001;
      ctx.clearRect(0, 0, ancho, alto);

      // Si el mouse no está activo, el foco respira suavemente alrededor del centro
      if (!puntero.activo) {
        puntero.objetivoX = ancho * 0.5 + Math.cos(t * 0.45) * Math.min(ancho * 0.08, 70);
        puntero.objetivoY = alto * 0.48 + Math.sin(t * 0.38) * Math.min(alto * 0.06, 45);
      }

      // Seguimiento con inercia suave
      puntero.x += (puntero.objetivoX - puntero.x) * 0.075;
      puntero.y += (puntero.objetivoY - puntero.y) * 0.075;

      const radioBase = Math.min(ancho, alto) * 0.46;
      const pulso = Math.sin(t * 0.9) * 28;
      const radioAnillo = radioBase + pulso;
      const anchoBanda = Math.max(135, radioBase * 0.52);

      ctx.lineCap = "round";

      for (let i = 0; i < puntos.length; i += 1) {
        const p = puntos[i];
        const dx = p.bx - puntero.x;
        const dy = p.by - puntero.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const angulo = Math.atan2(dy, dx);

        // Campana gaussiana alrededor del anillo + onda sutil que viaja hacia afuera
        const distAnillo = dist - radioAnillo;
        const anillo = Math.exp(-(distAnillo * distAnillo) / (2 * anchoBanda * anchoBanda));
        const onda = 0.5 + 0.5 * Math.sin(dist * 0.018 - t * 1.9 + p.fase * 0.25);
        const intensidad = anillo * (0.55 + 0.45 * onda);

        // Desplazamiento sutil de antigravedad alejándose ligeramente del cursor
        const empuje = intensidad * 9;
        const px = p.bx + Math.cos(angulo) * empuje;
        const py = p.by + Math.sin(angulo) * empuje;

        if (intensidad < 0.04) {
          // Micro-puntito sutil de fondo lejos de la onda
          ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
          ctx.beginPath();
          ctx.arc(px, py, 1, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        const colorNorm = (angulo / (Math.PI * 2) + 0.5 + t * 0.04) % 1;
        const [r, g, b] = interpolarColor(colorNorm);
        const largo = 2.5 + intensidad * 11.5;
        const grosor = 1.4 + intensidad * 2.2;
        const alfa = 0.16 + intensidad * 0.78;

        const half = largo * 0.5;
        const cx = Math.cos(angulo) * half;
        const cy = Math.sin(angulo) * half;

        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alfa.toFixed(3)})`;
        ctx.lineWidth = grosor;
        ctx.beginPath();
        ctx.moveTo(px - cx, py - cy);
        ctx.lineTo(px + cx, py + cy);
        ctx.stroke();
      }

      if (!reducirMovimiento) {
        rafId = window.requestAnimationFrame(dibujar);
      }
    };

    construirMalla();
    window.addEventListener("resize", construirMalla);
    window.addEventListener("pointermove", alMover, { passive: true });
    window.addEventListener("pointerleave", alSalir);
    rafId = window.requestAnimationFrame(dibujar);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", construirMalla);
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerleave", alSalir);
    };
  }, []);

  return <canvas ref={canvasRef} className="auth-canvas" aria-hidden="true" />;
}
