// Sonidos táctiles suaves estilo Loom de macOS (Web Audio API, sin archivos externos).
// Respeta preferencia del usuario en localStorage ("hq_sonidos_silencio").

const STORAGE_SILENCIO = "hq_sonidos_silencio";
let audioCtx = null;

function obtenerCtx() {
  if (typeof window === "undefined") return null;
  if (localStorage.getItem(STORAGE_SILENCIO) === "1") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function sonidosActivos() {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(STORAGE_SILENCIO) !== "1";
}

export function alternarSonidos() {
  if (typeof window === "undefined") return true;
  const silenciado = localStorage.getItem(STORAGE_SILENCIO) === "1";
  if (silenciado) {
    localStorage.removeItem(STORAGE_SILENCIO);
    sonidoPaso();
    return true;
  }
  localStorage.setItem(STORAGE_SILENCIO, "1");
  return false;
}

// Nota cálida estilo marimba / madera cristalina (como los sonidos de Loom en macOS)
function tocarNota(ctx, { freq, inicio, duracion = 0.24, volumen = 0.08, tipo = "sine", freqFin = null }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(freq, inicio);
  if (freqFin) {
    osc.frequency.exponentialRampToValueAtTime(freqFin, inicio + duracion);
  }
  gain.gain.setValueAtTime(0.0001, inicio);
  gain.gain.exponentialRampToValueAtTime(volumen, inicio + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(inicio);
  osc.stop(inicio + duracion + 0.02);
}

// Pop sutil estilo Loom al cambiar de paso (correo -> contraseña)
export function sonidoPaso() {
  const ctx = obtenerCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tocarNota(ctx, { freq: 440, freqFin: 587.33, inicio: t, duracion: 0.075, volumen: 0.055, tipo: "sine" });
}

// Chime cálido ascendente de 2 notas + armónico al entrar a HeadQuarters (acompaña el zoom)
export function sonidoEntrar() {
  const ctx = obtenerCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  // Acorde suave C5 -> G5 + brillo C6 (sensación "step-in" de Loom macOS)
  tocarNota(ctx, { freq: 523.25, inicio: t, duracion: 0.26, volumen: 0.075, tipo: "sine" });
  tocarNota(ctx, { freq: 659.25, inicio: t + 0.065, duracion: 0.28, volumen: 0.065, tipo: "triangle" });
  tocarNota(ctx, { freq: 783.99, inicio: t + 0.13, duracion: 0.36, volumen: 0.08, tipo: "sine" });
  tocarNota(ctx, { freq: 1046.5, inicio: t + 0.16, duracion: 0.32, volumen: 0.03, tipo: "sine" });
}

// Confirmación cristalina (ej. código enviado o cuenta creada)
export function sonidoExito() {
  const ctx = obtenerCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tocarNota(ctx, { freq: 587.33, inicio: t, duracion: 0.18, volumen: 0.06, tipo: "sine" });
  tocarNota(ctx, { freq: 880, inicio: t + 0.08, duracion: 0.28, volumen: 0.065, tipo: "sine" });
}

// Sub-pulso aireado y muy suave al hacer clic en el fondo de partículas (onda 3D)
export function sonidoOnda() {
  const ctx = obtenerCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tocarNota(ctx, { freq: 260, freqFin: 390, inicio: t, duracion: 0.14, volumen: 0.035, tipo: "sine" });
}
