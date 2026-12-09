"use client";

// Campo interactivo de partículas antigravedad v2 (inspirado fielmente en Google Antigravity):
// - Cápsulas cortas, gorditas y muy espaciadas (mucho aire visual, cero palitos amontonados).
// - El gran anillo sigue directamente al ratón con física elástica (resorte + amortiguación).
// - Onda expansiva amplia y gratificante al mover el ratón y al hacer clic recorriendo toda la pantalla.
import { useEffect, useRef } from "react";

const PALETA = [
  [52, 211, 153],  // esmeralda HQ
  [34, 211, 238],  // turquesa
  [59, 130, 246],  // azul vivo
  [129, 140, 248], // índigo
  [168, 85, 247],  // violeta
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
    let particulas = [];
    let polvo = [];
    let ondas = [];

    // Foco con física de resorte real que persigue 100% al cursor
    const foco = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      tx: 0,
      ty: 0,
      activo: false,
      rapidezMouse: 0,
      ultimoX: 0,
      ultimoY: 0,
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
      const maxR = Math.hypot(ancho, alto) * 0.72;

      // Espaciado generoso (mucho aire entre cápsulas, como en Antigravity)
      const paso = ancho < 640 ? 38 : 46;
      const nuevas = [];
      let anilloIdx = 0;

      for (let r = paso * 0.9; r <= maxR; r += paso) {
        const circunferencia = 2 * Math.PI * r;
        const cantidad = Math.max(10, Math.round(circunferencia / (paso * 1.06)));
        const desfase = (anilloIdx * 2.3999632) % (Math.PI * 2);

        for (let j = 0; j < cantidad; j += 1) {
          const ang = (j / cantidad) * Math.PI * 2 + desfase;
          const dr = Math.sin(anilloIdx * 13.7 + j * 4.1) * (paso * 0.18);
          const da = Math.cos(anilloIdx * 7.3 + j * 5.9) * 0.035;
          const rr = r + dr;
          const aa = ang + da;
          const bx = cx + Math.cos(aa) * rr;
          const by = cy + Math.sin(aa) * rr;

          if (bx < -60 || bx > ancho + 60 || by < -60 || by > alto + 60) continue;

          nuevas.push({
            bx,
            by,
            x: bx,
            y: by,
            vx: 0,
            vy: 0,
            fase: (anilloIdx * 0.53 + j * 0.29) % (Math.PI * 2),
            escala: 0.85 + ((anilloIdx * 11 + j * 17) % 100) / 300,
          });
        }
        anilloIdx += 1;
      }
      particulas = nuevas;

      // Polvo muy fino y sutil en todo el fondo
      const totalPolvo = ancho < 640 ? 90 : 180;
      const nuevoPolvo = [];
      for (let i = 0; i < totalPolvo; i += 1) {
        const sx = Math.abs(Math.sin(i * 12.9898 + 1.23) * 43758.5453) % 1;
        const sy = Math.abs(Math.sin(i * 78.233 + 4.56) * 24634.6345) % 1;
        nuevoPolvo.push({
          x: sx * ancho,
          y: sy * alto,
          r: 0.7 + (i % 3) * 0.25,
          alfa: 0.10 + (i % 5) * 0.03,
        });
      }
      polvo = nuevoPolvo;

      if (!foco.activo) {
        foco.x = cx;
        foco.y = cy;
        foco.tx = cx;
        foco.ty = cy;
        foco.ultimoX = cx;
        foco.ultimoY = cy;
      }
    };

    const alMover = (e) => {
      const nx = e.clientX;
      const ny = e.clientY;
      const dist = Math.hypot(nx - foco.ultimoX, ny - foco.ultimoY);
      foco.rapidezMouse = Math.min(40, foco.rapidezMouse * 0.65 + dist * 0.45);
      foco.ultimoX = nx;
      foco.ultimoY = ny;
      foco.tx = nx;
      foco.ty = ny;
      foco.activo = true;
    };

    const alSalir = () => {
      foco.activo = false;
    };

    const alClic = (e) => {
      if (e.target && e.target.closest && e.target.closest(".auth-tarjeta")) return;
      ondas.push({
        x: e.clientX,
        y: e.clientY,
        r: 20,
        velocidad: 13.5,
        fuerza: 1.0,
      });
      if (ondas.length > 4) ondas.shift();
    };

    const dibujar = (ahora) => {
      const t = ahora * 0.001;
      ctx.clearRect(0, 0, ancho, alto);

      const cx = ancho * 0.5;
      const cy = alto * 0.5;

      // Si el ratón salió, vuelve suavemente a respirar en el centro
      if (!foco.activo) {
        foco.tx = cx + Math.cos(t * 0.35) * Math.min(ancho * 0.05, 48);
        foco.ty = cy + Math.sin(t * 0.28) * Math.min(alto * 0.04, 34);
      }

      // Física elástica del foco siguiendo al cursor (sensación de peso sedoso)
      foco.vx = (foco.vx + (foco.tx - foco.x) * 0.042) * 0.80;
      foco.vy = (foco.vy + (foco.ty - foco.y) * 0.042) * 0.80;
      foco.x += foco.vx;
      foco.y += foco.vy;
      foco.rapidezMouse *= 0.92;

      // Polvo espacial muy tenue
      for (let i = 0; i < polvo.length; i += 1) {
        const s = polvo[i];
        ctx.fillStyle = `rgba(180, 210, 230, ${s.alfa})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Actualizar ondas expansivas grandes (recorren toda la pantalla)
      const maxDiag = Math.hypot(ancho, alto) * 1.05;
      for (let k = ondas.length - 1; k >= 0; k -= 1) {
        ondas[k].r += ondas[k].velocidad;
        ondas[k].fuerza = Math.max(0, 1 - ondas[k].r / maxDiag);
        if (ondas[k].fuerza <= 0.02) ondas.splice(k, 1);
      }

      // Gran anillo majestuoso centrado en el foco del ratón
      const dimRef = Math.min(ancho, alto);
      const expansionDinamica = Math.min(75, foco.rapidezMouse * 2.4);
      const radioAnillo = dimRef * 0.44 + Math.sin(t * 0.8) * 26 + expansionDinamica;
      const anchoBanda = Math.max(155, dimRef * 0.28);
      const radioEmpuje = Math.max(260, dimRef * 0.36);

      ctx.lineCap = "round";

      for (let i = 0; i < particulas.length; i += 1) {
        const p = particulas[i];

        // Flotación suave orgánica en reposo
        const eqX = p.bx + Math.cos(t * 0.55 + p.fase) * 4;
        const eqY = p.by + Math.sin(t * 0.48 + p.fase) * 4;

        // Resorte elástico hacia su punto de equilibrio
        p.vx += (eqX - p.x) * 0.055;
        p.vy += (eqY - p.y) * 0.055;

        // Onda de empuje amplia siguiendo el foco del ratón
        const dx = p.x - foco.x;
        const dy = p.y - foco.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const angulo = Math.atan2(dy, dx);

        if (dist < radioEmpuje) {
          const f = 1 - dist / radioEmpuje;
          const suave = f * f;
          p.vx += (dx / dist) * suave * (1.8 + foco.rapidezMouse * 0.08) + foco.vx * suave * 0.18;
          p.vy += (dy / dist) * suave * (1.8 + foco.rapidezMouse * 0.08) + foco.vy * suave * 0.18;
        }

        // Onda expansiva grande al hacer clic
        let impulsoOnda = 0;
        for (let k = 0; k < ondas.length; k += 1) {
          const w = ondas[k];
          const wdx = p.x - w.x;
          const wdy = p.y - w.y;
          const wdist = Math.hypot(wdx, wdy) || 0.001;
          const diff = Math.abs(wdist - w.r);
          const grosorOla = 145;
          if (diff < grosorOla) {
            const coseno = Math.cos((diff / grosorOla) * (Math.PI * 0.5));
            const wf = coseno * coseno * w.fuerza;
            impulsoOnda = Math.max(impulsoOnda, wf);
            p.vx += (wdx / wdist) * wf * 4.2;
            p.vy += (wdy / wdist) * wf * 4.2;
          }
        }

        // Amortiguación sedosa
        p.vx *= 0.83;
        p.vy *= 0.83;
        p.x += p.vx;
        p.y += p.vy;

        // Forma del anillo orgánico (membrana líquida que se deforma suave con armónicos)
        const deform =
          Math.sin(angulo * 3 + t * 0.55) * 34 +
          Math.cos(angulo * 2 - t * 0.42) * 24;
        const distAnillo = dist - (radioAnillo + deform);
        const anillo = Math.exp(-(distAnillo * distAnillo) / (2 * anchoBanda * anchoBanda));

        // Onda radial lenta que respira hacia afuera
        const respiracion = 0.68 + 0.32 * Math.sin(dist * 0.012 - t * 1.6 + p.fase * 0.2);

        // Atenuación suave en el centro mismo del foco (para que se vea el halo hueco limpio)
        const huecoCentro = Math.min(1, Math.max(0, (dist - dimRef * 0.12) / (dimRef * 0.18)));

        const intensidad = Math.min(1, anillo * respiracion * huecoCentro + impulsoOnda * 0.85);
        if (intensidad < 0.04) continue;

        // Color vibrante y limpio rotando muy despacio alrededor del anillo
        const colorPos = angulo / (Math.PI * 2) + 0.5 + t * 0.02;
        const [r, g, b] = colorSuave(colorPos);

        // Cápsulas cortas y gorditas (proporción Antigravity ~2.2x, nunca palitos flacos)
        const grosor = (2.1 + intensidad * 3.1 + impulsoOnda * 1.4) * p.escala;
        const largo = (2.8 + intensidad * 8.2 + impulsoOnda * 5.0) * p.escala;
        const alfa = Math.min(0.95, 0.10 + intensidad * 0.86);

        const half = largo * 0.5;
        const ox = Math.cos(angulo) * half;
        const oy = Math.sin(angulo) * half;

        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alfa.toFixed(3)})`;
        ctx.lineWidth = grosor;
        ctx.beginPath();
        ctx.moveTo(p.x - ox, p.y - oy);
        ctx.lineTo(p.x + ox, p.y + oy);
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
