"use client";

// Campo interactivo de partículas antigravedad para /login.
// - Distribución polar orgánica (sin rejilla cuadrada artificial) + polvo espacial con paralaje.
// - Física real de resorte-amortiguador (vx, vy) por partícula con estela de velocidad del cursor.
// - Anillo orgánico vivo (armónicos angulares) + onda expansiva al hacer clic.
import { useEffect, useRef } from "react";

const PALETA = [
  [52, 211, 153],  // esmeralda HQ
  [34, 211, 238],  // turquesa
  [59, 130, 246],  // azul eléctrico
  [139, 92, 246],  // violeta
  [45, 212, 191],  // menta
];

function colorSuave(t) {
  const n = PALETA.length;
  const pos = (((t % 1) + 1) % 1) * n;
  const i = Math.floor(pos);
  const f = pos - i;
  // Suavizado coseno entre stops
  const s = (1 - Math.cos(f * Math.PI)) * 0.5;
  const a = PALETA[i % n];
  const b = PALETA[(i + 1) % n];
  return [
    Math.round(a[0] + (b[0] - a[0]) * s),
    Math.round(a[1] + (b[1] - a[1]) * s),
    Math.round(a[2] + (b[2] - a[2]) * s),
  ];
}

// Ruido trigonométrico suave y rápido (sin dependencias externas)
function flujo(x, y, t) {
  return (
    Math.sin(x * 0.0045 + t * 0.7) * Math.cos(y * 0.0045 - t * 0.55) +
    0.5 * Math.sin((x + y) * 0.0032 - t * 0.9)
  );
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
    let ondas = []; // ripples al hacer clic

    const cursor = {
      x: 0,
      y: 0,
      tx: 0,
      ty: 0,
      vx: 0,
      vy: 0,
      activo: false,
      ultimoTiempo: 0,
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
      const maxR = Math.hypot(cx, cy) * 1.08;

      // 1) Distribución en anillos polares orgánicos (sin filas cuadradas)
      const nuevas = [];
      const pasoRadial = ancho < 640 ? 28 : 30;
      const rInicio = Math.min(ancho, alto) * 0.14;
      let idx = 0;

      for (let r = rInicio; r <= maxR; r += pasoRadial) {
        const circunferencia = 2 * Math.PI * r;
        const cantidad = Math.max(14, Math.round(circunferencia / (pasoRadial * 1.08)));
        const desfaseAnillo = (idx * 2.3999632) % (Math.PI * 2); // ángulo áureo

        for (let j = 0; j < cantidad; j += 1) {
          const ang = (j / cantidad) * Math.PI * 2 + desfaseAnillo;
          // Pequeña variación orgánica en radio y ángulo
          const dr = Math.sin(idx * 17.3 + j * 3.1) * (pasoRadial * 0.24);
          const da = Math.cos(idx * 11.7 + j * 5.3) * 0.045;
          const rr = r + dr;
          const aa = ang + da;
          const bx = cx + Math.cos(aa) * rr;
          const by = cy + Math.sin(aa) * rr;

          if (bx < -40 || bx > ancho + 40 || by < -40 || by > alto + 40) continue;

          nuevas.push({
            bx,
            by,
            x: bx,
            y: by,
            vx: 0,
            vy: 0,
            z: 0.45 + ((idx * 7 + j * 13) % 100) / 140, // profundidad 0.45..1.16
            semilla: (idx * 1.37 + j * 0.73) % (Math.PI * 2),
            anguloBase: aa,
          });
        }
        idx += 1;
      }
      particulas = nuevas;

      // 2) Polvo espacial muy fino en todo el lienzo (efecto profundidad de la captura)
      const totalPolvo = ancho < 640 ? 110 : 220;
      const nuevoPolvo = [];
      for (let i = 0; i < totalPolvo; i += 1) {
        const sx = Math.abs(Math.sin(i * 12.9898 + 1.23) * 43758.5453) % 1;
        const sy = Math.abs(Math.sin(i * 78.233 + 4.56) * 24634.6345) % 1;
        nuevoPolvo.push({
          x: sx * ancho,
          y: sy * alto,
          r: 0.65 + (i % 4) * 0.28,
          z: 0.25 + (i % 5) * 0.16,
          alfa: 0.12 + (i % 6) * 0.04,
          fase: i * 0.61,
        });
      }
      polvo = nuevoPolvo;

      if (!cursor.activo) {
        cursor.x = cx;
        cursor.y = cy;
        cursor.tx = cx;
        cursor.ty = cy;
      }
    };

    const alMover = (e) => {
      const ahora = performance.now();
      const dt = Math.max(8, ahora - (cursor.ultimoTiempo || ahora - 16));
      const nx = e.clientX;
      const ny = e.clientY;
      cursor.vx = Math.max(-45, Math.min(45, ((nx - cursor.tx) / dt) * 16));
      cursor.vy = Math.max(-45, Math.min(45, ((ny - cursor.ty) / dt) * 16));
      cursor.tx = nx;
      cursor.ty = ny;
      cursor.activo = true;
      cursor.ultimoTiempo = ahora;
    };

    const alSalir = () => {
      cursor.activo = false;
    };

    const alClic = (e) => {
      // No disparar onda si el usuario hizo clic dentro de la tarjeta blanca
      if (e.target && e.target.closest && e.target.closest(".auth-tarjeta")) return;
      ondas.push({ x: e.clientX, y: e.clientY, r: 10, fuerza: 1 });
      if (ondas.length > 4) ondas.shift();
    };

    const dibujar = (ahora) => {
      const t = ahora * 0.001;
      ctx.clearRect(0, 0, ancho, alto);

      const cx = ancho * 0.5;
      const cy = alto * 0.5;

      // Si no se mueve el ratón, el foco flota en una órbita orgánica muy suave
      if (!cursor.activo) {
        cursor.tx = cx + Math.cos(t * 0.34) * Math.min(ancho * 0.06, 56);
        cursor.ty = cy + Math.sin(t * 0.28) * Math.min(alto * 0.05, 38);
      }

      // Inercia sedosa del foco y decaimiento de velocidad del mouse
      cursor.x += (cursor.tx - cursor.x) * 0.085;
      cursor.y += (cursor.ty - cursor.y) * 0.085;
      cursor.vx *= 0.88;
      cursor.vy *= 0.88;

      // Paralaje 3D sutil según la posición del ratón respecto al centro
      const parX = ((cursor.x - cx) / Math.max(1, cx)) * 18;
      const parY = ((cursor.y - cy) / Math.max(1, cy)) * 14;

      // 1) Dibujar polvo espacial de fondo
      for (let i = 0; i < polvo.length; i += 1) {
        const s = polvo[i];
        const px = s.x - parX * s.z;
        const py = s.y - parY * s.z;
        const parpadeo = 0.72 + 0.28 * Math.sin(t * 1.4 + s.fase);
        ctx.fillStyle = `rgba(186, 210, 232, ${(s.alfa * parpadeo).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2) Actualizar ondas expansivas de clic
      for (let k = ondas.length - 1; k >= 0; k -= 1) {
        ondas[k].r += 11;
        ondas[k].fuerza *= 0.962;
        if (ondas[k].fuerza < 0.03) ondas.splice(k, 1);
      }

      // 3) Física + renderizado del campo de partículas
      const radioBase = Math.min(ancho, alto) * 0.43;
      const anchoBanda = Math.max(145, radioBase * 0.56);
      const radioMouse = 210;
      const kResorte = 0.065;
      const friccion = 0.82;

      ctx.lineCap = "round";

      for (let i = 0; i < particulas.length; i += 1) {
        const p = particulas[i];

        // Posición objetivo con paralaje + respiración orgánica de flujo
        const f = flujo(p.bx, p.by, t);
        const objX = p.bx - parX * p.z + Math.cos(f * Math.PI) * 5.5;
        const objY = p.by - parY * p.z + Math.sin(f * Math.PI) * 5.5;

        // Fuerza de resorte hacia su posición de equilibrio
        p.vx += (objX - p.x) * kResorte;
        p.vy += (objY - p.y) * kResorte;

        // Interacción magnética + estela de velocidad con el cursor
        const mdx = p.x - cursor.x;
        const mdy = p.y - cursor.y;
        const mdist = Math.hypot(mdx, mdy) || 0.001;

        let energiaCursor = 0;
        if (mdist < radioMouse) {
          const factor = 1 - mdist / radioMouse;
          const suave = factor * factor;
          energiaCursor = suave;
          // Repulsión suave antigravedad + arrastre de la estela del ratón
          const nx = mdx / mdist;
          const ny = mdy / mdist;
          p.vx += nx * suave * 2.4 + cursor.vx * suave * 0.22;
          p.vy += ny * suave * 2.4 + cursor.vy * suave * 0.22;
        }

        // Ondas expansivas al clic
        let energiaOnda = 0;
        for (let k = 0; k < ondas.length; k += 1) {
          const w = ondas[k];
          const wdx = p.x - w.x;
          const wdy = p.y - w.y;
          const wdist = Math.hypot(wdx, wdy) || 0.001;
          const diff = Math.abs(wdist - w.r);
          if (diff < 75) {
            const wf = (1 - diff / 75) * w.fuerza;
            energiaOnda = Math.max(energiaOnda, wf);
            p.vx += (wdx / wdist) * wf * 3.8;
            p.vy += (wdy / wdist) * wf * 3.8;
          }
        }

        // Integración con amortiguación sedosa
        p.vx *= friccion;
        p.vy *= friccion;
        p.x += p.vx;
        p.y += p.vy;

        // Anillo vivo con deformación orgánica (membrana líquida) alrededor del foco
        const dx = p.x - (cx * 0.62 + cursor.x * 0.38);
        const dy = p.y - (cy * 0.62 + cursor.y * 0.38);
        const dist = Math.hypot(dx, dy) || 0.001;
        const angulo = Math.atan2(dy, dx);

        const deformacion =
          Math.sin(angulo * 3 + t * 0.65) * 28 +
          Math.cos(angulo * 2 - t * 0.45) * 20 +
          Math.sin(t * 0.85) * 18;
        const distAnillo = dist - (radioBase + deformacion);
        const anillo = Math.exp(-(distAnillo * distAnillo) / (2 * anchoBanda * anchoBanda));

        // Onda viajera radial suave
        const pulsoRadial = 0.62 + 0.38 * Math.sin(dist * 0.015 - t * 1.45 + p.semilla * 0.35);
        const velocidad = Math.hypot(p.vx, p.vy);
        const intensidad = Math.min(
          1,
          anillo * pulsoRadial + energiaCursor * 0.58 + energiaOnda * 0.7 + Math.min(0.35, velocidad * 0.05)
        );

        if (intensidad < 0.05) continue;

        // Orientación: mezcla dirección radial con el vector de movimiento real (se peinan al pasar el mouse!)
        let angFinal = angulo;
        if (velocidad > 0.25) {
          const angVel = Math.atan2(p.vy, p.vx);
          const mezcla = Math.min(0.65, velocidad * 0.12);
          const vxMix = Math.cos(angulo) * (1 - mezcla) + Math.cos(angVel) * mezcla;
          const vyMix = Math.sin(angulo) * (1 - mezcla) + Math.sin(angVel) * mezcla;
          angFinal = Math.atan2(vyMix, vxMix);
        }

        // Color armónico por ángulo + ligero brillo al interactuar
        const colorPos = angulo / (Math.PI * 2) + 0.5 + t * 0.025 + p.z * 0.06;
        const [r, g, b] = colorSuave(colorPos);

        const escalaZ = 0.72 + p.z * 0.36;
        const largo = (3.2 + intensidad * 11.5 + Math.min(6, velocidad * 0.8)) * escalaZ;
        const grosor = (1.6 + intensidad * 2.4) * escalaZ;
        const alfa = Math.min(0.92, 0.08 + intensidad * 0.82);

        const half = largo * 0.5;
        const ox = Math.cos(angFinal) * half;
        const oy = Math.sin(angFinal) * half;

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
