// =====================================================================================
// DATOS DE EJEMPLO — todo lo que se ve en el panel sale de aquí mientras no esté
// conectado a los bots reales. Cuando conectemos, solo se cambia este archivo por
// lecturas del contrato de eventos (compartido/eventos.py → leer()). Las páginas no cambian.
// Nada de aquí es real: nombres, cifras y casas son inventados.
// =====================================================================================

import eventosDemo from "./eventos_demo.json";

// Hora fija para que el servidor y el navegador muestren lo mismo.
export const AHORA = "2026-12-08T02:30:00+00:00";
export const EVENTOS = eventosDemo.eventos;

// Generador de números pseudoaleatorios con semilla (siempre da los mismos datos).
function azar(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const r = azar(20261207);
const elegir = (lista) => lista[Math.floor(r() * lista.length)];
const redondear = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const menosHoras = (h) => new Date(new Date(AHORA).getTime() - h * 3600 * 1000).toISOString();

// ---------------------------------------------------------------- Equipo
export const EQUIPO = [
  { usuario: "mementovivire0-sys", nombre: "Rafa", rol: "Analista de apuestas", ia: "Claude" },
  { usuario: "vazquezitalo401-spec", nombre: "Italo", rol: "Copytrading", ia: "Codex" },
  { usuario: "samuelbastidasia", nombre: "Samuel", rol: "Dashboard", ia: "Gemini" },
];

// ---------------------------------------------------------------- Casas y exchanges (Canales de venta)
export const CASAS = [
  { id: "bet365", nombre: "Bet365", tipo: "Casa de apuestas", estado: "Conectada", saldo: 1840.5, enJuego: 212, limite: 300, modo: "Manual (copiar pick)" },
  { id: "pinnacle", nombre: "Pinnacle", tipo: "Casa de apuestas", estado: "Conectada", saldo: 2610.0, enJuego: 145, limite: 500, modo: "Referencia de cuotas" },
  { id: "betfair", nombre: "Betfair Exchange", tipo: "Exchange de apuestas", estado: "En revisión", saldo: 950.0, enJuego: 0, limite: 200, modo: "Solo lectura" },
  { id: "binance", nombre: "Binance", tipo: "Exchange cripto", estado: "Conectada", saldo: 5320.75, enJuego: 1480, limite: 1000, modo: "Copytrading automático" },
  { id: "mt5", nombre: "MetaTrader 5 (demo)", tipo: "Broker forex", estado: "Conectada", saldo: 10000, enJuego: 620, limite: 800, modo: "Cuenta demo" },
  { id: "bybit", nombre: "Bybit", tipo: "Exchange cripto", estado: "Desconectada", saldo: 0, enJuego: 0, limite: 0, modo: "—" },
];

// ---------------------------------------------------------------- Fuentes (Clientes)
const nombresFuentes = [
  ["Tipster Pro Fútbol", "Tipster Telegram", "apuestas"],
  ["Grupo Value Bets", "Grupo Telegram", "apuestas"],
  ["NBA Picks Diarios", "Tipster Telegram", "apuestas"],
  ["Tenis Insider", "Tipster Telegram", "apuestas"],
  ["Over/Under Club", "Grupo Telegram", "apuestas"],
  ["Corners & Tarjetas", "Grupo Telegram", "apuestas"],
  ["BTC Scalper", "Trader copiado", "trading"],
  ["Swing Forex EU", "Trader copiado", "trading"],
  ["ETH Momentum", "Trader copiado", "trading"],
  ["Gold Signals", "Canal de señales", "trading"],
  ["Liga MX Tips", "Tipster Telegram", "apuestas"],
  ["Altcoin Hunter", "Canal de señales", "trading"],
];
export const FUENTES = nombresFuentes.map(([nombre, tipo, area], i) => {
  const picks = 40 + Math.floor(r() * 260);
  const acierto = redondear(0.42 + r() * 0.2, 3);
  const roi = redondear(-0.08 + r() * 0.26, 3);
  const estado = i === 5 || i === 11 ? "Pausada" : i === 10 ? "En prueba" : "Activa";
  return {
    id: "f" + (i + 1),
    nombre,
    tipo,
    area,
    picks,
    acierto,
    roi,
    beneficio: redondear(picks * roi * (area === "trading" ? 22 : 10)),
    ultimo: menosHoras(r() * 70),
    estado,
    racha: Array.from({ length: 10 }, () => (r() < acierto + 0.05 ? 1 : 0)),
    etiquetas: [area === "apuestas" ? "Apuestas" : "Trading", roi > 0.1 ? "Top" : roi < 0 ? "Vigilar" : "Estable"],
    nota: roi < 0 ? "Racha negativa: la IA rebaja su peso a la mitad." : "",
  };
});

// ---------------------------------------------------------------- Bots (Productos)
export const BOTS = [
  {
    id: "analista_apuestas", nombre: "Analista de apuestas", area: "Apuestas", estado: "Activo", vivo: true,
    version: "1.0.0", duenio: "Rafa", pc: "PC Rafa", latido: menosHoras(0.03), estrategias: 3,
    descripcion: "Lee picks de grupos de Telegram, busca la cuota justa y decide con IA si vale la pena (value betting).",
    hoy: { senales: 38, aceptadas: 9, gastoIA: 0.84, topeIA: 60 }, beneficioMes: 412.6,
  },
  {
    id: "copytrading", nombre: "Copytrading", area: "Trading", estado: "Borrador", vivo: false,
    version: "0.1.0", duenio: "Italo", pc: "PC Italo", latido: menosHoras(26), estrategias: 2,
    descripcion: "Copia operaciones de traders seleccionados con tamaño de posición ajustado al riesgo.",
    hoy: { senales: 12, aceptadas: 4, gastoIA: 0, topeIA: 0 }, beneficioMes: 0,
  },
  {
    id: "alertas_cuotas", nombre: "Alertas de cuotas", area: "Apuestas", estado: "Borrador", vivo: false,
    version: "0.0.0", duenio: "—", pc: "—", latido: null, estrategias: 0,
    descripcion: "Idea: avisar cuando una cuota cae mucho en poco tiempo (dinero inteligente entrando).",
    hoy: { senales: 0, aceptadas: 0, gastoIA: 0, topeIA: 0 }, beneficioMes: 0,
  },
  {
    id: "arbitraje", nombre: "Buscador de arbitraje", area: "Apuestas", estado: "Archivado", vivo: false,
    version: "0.2.0", duenio: "Rafa", pc: "—", latido: null, estrategias: 1,
    descripcion: "Prototipo antiguo. Archivado: las casas limitaban las cuentas muy rápido.",
    hoy: { senales: 0, aceptadas: 0, gastoIA: 0, topeIA: 0 }, beneficioMes: -35.2,
  },
];

// ---------------------------------------------------------------- Estrategias (Colecciones)
export const ESTRATEGIAS = [
  { id: "e1", nombre: "Value bets fútbol", bot: "analista_apuestas", condiciones: "Deporte = fútbol · EV ≥ 3 % · cuota 1,6–3,5", elementos: 214, roi: 0.071, estado: "Activa" },
  { id: "e2", nombre: "Over goles en vivo", bot: "analista_apuestas", condiciones: "Mercado = over · minuto ≤ 60 · EV ≥ 5 %", elementos: 58, roi: 0.112, estado: "Activa" },
  { id: "e3", nombre: "NBA hándicap", bot: "analista_apuestas", condiciones: "Deporte = baloncesto · mercado = spread", elementos: 77, roi: -0.021, estado: "En prueba" },
  { id: "e4", nombre: "Copia BTC conservadora", bot: "copytrading", condiciones: "Símbolo = BTCUSDT · apalancamiento ≤ 3x · riesgo 1 %", elementos: 41, roi: 0.054, estado: "Borrador" },
  { id: "e5", nombre: "Swing forex majors", bot: "copytrading", condiciones: "Par ∈ EURUSD, GBPUSD, USDJPY · SL obligatorio", elementos: 23, roi: 0.033, estado: "Borrador" },
  { id: "e6", nombre: "Arbitraje 2 casas", bot: "arbitraje", condiciones: "Margen ≥ 1,5 % · 2 casas", elementos: 9, roi: -0.04, estado: "Archivada" },
];

// ---------------------------------------------------------------- Apuestas y operaciones (Pedidos)
const partidos = [
  ["Real Madrid vs Atlético", "Fútbol"], ["Barcelona vs Sevilla", "Fútbol"], ["Lakers vs Celtics", "Baloncesto"],
  ["Man City vs Arsenal", "Fútbol"], ["Alcaraz vs Sinner", "Tenis"], ["América vs Chivas", "Fútbol"],
  ["Bucks vs Heat", "Baloncesto"], ["Inter vs Milan", "Fútbol"], ["Djokovic vs Zverev", "Tenis"], ["PSG vs Marsella", "Fútbol"],
];
const mercados = ["1X2 · Local", "Más de 2,5 goles", "Ambos marcan", "Hándicap -1,5", "Gana visitante", "Menos de 210,5 puntos"];
const simbolos = ["BTCUSDT", "ETHUSDT", "EURUSD", "XAUUSD", "SOLUSDT", "GBPUSD"];
const fuentesApuestas = FUENTES.filter((f) => f.area === "apuestas");
const fuentesTrading = FUENTES.filter((f) => f.area === "trading");

export const MOVIMIENTOS = Array.from({ length: 48 }, (_, i) => {
  const numero = 1100 - i;
  const horas = i * 2.7 + r() * 2;
  const esTrading = r() < 0.32;
  const veredicto = elegir(["BUENA", "BUENA", "REGULAR", "MALA"]);
  if (esTrading) {
    const fuente = elegir(fuentesTrading);
    const abierta = horas < 10 && r() < 0.6;
    const pnl = abierta ? 0 : redondear((r() - 0.42) * 180);
    return {
      id: "#" + numero, numero, tipo: "Operación", fecha: menosHoras(horas), fuente: fuente.nombre, fuenteId: fuente.id,
      bot: "copytrading", titulo: elegir(simbolos), detalle: elegir(["Compra", "Venta"]) + " · " + redondear(0.01 + r() * 0.5, 2) + " lotes",
      casa: elegir(["Binance", "MetaTrader 5 (demo)"]), cuota: null, stake: redondear(50 + r() * 450), veredicto,
      estado: abierta ? "Abierta" : pnl >= 0 ? "Cerrada en ganancia" : "Cerrada en pérdida", resultado: pnl,
    };
  }
  const fuente = elegir(fuentesApuestas);
  const [partido, deporte] = elegir(partidos);
  const cuota = redondear(1.5 + r() * 2.4);
  const stakeU = elegir([0.5, 1, 1, 1.5, 2]);
  const pendiente = horas < 14 && r() < 0.65;
  const gano = r() < 1 / cuota + 0.06;
  const nula = !pendiente && r() < 0.05;
  const estado = pendiente ? "Pendiente" : nula ? "Nula" : gano ? "Ganada" : "Perdida";
  const resultado = estado === "Ganada" ? redondear(stakeU * 10 * (cuota - 1)) : estado === "Perdida" ? -stakeU * 10 : 0;
  const ev = redondear((r() - 0.25) * 0.14, 3);
  const veredictoApuesta = ev >= 0.03 ? "BUENA" : ev >= 0 ? "REGULAR" : "MALA";
  return {
    id: "#" + numero, numero, tipo: "Apuesta", fecha: menosHoras(horas), fuente: fuente.nombre, fuenteId: fuente.id,
    bot: "analista_apuestas", titulo: partido, deporte, detalle: elegir(mercados), casa: elegir(["Bet365", "Pinnacle", "Betfair Exchange"]),
    cuota, cuotaJusta: redondear(cuota * (0.9 + r() * 0.12)), ev, stakeU, stake: stakeU * 10,
    veredicto: veredictoApuesta, estado, resultado,
  };
});

// Pendientes = borradores (Shopify: Drafts). Descartadas = señales que no se apostaron (Abandoned checkouts).
export const PENDIENTES = MOVIMIENTOS.filter((m) => m.estado === "Pendiente" || m.estado === "Abierta");
export const DESCARTADAS = Array.from({ length: 14 }, (_, i) => {
  const [partido] = elegir(partidos);
  const fuente = elegir(FUENTES);
  return {
    id: "S-" + (5200 - i), fecha: menosHoras(i * 3.1 + r()), fuente: fuente.nombre, titulo: fuente.area === "trading" ? elegir(simbolos) : partido,
    motivo: elegir(["EV negativo", "Cuota ya bajó", "Tope diario alcanzado", "Fuente pausada", "Mensaje no entendido", "Duplicado"]),
    cuota: redondear(1.4 + r() * 2), ev: redondear(-0.06 + r() * 0.05, 3), recuperable: r() < 0.4,
  };
});

// ---------------------------------------------------------------- Bankroll (Inventario)
export const BANKROLL = CASAS.filter((c) => c.estado !== "Desconectada").map((c) => ({
  ...c,
  disponible: redondear(c.saldo - c.enJuego),
  comprometido: redondear(c.enJuego * 0.2),
  objetivo: redondear(c.saldo * 1.1),
}));

// ---------------------------------------------------------------- Segmentos
export const SEGMENTOS = [
  { id: "s1", nombre: "Fuentes rentables", regla: "roi > 5 % AND picks ≥ 50", cantidad: FUENTES.filter((f) => f.roi > 0.05 && f.picks >= 50).length, actualizado: menosHoras(1) },
  { id: "s2", nombre: "En racha negativa", regla: "ultimos_10_aciertos ≤ 3", cantidad: FUENTES.filter((f) => f.racha.reduce((a, b) => a + b, 0) <= 3).length, actualizado: menosHoras(1) },
  { id: "s3", nombre: "Solo trading", regla: "area = trading", cantidad: fuentesTrading.length, actualizado: menosHoras(5) },
  { id: "s4", nombre: "Sin actividad 48 h", regla: "ultimo_pick > 48 h", cantidad: FUENTES.filter((f) => new Date(AHORA) - new Date(f.ultimo) > 48 * 3600e3).length, actualizado: menosHoras(2) },
  { id: "s5", nombre: "En prueba", regla: "estado = en_prueba", cantidad: FUENTES.filter((f) => f.estado === "En prueba").length, actualizado: menosHoras(12) },
];

// ---------------------------------------------------------------- Señales (Contenido)
export const MENSAJES = [
  { id: "m1", fecha: menosHoras(0.2), fuente: "Tipster Pro Fútbol", texto: "🔥 Real Madrid vs Atlético\nGana Real Madrid @2.10\nStake 2/10", resultado: "BUENA", ev: 0.052, accion: "Apuesta #1100" },
  { id: "m2", fecha: menosHoras(0.9), fuente: "Grupo Value Bets", texto: "Over 2.5 Man City vs Arsenal 1.85 💰", resultado: "REGULAR", ev: 0.008, accion: "En espera" },
  { id: "m3", fecha: menosHoras(1.6), fuente: "BTC Scalper", texto: "LONG BTC 97.400\nTP1 98.200 / SL 96.900\nRiesgo 1%", resultado: "BUENA", ev: null, accion: "Operación #1098" },
  { id: "m4", fecha: menosHoras(2.4), fuente: "NBA Picks Diarios", texto: "Lakers -4.5 @1.91 ✅✅", resultado: "MALA", ev: -0.031, accion: "Descartada" },
  { id: "m5", fecha: menosHoras(3.3), fuente: "Corners & Tarjetas", texto: "+9.5 córners Inter-Milan cuota 1.95", resultado: "—", ev: null, accion: "Fuente pausada" },
  { id: "m6", fecha: menosHoras(4.1), fuente: "Tenis Insider", texto: "Alcaraz gana 1er set @1.70", resultado: "BUENA", ev: 0.034, accion: "Apuesta #1094" },
  { id: "m7", fecha: menosHoras(5.5), fuente: "Gold Signals", texto: "SELL XAUUSD now 2650 sl 2662 tp 2620", resultado: "REGULAR", ev: null, accion: "En espera" },
  { id: "m8", fecha: menosHoras(7.2), fuente: "Grupo Value Bets", texto: "📢 Mañana tenemos 3 picks VIP, estad atentos", resultado: "—", ev: null, accion: "No es un pick" },
];

export const PLANTILLAS = [
  { id: "p1", nombre: "Pick de fútbol (entrada)", tipo: "Lectura", campos: ["evento", "mercado", "cuota", "stake"], usos: 412, ejemplo: "{evento}\\n{mercado} @{cuota}\\nStake {stake}/10" },
  { id: "p2", nombre: "Señal de trading (entrada)", tipo: "Lectura", campos: ["simbolo", "lado", "entrada", "tp", "sl"], usos: 133, ejemplo: "{lado} {simbolo} {entrada}\\nTP {tp} / SL {sl}" },
  { id: "p3", nombre: "Resumen diario (salida)", tipo: "Publicación", campos: ["fecha", "picks", "beneficio", "roi"], usos: 31, ejemplo: "📊 Resumen {fecha}: {picks} picks · {beneficio} · ROI {roi}" },
  { id: "p4", nombre: "Alerta de pick BUENA (salida)", tipo: "Publicación", campos: ["evento", "cuota", "ev"], usos: 88, ejemplo: "✅ {evento} @{cuota} (EV {ev})" },
];

export const ARCHIVOS = [
  { id: "a1", nombre: "historial_picks_noviembre.csv", tipo: "CSV", tam: "184 KB", fecha: menosHoras(30), autor: "Rafa" },
  { id: "a2", nombre: "operaciones_binance_q4.csv", tipo: "CSV", tam: "92 KB", fecha: menosHoras(52), autor: "Italo" },
  { id: "a3", nombre: "captura_pick_tipster_pro.png", tipo: "Imagen", tam: "310 KB", fecha: menosHoras(8), autor: "Analista (bot)" },
  { id: "a4", nombre: "informe_semanal_s49.pdf", tipo: "PDF", tam: "1,2 MB", fecha: menosHoras(20), autor: "Panel" },
  { id: "a5", nombre: "cuotas_cierre_liga.json", tipo: "JSON", tam: "56 KB", fecha: menosHoras(4), autor: "Analista (bot)" },
];

// ---------------------------------------------------------------- Analítica
export const SERIE_30D = Array.from({ length: 30 }, (_, i) => {
  const dia = new Date(new Date(AHORA).getTime() - (29 - i) * 86400e3);
  return {
    dia: dia.toISOString().slice(0, 10),
    beneficio: redondear((r() - 0.38) * 120),
    previo: redondear((r() - 0.45) * 100),
    picks: 4 + Math.floor(r() * 12),
    operaciones: Math.floor(r() * 6),
  };
});
let acumulado = 0;
let acumuladoPrevio = 0;
SERIE_30D.forEach((d) => {
  acumulado += d.beneficio;
  acumuladoPrevio += d.previo;
  d.acumulado = redondear(acumulado);
  d.acumuladoPrevio = redondear(acumuladoPrevio);
});

export const POR_DEPORTE = [
  { nombre: "Fútbol", valor: 286.4, picks: 212 },
  { nombre: "Baloncesto", valor: -42.1, picks: 77 },
  { nombre: "Tenis", valor: 118.9, picks: 64 },
  { nombre: "Cripto", valor: 204.3, picks: 52 },
  { nombre: "Forex", valor: 61.0, picks: 23 },
];

export const INFORMES = [
  { grupo: "Rendimiento", nombre: "Beneficio por día", actualizado: menosHoras(1) },
  { grupo: "Rendimiento", nombre: "ROI y yield por fuente", actualizado: menosHoras(1) },
  { grupo: "Rendimiento", nombre: "Beneficio por deporte / mercado", actualizado: menosHoras(3) },
  { grupo: "Apuestas", nombre: "Cuota tomada vs cuota de cierre (CLV)", actualizado: menosHoras(6) },
  { grupo: "Apuestas", nombre: "Veredictos de la IA vs resultado real", actualizado: menosHoras(6) },
  { grupo: "Trading", nombre: "P&L por símbolo", actualizado: menosHoras(2) },
  { grupo: "Trading", nombre: "Drawdown máximo", actualizado: menosHoras(2) },
  { grupo: "Costes", nombre: "Gasto de IA por día", actualizado: menosHoras(1) },
  { grupo: "Costes", nombre: "Señales descartadas y motivo", actualizado: menosHoras(4) },
  { grupo: "Bots", nombre: "Tiempo encendido y errores", actualizado: menosHoras(0.5) },
];

// ---------------------------------------------------------------- Difusión (Marketing)
export const CAMPANIAS = [
  { id: "c1", nombre: "Canal VIP de picks", canal: "Telegram", estado: "Activa", alcance: 1240, clics: 312, conversion: 0.041, inicio: menosHoras(24 * 40) },
  { id: "c2", nombre: "Resumen semanal", canal: "Telegram", estado: "Programada", alcance: 860, clics: 0, conversion: 0, inicio: menosHoras(-24 * 2) },
  { id: "c3", nombre: "Hilo de resultados del mes", canal: "X / Twitter", estado: "Borrador", alcance: 0, clics: 0, conversion: 0, inicio: null },
  { id: "c4", nombre: "Prueba gratis 7 días", canal: "Telegram", estado: "Terminada", alcance: 2310, clics: 640, conversion: 0.067, inicio: menosHoras(24 * 75) },
];

export const AUTOMATIZACIONES = [
  { id: "au1", nombre: "Pick BUENA → publicar en canal VIP", disparador: "Evento pick con veredicto BUENA", accion: "Enviar plantilla “Alerta de pick BUENA”", activa: true, ejecuciones: 88 },
  { id: "au2", nombre: "Resumen diario a las 23:00", disparador: "Todos los días 23:00", accion: "Enviar plantilla “Resumen diario”", activa: true, ejecuciones: 31 },
  { id: "au3", nombre: "Bot caído → avisar al equipo", disparador: "Sin evento estado en 10 min", accion: "Mensaje privado al dueño del bot", activa: true, ejecuciones: 4 },
  { id: "au4", nombre: "Fuente en racha negativa → pausar", disparador: "3 de los últimos 10 aciertos", accion: "Pausar fuente y avisar", activa: false, ejecuciones: 0 },
];

// ---------------------------------------------------------------- Límites (Descuentos)
export const LIMITES = [
  { id: "l1", nombre: "max_analisis_por_dia", titulo: "Análisis de IA por día", modulo: "Analista de apuestas", usado: 38, tope: 60, unidad: "análisis", estado: "Activo" },
  { id: "l2", nombre: "gasto_ia_dia", titulo: "Gasto de IA por día", modulo: "Todos", usado: 0.84, tope: 3, unidad: "$", estado: "Activo" },
  { id: "l3", nombre: "stake_max", titulo: "Apuesta máxima por pick", modulo: "Analista de apuestas", usado: 2, tope: 3, unidad: "u", estado: "Activo" },
  { id: "l4", nombre: "perdida_max_dia", titulo: "Pérdida máxima por día (stop)", modulo: "Todos", usado: 18, tope: 60, unidad: "$", estado: "Activo" },
  { id: "l5", nombre: "riesgo_por_operacion", titulo: "Riesgo por operación", modulo: "Copytrading", usado: 1, tope: 2, unidad: "%", estado: "Activo" },
  { id: "l6", nombre: "operaciones_abiertas_max", titulo: "Operaciones abiertas a la vez", modulo: "Copytrading", usado: 3, tope: 5, unidad: "ops", estado: "Programado" },
  { id: "l7", nombre: "picks_por_fuente_dia", titulo: "Picks por fuente al día", modulo: "Analista de apuestas", usado: 4, tope: 4, unidad: "picks", estado: "Activo" },
];

// ---------------------------------------------------------------- Integraciones (Apps)
export const INTEGRACIONES = [
  { id: "claude", nombre: "Claude (Anthropic)", categoria: "IA", instalada: true, estado: "Clave configurada", descripcion: "Decide si un pick tiene valor y explica por qué." },
  { id: "odds", nombre: "The Odds API", categoria: "Cuotas", instalada: true, estado: "Clave configurada", descripcion: "Cuotas de muchas casas para calcular la cuota justa." },
  { id: "telethon", nombre: "Telegram (Telethon)", categoria: "Mensajería", instalada: true, estado: "Sesión activa", descripcion: "Lee los grupos con una cuenta de usuario (un bot no ve a otros bots)." },
  { id: "telegram_bot", nombre: "Bot de Telegram", categoria: "Mensajería", instalada: true, estado: "Clave configurada", descripcion: "Publica alertas y resúmenes en el canal." },
  { id: "binance_api", nombre: "Binance API", categoria: "Trading", instalada: true, estado: "Falta clave", descripcion: "Leer y copiar operaciones en la cuenta." },
  { id: "sheets", nombre: "Google Sheets", categoria: "Datos", instalada: false, estado: "", descripcion: "Exportar el historial a una hoja compartida." },
  { id: "tradingview", nombre: "TradingView webhooks", categoria: "Trading", instalada: false, estado: "", descripcion: "Recibir alertas de estrategias de TradingView." },
  { id: "discord", nombre: "Discord", categoria: "Mensajería", instalada: false, estado: "", descripcion: "Publicar picks también en un servidor de Discord." },
];

// ---------------------------------------------------------------- Resúmenes para Inicio
const cerradas = MOVIMIENTOS.filter((m) => !["Pendiente", "Abierta"].includes(m.estado));
const apostado = cerradas.reduce((a, m) => a + m.stake, 0);
const beneficio = cerradas.reduce((a, m) => a + m.resultado, 0);
export const RESUMEN = {
  beneficio: redondear(beneficio),
  roi: apostado ? redondear(beneficio / apostado, 3) : 0,
  acierto: redondear(cerradas.filter((m) => m.resultado > 0).length / Math.max(1, cerradas.length), 3),
  movimientos: MOVIMIENTOS.length,
  pendientes: PENDIENTES.length,
  apostado: redondear(apostado),
  gastoIA: 0.84,
};

// ---------------------------------------------------------------- Mercados (Shopify: Markets)
export const MERCADOS_LISTA = [
  { id: "mk1", nombre: "Fútbol (Europa y LATAM)", estado: "Activo", incluye: "LaLiga, Premier, Champions, Liga MX", bot: "Analista de apuestas", reglas: "EV ≥ 3 % · 3 estrategias" },
  { id: "mk2", nombre: "Cripto (Perpetuos)", estado: "Activo", incluye: "BTCUSDT, ETHUSDT, SOLUSDT", bot: "Copytrading", reglas: "Apalancamiento ≤ 3x" },
  { id: "mk3", nombre: "Tenis ATP / WTA", estado: "Activo", incluye: "Grand Slams y Masters 1000", bot: "Analista de apuestas", reglas: "Cuota 1,50–3,20" },
  { id: "mk4", nombre: "Baloncesto (NBA)", estado: "Borrador", incluye: "NBA temporada regular y playoffs", bot: "Analista de apuestas", reglas: "En prueba · stake 0,5 u" },
  { id: "mk5", nombre: "Forex Majors y Oro", estado: "Borrador", incluye: "EURUSD, GBPUSD, USDJPY, XAUUSD", bot: "Copytrading", reglas: "SL obligatorio" },
];

// ---------------------------------------------------------------- Finanzas (Shopify: Finances)
export const TRANSACCIONES = [
  { id: "tx1", fecha: menosHoras(2), descripcion: "Liquidación picks del día · Bet365", cuenta: "Apuestas", monto: 48.5 },
  { id: "tx2", fecha: menosHoras(6), descripcion: "Cierre operación BTCUSDT · Binance", cuenta: "Trading", monto: 112.4 },
  { id: "tx3", fecha: menosHoras(14), descripcion: "Consumo API Claude (38 análisis)", cuenta: "Gasto IA", monto: -0.84 },
  { id: "tx4", fecha: menosHoras(26), descripcion: "Liquidación picks · Pinnacle", cuenta: "Apuestas", monto: -25.0 },
  { id: "tx5", fecha: menosHoras(38), descripcion: "Cierre operación XAUUSD · MT5", cuenta: "Trading", monto: 64.2 },
  { id: "tx6", fecha: menosHoras(50), descripcion: "Suscripción mensual The Odds API", cuenta: "Servicios", monto: -29.0 },
  { id: "tx7", fecha: menosHoras(72), descripcion: "Retiro a cuenta del equipo", cuenta: "Retiro", monto: -250.0 },
];
