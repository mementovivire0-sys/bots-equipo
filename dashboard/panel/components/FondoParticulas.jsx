"use client";

// Campo interactivo de partículas v3 — Efecto domo 3D / lente antigravedad.
// - Distribución limpia y muy espaciada (paso ~54px) para cápsulas gorditas y nítidas (sin ruido).
// - Proyección de domo 3D centrada en el cursor con física elástica: al mover el ratón, el lienzo
//   entero se abomba en perspectiva radial y las cápsulas crecen, se inclinan y regresan flotando.
// - Onda esférica 3D gigante al hacer clic recorriendo toda la pantalla.
import { useEffect, useRef } from "react";
import { sonidoOnda } from "@/lib/sonidos";

const PALETA = [
  [52, 211, 153],  // esmeralda HQ
  [34, 211, 238],  // cian
  [59, 130, 246],  // azul eléctrico
  [139, 92, 246],  // violeta
  [45, 212, 191],  // turquesa menta
];

function colorSuave(t) {
  const n = PALETA.length;
  const pos = (((t % 1) + 1) % 1) * n;
  const i = Math.floor(pos);
  const f = pos - i;
  const s = (1 - Math.cos(f * Math.PI)) * 0.5;
  const a = PALETA[i % n];
  const b = PALETA[(i + 1) % n];
  return [
    Math.round(a[0] + (b[0] - a[0]) * s),
    Math.round(a[1] + (b[1] - a[1]) * s),
    Math.round(a[2] + (b[2] - a[2]) * s),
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
    let polvo = [];
    let ondas = [];

    // Foco con resorte suave (sensación de peso elástico siguiendo el cursor)
    const foco = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      tx: 0,
      ty: 0,
      activo: false,
      impulso: 0,
      ultX: 0,
      ultY: 0,
    };

    const inicializar = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ancho = window.innerWidth;
      alto = window.innerHeight;
      canvas.width = Math.floor(ancho * dpr);
      canvas.height = Math.floor(alto * dpr);
      canvas.style.width = `${ancho}px`;
      canvas.style.height = `${alto}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cx = ancho * 0.5;
      const cy = alto * 0.5;
      const maxR = Math.hypot(ancho, alto) * 0.78;

      // Malla polar muy limpia y espaciada (mucho aire alrededor de cada cápsula)
      const paso = ancho < 640 ? 42 : 54;
      const nuevos = [];
      let anillo = 0;

      for (let r = paso * 0.8; r <= maxR; r += paso) {
        const circunf = 2 * Math.PI * r;
        const n = Math.max(10, Math.round(circunf / (paso * 1.05)));
        const offset = (anillo * 2.3999632) % (Math.PI * 2);

        for (let j = 0; j < n; j += 1) {
          const ang = (j / n) * Math.PI * 2 + offset;
          const dr = Math.sin(anillo * 11.3 + j * 3.7) * (paso * 0.14);
          const da = Math.cos(anillo * 6.1 + j * 4.9) * 0.028;
          const rr = r + dr;
          const aa = ang + da;
          const bx = cx + Math.cos(aa) * rr;
          const by = cy + Math.sin(aa) * rr;

          if (bx < -80 || bx > ancho + 80 || by < -80 || by > alto + 80) continue;

          nuevos.push({
            bx,
            by,
            fase: (anillo * 0.41 + j * 0.23) % (Math.PI * 2),
            escala: 0.88 + ((anillo * 13 + j * 19) % 100) / 360,
          });
        }
        anillo += 1;
      }
      puntos = nuevos;

      // Polvo muy sutil disperso
      const totalPolvo = ancho < 640 ? 80 : 150;
      const nuevoPolvo = [];
      for (let i = 0; i < totalPolvo; i += 1) {
        const sx = Math.abs(Math.sin(i * 12.9898 + 1.23) * 43758.5453) % 1;
        const sy = Math.abs(Math.sin(i * 78.233 + 4.56) * 24634.6345) % 1;
        nuevoPolvo.push({
          x: sx * ancho,
          y: sy * alto,
          r: 0.75 + (i % 3) * 0.25,
          alfa: 0.09 + (i % 4) * 0.03,
        });
      }
      polvo = nuevoPolvo;

      if (!foco.activo) {
        foco.x = cx;
        foco.y = cy;
        foco.tx = cx;
        foco.ty = cy;
        foco.ultX = cx;
        foco.ultY = cy;
      }
    };

    const alMover = (e) => {
      const nx = e.clientX;
      const ny = e.clientY;
      const d = Math.hypot(nx - foco.ultX, ny - foco.ultY);
      foco.impulso = Math.min(48, foco.impulso * 0.72 + d * 0.5);
      foco.ultX = nx;
      foco.ultY = ny;
      foco.tx = nx;
      foco.ty = ny;
      foco.activo = true;
    };

    const alSalir = () => {
      foco.activo = false;
    };

    const alClic = (e) => {
      if (e.target && e.target.closest && e.target.closest(".auth-tarjeta")) return;
      sonidoOnda();
      ondas.push({
        x: e.clientX,
        y: e.clientY,
        r: 18,
        velocidad: 14,
        fuerza: 1.0,
      });
      if (ondas.length > 4) ondas.shift();
    };

    const dibujar = (ahora) => {
      const t = ahora * 0.001;
      ctx.clearRect(0, 0, ancho, alto);

      const cx = ancho * 0.5;
      const cy = alto * 0.5;

      // En reposo flota muy suave en el centro
      if (!foco.activo) {
        foco.tx = cx + Math.cos(t * 0.32) * Math.min(ancho * 0.045, 42);
        foco.ty = cy + Math.sin(t * 0.26) * Math.min(alto * 0.035, 30);
      }

      // Resorte elástico sedoso siguiendo al cursor
      foco.vx = (foco.vx + (foco.tx - foco.x) * 0.036) * 0.82;
      foco.vy = (foco.vy + (foco.ty - foco.y) * 0.036) * 0.82;
      foco.x += foco.vx;
      foco.y += foco.vy;
      foco.impulso *= 0.93;

      // 1) Polvo sutil de fondo
      for (let i = 0; i < polvo.length; i += 1) {
        const s = polvo[i];
        ctx.fillStyle = `rgba(180, 210, 232, ${s.alfa})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2) Ondas esféricas 3D al hacer clic
      const maxDiag = Math.hypot(ancho, alto) * 1.1;
      for (let k = ondas.length - 1; k >= 0; k -= 1) {
        ondas[k].r += ondas[k].velocidad;
        ondas[k].fuerza = Math.max(0, 1 - ondas[k].r / maxDiag);
        if (ondas[k].fuerza <= 0.02) ondas.splice(k, 1);
      }

      // 3) Proyección de domo 3D + anillo de cápsulas gorditas
      const dimRef = Math.min(ancho, alto);
      const radioAnillo = dimRef * 0.46 + Math.sin(t * 0.72) * 28 + Math.min(80, foco.impulso * 2.2);
      const anchoBanda = Math.max(175, dimRef * 0.30);

      ctx.lineCap = "round";

      for (let i = 0; i < puntos.length; i += 1) {
        const p = puntos[i];

        // Respiración orgánica base
        const baseX = p.bx + Math.cos(t * 0.45 + p.fase) * 3.5;
        const baseY = p.by + Math.sin(t * 0.40 + p.fase) * 3.5;

        const dx0 = baseX - foco.x;
        const dy0 = baseY - foco.y;
        const dist0 = Math.hypot(dx0, dy0) || 0.001;
        const angulo = Math.atan2(dy0, dx0);

        // Deformación orgánica de la membrana del anillo
        const deform =
          Math.sin(angulo * 3 + t * 0.5) * 38 +
          Math.cos(angulo * 2 - t * 0.38) * 26;
        const distAnillo = dist0 - (radioAnillo + deform);
        const anillo = Math.exp(-(distAnillo * distAnillo) / (2 * anchoBanda * anchoBanda));

        // Onda viajera radial muy suave hacia afuera
        const ola = 0.72 + 0.28 * Math.sin(dist0 * 0.011 - t * 1.45 + p.fase * 0.25);

        // Hueco central limpio alrededor del cursor/tarjeta
        const hueco = Math.min(1, Math.max(0, (dist0 - dimRef * 0.14) / (dimRef * 0.20)));

        // Contribución de ondas de clic (esféricas 3D)
        let elevacionOnda = 0;
        let empujeOndaX = 0;
        let empujeOndaY = 0;
        for (let k = 0; k < ondas.length; k += 1) {
          const w = ondas[k];
          const wdx = baseX - w.x;
          const wdy = baseY - w.y;
          const wdist = Math.hypot(wdx, wdy) || 0.001;
          const diff = Math.abs(wdist - w.r);
          const bandaOnda = 165;
          if (diff < bandaOnda) {
            const c = Math.cos((diff / bandaOnda) * (Math.PI * 0.5));
            const wf = c * c * w.fuerza;
            elevacionOnda = Math.max(elevacionOnda, wf);
            empujeOndaX += (wdx / wdist) * wf * 28;
            empujeOndaY += (wdy / wdist) * wf * 28;
          }
        }

        const intensidad = Math.min(1, anillo * ola * hueco + elevacionOnda * 0.9);
        if (intensidad < 0.035) continue;

        // Efecto Domo 3D: las partículas en el anillo se abomban suavemente hacia afuera en perspectiva
        const elevacionDomo = intensidad * (26 + Math.min(24, foco.impulso * 0.8));
        const px = baseX + Math.cos(angulo) * elevacionDomo + empujeOndaX;
        const py = baseY + Math.sin(angulo) * elevacionDomo + empujeOndaY;

        // Color vibrante y limpio alrededor del anillo
        const colorPos = angulo / (Math.PI * 2) + 0.5 + t * 0.018;
        const [r, g, b] = colorSuave(colorPos);

        // Cápsulas gorditas y limpias (estilo píldora de Antigravity)
        const grosor = (2.4 + intensidad * 3.4 + elevacionOnda * 1.6) * p.escala;
        const largo = (2.6 + intensidad * 9.0 + elevacionOnda * 6.0) * p.escala;
        const alfa = Math.min(0.96, 0.08 + intensidad * 0.88);

        const half = largo * 0.5;
        const ox = Math.cos(angulo) * half;
        const oy = Math.sin(angulo) * half;

        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alfa.toFixed(3)})`;
        ctx.lineWidth = grosor;
        ctx.beginPath();
        ctx.moveTo(px - ox, py - oy);
        ctx.lineTo(px + ox, py + oy);
        ctx.stroke();
      }

      if (!reducirMovimiento) {
        rafId = window.requestAnimationFrame(dibujar);
      }
    };

    inicializar();
    window.addEventListener("resize", inicializar);
    window.addEventListener("pointermove", alMover, { passive: true });
    window.addEventListener("pointerleave", alSalir);
    window.addEventListener("pointerdown", alClic, { passive: true });
    rafId = window.requestAnimationFrame(dibujar);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", inicializar);
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerleave", alSalir);
      window.removeEventListener("pointerdown", alClic);
    };
  }, []);

  return <canvas ref={canvasRef} className="auth-canvas" aria-hidden="true" />;
}
