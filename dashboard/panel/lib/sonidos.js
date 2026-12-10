// Sonidos ambientales calmados (paz, océano, brisa suave y vacío) usando Web Audio API.
// Sin archivos externos, sin pitidos agudos y con preferencia de silencio en localStorage.

const STORAGE_SILENCIO = "hq_sonidos_silencio";
let audioCtx = null;
let bufferRuido = null;
let ultimoEntrar = 0;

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

// Genera ruido rosa suave una sola vez (base orgánica para brisa / oleaje calmado)
function obtenerRuidoRosa(ctx) {
  if (bufferRuido && bufferRuido.sampleRate === ctx.sampleRate) return bufferRuido;
  const tam = Math.floor(ctx.sampleRate * 1.4);
  const buf = ctx.createBuffer(1, tam, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < tam; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
    b6 = white * 0.115926;
  }
  bufferRuido = buf;
  return buf;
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

// Brisa / ola suave filtrada (acompaña el movimiento de zoom como aire en calma)
function tocarBrisa(ctx, { inicio, duracion = 0.85, volumen = 0.14, freqInicio = 180, freqPico = 560, freqFin = 220 }) {
  const src = ctx.createBufferSource();
  src.buffer = obtenerRuidoRosa(ctx);

  const filtro = ctx.createBiquadFilter();
  filtro.type = "lowpass";
  filtro.Q.setValueAtTime(1.2, inicio);
  filtro.frequency.setValueAtTime(freqInicio, inicio);
  filtro.frequency.exponentialRampToValueAtTime(freqPico, inicio + duracion * 0.42);
  filtro.frequency.exponentialRampToValueAtTime(freqFin, inicio + duracion);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, inicio);
  gain.gain.exponentialRampToValueAtTime(volumen, inicio + duracion * 0.32);
  gain.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);

  src.connect(filtro);
  filtro.connect(gain);
  gain.connect(ctx.destination);
  src.start(inicio);
  src.stop(inicio + duracion + 0.05);
}

// Tono cálido y profundo pasado por filtro pasa-bajos (paz / vacío / amplitud)
function tocarPad(ctx, { freq, inicio, ataque = 0.12, duracion = 0.95, volumen = 0.04, freqFin = null }) {
  const osc = ctx.createOscillator();
  const filtro = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, inicio);
  if (freqFin) {
    osc.frequency.exponentialRampToValueAtTime(freqFin, inicio + duracion);
  }

  filtro.type = "lowpass";
  filtro.frequency.setValueAtTime(750, inicio);

  gain.gain.setValueAtTime(0.0001, inicio);
  gain.gain.exponentialRampToValueAtTime(volumen, inicio + ataque);
  gain.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);

  osc.connect(filtro);
  filtro.connect(gain);
  gain.connect(ctx.destination);
  osc.start(inicio);
  osc.stop(inicio + duracion + 0.05);
}

// Soplo / gota ultra sutil al cambiar de paso (correo -> contraseña)
export function sonidoPaso() {
  const ctx = obtenerCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tocarPad(ctx, { freq: 293.66, freqFin: 329.63, inicio: t, ataque: 0.025, duracion: 0.16, volumen: 0.028 });
}

// Una sola ola calma + tono grave sincronizado que acompaña el zoom al entrar a HeadQuarters (sin eco final)
export function sonidoEntrar() {
  const ahora = Date.now();
  if (ahora - ultimoEntrar < 1500) return;
  ultimoEntrar = ahora;

  const ctx = obtenerCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  // Una única brisa oceánica suave sincronizada con el zoom
  tocarBrisa(ctx, { inicio: t, duracion: 0.78, volumen: 0.16, freqInicio: 160, freqPico: 500, freqFin: 175 });
  // Un solo tono grave cálido en la misma envolvente (paz y amplitud, sin segunda onda ni eco)
  tocarPad(ctx, { freq: 220.0, inicio: t, ataque: 0.14, duracion: 0.78, volumen: 0.036 });
}

// Confirmación serena (dos tonos graves suaves con aire)
export function sonidoExito() {
  const ctx = obtenerCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tocarPad(ctx, { freq: 261.63, inicio: t, ataque: 0.06, duracion: 0.45, volumen: 0.034 });
  tocarPad(ctx, { freq: 392.0, inicio: t + 0.10, ataque: 0.08, duracion: 0.60, volumen: 0.030 });
}

// Gota calma en agua profunda al hacer clic en las partículas (onda 3D)
export function sonidoOnda() {
  const ctx = obtenerCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  tocarBrisa(ctx, { inicio: t, duracion: 0.34, volumen: 0.065, freqInicio: 140, freqPico: 340, freqFin: 160 });
  tocarPad(ctx, { freq: 174.61, freqFin: 220.0, inicio: t, ataque: 0.03, duracion: 0.36, volumen: 0.032 });
}

// Acorde ascendente cálido de celebración (apuesta ganada, boleto listo o Súper EV+)
export function sonidoCelebracion() {
  const ctx = obtenerCtx();
  if (!ctx) return;
  const t = ctx.currentTime;
  const notas = [261.63, 329.63, 392.0, 523.25]; // Do4 · Mi4 · Sol4 · Do5
  notas.forEach((freq, i) => {
    tocarPad(ctx, {
      freq,
      inicio: t + i * 0.075,
      ataque: 0.04,
      duracion: 0.52,
      volumen: 0.032 - i * 0.003,
    });
  });
}
