// Motor cuantitativo C.R.A.F.T. (Maqueta funcional en HeadQuarters).
// Implementa:
//   - Modelo Poisson con corrección Dixon-Coles para marcadores bajos (ideal LaLiga 2)
//   - Conversión de cuotas a probabilidad implícita y cálculo de EV+
//   - Detección de movimiento de línea (apertura vs actual)
//   - Dimensionamiento de stake con Kelly fraccionado (0.25x - 0.50x) en unidades (0.5u - 3u)
//
// Vive 100% dentro de dashboard/panel/ sin tocar bots/analista_apuestas/.

export const LIGAS_CRAFT = [
  { id: "esp.2", nombre: "LaLiga 2 (Hypermotion)", pais: "España", promedioGoles: 2.28 },
  { id: "esp.1", nombre: "LaLiga EA Sports", pais: "España", promedioGoles: 2.55 },
  { id: "eng.1", nombre: "Premier League", pais: "Inglaterra", promedioGoles: 2.95 },
  { id: "eng.2", nombre: "Championship", pais: "Inglaterra", promedioGoles: 2.52 },
  { id: "ita.1", nombre: "Serie A", pais: "Italia", promedioGoles: 2.61 },
  { id: "ita.2", nombre: "Serie B", pais: "Italia", promedioGoles: 2.34 },
  { id: "ger.1", nombre: "Bundesliga", pais: "Alemania", promedioGoles: 3.12 },
  { id: "ger.2", nombre: "2. Bundesliga", pais: "Alemania", promedioGoles: 2.98 },
  { id: "uefa.champions", nombre: "Champions League", pais: "Europa", promedioGoles: 2.92 },
];

export const PASOS_PIPELINE = [
  { id: "3.1", titulo: "Forma reciente y xG/xGA", detalle: "Últimos 10 partidos, splits local/visitante, estilo táctico y balón parado" },
  { id: "3.2", titulo: "Modelo Poisson / Brenner", detalle: "Matriz de goles con corrección de marcadores bajos (Dixon-Coles) + ajuste bayesiano" },
  { id: "3.3", titulo: "Cuotas, EV+ y movimiento de línea", detalle: "Probabilidad real vs implícita y lectura de dinero sharp (apertura vs actual)" },
  { id: "3.4", titulo: "Kelly fraccionado", detalle: "Dimensionamiento de stake en unidades (0.5u–3u) adaptado a tu bankroll personal" },
  { id: "3.5", titulo: "Auditoría de riesgos y sesgos", detalle: "Bajas, rotaciones, estado del campo, viajes y overperformance de xG" },
];

function factorial(n) {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/** Probabilidad de Poisson P(X = k; lambda). */
export function poissonPMF(k, lambda) {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);
}

/**
 * Matriz de probabilidades de marcador (0..8 goles por lado) con ajuste Dixon-Coles
 * para marcadores bajos (0-0, 1-0, 0-1, 1-1), muy frecuente en ligas tácticas como LaLiga 2.
 */
export function probabilidadesDesdePoisson(lambdaLocal, lambdaVisitante, rho = -0.06) {
  const lH = Math.max(0.25, Math.min(4.5, Number(lambdaLocal) || 1.15));
  const lA = Math.max(0.25, Math.min(4.5, Number(lambdaVisitante) || 0.95));
  const maxG = 8;

  let suma = 0;
  const matriz = [];
  for (let i = 0; i <= maxG; i++) {
    const fila = [];
    for (let j = 0; j <= maxG; j++) {
      let p = poissonPMF(i, lH) * poissonPMF(j, lA);
      // Ajuste Dixon-Coles en marcadores bajos
      if (i === 0 && j === 0) p *= Math.max(0.1, 1 - lH * lA * rho);
      else if (i === 0 && j === 1) p *= Math.max(0.1, 1 + lH * rho);
      else if (i === 1 && j === 0) p *= Math.max(0.1, 1 + lA * rho);
      else if (i === 1 && j === 1) p *= Math.max(0.1, 1 - rho);
      fila.push(p);
      suma += p;
    }
    matriz.push(fila);
  }

  // Normalizar para que sume exactamente 1
  let pLocal = 0;
  let pEmpate = 0;
  let pVisitante = 0;
  let pOver15 = 0;
  let pUnder20Exacto = 0;
  let pUnder20Gana = 0;
  let pUnder25 = 0;
  let pOver25 = 0;
  let pBttsSi = 0;
  let pBttsNo = 0;

  for (let i = 0; i <= maxG; i++) {
    for (let j = 0; j <= maxG; j++) {
      const p = matriz[i][j] / suma;
      const tot = i + j;
      if (i > j) pLocal += p;
      else if (i === j) pEmpate += p;
      else pVisitante += p;

      if (tot >= 2) pOver15 += p;
      if (tot <= 1) pUnder20Gana += p;
      if (tot === 2) pUnder20Exacto += p;
      if (tot <= 2) pUnder25 += p;
      if (tot >= 3) pOver25 += p;

      if (i > 0 && j > 0) pBttsSi += p;
      else pBttsNo += p;
    }
  }

  // Probabilidad efectiva en líneas con devolución (push) o cuarto de gol:
  // Under 2.0: excluyendo push (exactamente 2 goles), probabilidad condicional de ganar
  const pUnder20Cond = pUnder20Gana / Math.max(0.001, 1 - pUnder20Exacto);
  // DNB Local (0.0): probabilidad condicional de ganar si no empatan
  const pDnbLocal = pLocal / Math.max(0.001, pLocal + pVisitante);
  const pDnbVisitante = pVisitante / Math.max(0.001, pLocal + pVisitante);
  // AH +0.25 Local: mitad gana en 1X (empate devuelve mitad y gana mitad -> equivalente efectivo)
  const pAhLocalMas025 = pLocal + pEmpate * 0.75;
  const pAhVisitanteMas025 = pVisitante + pEmpate * 0.75;

  return {
    local: pLocal,
    empate: pEmpate,
    visitante: pVisitante,
    doble1X: pLocal + pEmpate,
    dobleX2: pVisitante + pEmpate,
    over15: pOver15,
    under20: pUnder20Cond,
    under25: pUnder25,
    over25: pOver25,
    bttsSi: pBttsSi,
    bttsNo: pBttsNo,
    dnbLocal: pDnbLocal,
    dnbVisitante: pDnbVisitante,
    ahLocalMas025: pAhLocalMas025,
    ahVisitanteMas025: pAhVisitanteMas025,
  };
}

/** Probabilidad implícita bruta a partir de cuota decimal. */
export function probImplicita(cuota) {
  const c = Number(cuota);
  if (!c || c <= 1) return 0;
  return 1 / c;
}

/** Valor esperado (EV) en fracción decimal (ej. 0.065 = +6.5%). */
export function calcularEV(probReal, cuota) {
  const c = Number(cuota);
  const p = Number(probReal);
  if (!c || c <= 1 || !p || p <= 0) return -1;
  return p * c - 1;
}

/** Detecta movimiento de línea entre cuota de apertura y cuota actual. */
export function evaluarMovimientoLinea(cuotaApertura, cuotaActual) {
  const a = Number(cuotaApertura);
  const b = Number(cuotaActual);
  if (!a || !b || a <= 1 || b <= 1) {
    return { tipo: "estable", etiqueta: "Sin apertura", detalle: "Sin dato de apertura" };
  }
  const cambioPct = (b - a) / a;
  if (cambioPct <= -0.03) {
    return {
      tipo: "sharp",
      etiqueta: "↓ Dinero sharp",
      detalle: `Bajó de ${a.toFixed(2)} a ${b.toFixed(2)} (mercado corrigiendo a favor)`,
    };
  }
  if (cambioPct >= 0.03) {
    return {
      tipo: "sube",
      etiqueta: "↑ Cuota subiendo",
      detalle: `Subió de ${a.toFixed(2)} a ${b.toFixed(2)} (verificar bajas o sesgo público)`,
    };
  }
  return {
    tipo: "estable",
    etiqueta: "→ Línea estable",
    detalle: `Estable (${a.toFixed(2)} → ${b.toFixed(2)})`,
  };
}

/**
 * Stake sugerido con Kelly fraccionado (0.25x - 0.50x), en unidades (1u = 1% bankroll).
 * Escala C.R.A.F.T.: 0.5u (EV leve), 1u (moderado), 1.5u-2u (fuerte), 2.5u-3u (excepcional).
 * Control de varianza: cuotas > 4.00 tienen tope de 1.5u.
 */
export function calcularStakeKelly(probReal, cuota, fraccionKelly = 0.25, topeUnidades = 3) {
  const c = Number(cuota);
  const p = Number(probReal);
  const ev = calcularEV(p, c);
  if (ev <= 0 || !c || c <= 1) return { unidades: 0, nivel: "Sin valor", kellyPuro: 0 };

  const kellyPuro = ev / (c - 1);
  const tope = c > 4.0 ? Math.min(topeUnidades, 1.5) : topeUnidades;
  const rawUnidades = kellyPuro * fraccionKelly * 100;
  const redondeado = Math.max(0.5, Math.min(tope, Math.round(rawUnidades * 2) / 2));

  let nivel = "EV leve";
  if (redondeado >= 2.5) nivel = "EV muy fuerte";
  else if (redondeado >= 1.5) nivel = "EV fuerte";
  else if (redondeado >= 1.0) nivel = "EV moderado";

  return { unidades: redondeado, nivel, kellyPuro };
}

/**
 * Ejecuta el análisis cuantitativo C.R.A.F.T. completo para un partido.
 * Permite sobrescribir cuotas en vivo desde la UI para recalcular EV y Kelly al instante.
 */
export function analizarPartidoCraft(partido, { fraccionKelly = 0.25, evMinimo = 0.03, cuotasEditadas = {} } = {}) {
  const probs = probabilidadesDesdePoisson(partido.lambdaLocal, partido.lambdaVisitante, partido.rho ?? -0.06);

  const tabla = (partido.mercados || []).map((m) => {
    const cuotaActual = Number(cuotasEditadas[m.clave] ?? m.cuotaActual);
    const pImp = probImplicita(cuotaActual);
    // Si el mercado tiene ajuste bayesiano explícito (por bajas/táctica), se aplica acotado
    const pBase = probs[m.clave] ?? m.probManual ?? 0.5;
    const pReal = Math.max(0.03, Math.min(0.95, pBase + (m.ajusteBayesiano || 0)));
    const ev = calcularEV(pReal, cuotaActual);
    const mov = evaluarMovimientoLinea(m.cuotaApertura, cuotaActual);
    const stake = calcularStakeKelly(pReal, cuotaActual, fraccionKelly);
    const esValor = ev >= evMinimo;

    return {
      clave: m.clave,
      mercado: m.nombre,
      cuotaApertura: m.cuotaApertura,
      cuotaActual,
      probImplicita: pImp,
      probReal: pReal,
      ev,
      movimiento: mov,
      stake,
      esValor,
      nota: m.nota || (esValor ? "Desajuste detectado frente al modelo Poisson" : "Precio en línea con mercado"),
      justificacion: m.justificacion || "",
    };
  });

  const picks = tabla
    .filter((fila) => fila.esValor)
    .sort((a, b) => b.ev - a.ev);

  return {
    ...partido,
    probsPoisson: probs,
    tabla,
    picks,
  };
}

/**
 * 3 partidos realistas de LaLiga 2 (maqueta interactiva completa) para validar los 5 bloques C.R.A.F.T.
 * con el equipo antes de tocar bots/analista_apuestas/.
 */
export const PARTIDOS_MAQUETA_LALIGA2 = [
  {
    id: "craft-laliga2-1",
    ligaId: "esp.2",
    liga: "LaLiga 2 (Hypermotion)",
    local: "Racing de Santander",
    visitante: "Burgos CF",
    fechaTexto: "Hoy · 21:00 (Maqueta)",
    estadio: "El Sardinero",
    lambdaLocal: 1.48,
    lambdaVisitante: 0.78,
    rho: -0.06,
    resumen: {
      formaLocal: "G-G-E-G-P-G-E-G-G-E (21 pts / 10p)",
      formaVisitante: "E-P-G-E-P-P-E-G-P-E (10 pts / 10p)",
      xgLocal: "1.62 xG a favor · 0.91 xGA en casa",
      xgVisitante: "0.84 xG a favor · 1.38 xGA fuera",
      estilo: "Racing presiona alto (PPDA 8.9) y domina último tercio; Burgos repliega en 5-4-1 buscando balón parado y marcadores cortos.",
      tendencias: "Burgos suma 70% de sus salidas en Menos de 2.5 goles y no marcó en 5 de sus últimas 8 visitas.",
    },
    mercados: [
      {
        clave: "local",
        nombre: "1X2 · Gana Racing",
        cuotaApertura: 1.85,
        cuotaActual: 1.76,
        ajusteBayesiano: 0.02,
        nota: "Edge tras ajuste por baja del central titular visitante",
        justificacion: "Racing promedia 1.62 xG en El Sardinero y recibe a un Burgos muy castigado fuera (0.84 xG). El modelo Poisson + ajuste bayesiano proyecta 59.5% frente al 56.8% implícito, con dinero sharp empujando la línea de 1.85 a 1.76.",
      },
      {
        clave: "under25",
        nombre: "Total · Menos de 2.5 goles",
        cuotaApertura: 1.72,
        cuotaActual: 1.78,
        ajusteBayesiano: 0.01,
        nota: "Bloque bajo visitante + ritmo controlado",
        justificacion: "La proyección combinada es de 2.26 goles esperados con alta concentración en 1-0 y 2-0. El mercado subió la cuota a 1.78 por inercia del público hacia goles del local, abriendo valor limpio en el Under 2.5.",
      },
      {
        clave: "bttsNo",
        nombre: "BTTS · Ambos marcan: No",
        cuotaApertura: 1.80,
        cuotaActual: 1.84,
        ajusteBayesiano: 0.015,
        nota: "Burgos genera <0.85 xG fuera de casa",
        justificacion: "Burgos apenas genera 1.1 big chances por salida y depende del balón parado. Poisson estima 59.1% a que al menos uno queda a cero frente al 54.3% implícito en 1.84.",
      },
      {
        clave: "dnbLocal",
        nombre: "Hándicap · Racing DNB (0.0)",
        cuotaApertura: 1.34,
        cuotaActual: 1.31,
        ajusteBayesiano: 0.0,
        nota: "Cuota ya comprimida; sin edge suficiente",
      },
    ],
    riesgos: [
      "Posible lluvia ligera en Santander: favorece el Under 2.5 y BTTS No, pero aumenta varianza en el 1X2 por balones divididos.",
      "Burgos destaca en balón parado (34% de sus goles provienen de córners/faltas laterales).",
      "Racing jugó entre semana rotación parcial en Copa; confirmar once 45 min antes.",
    ],
  },
  {
    id: "craft-laliga2-2",
    ligaId: "esp.2",
    liga: "LaLiga 2 (Hypermotion)",
    local: "Real Zaragoza",
    visitante: "CD Mirandés",
    fechaTexto: "Hoy · 18:30 (Maqueta)",
    estadio: "La Romareda",
    lambdaLocal: 1.18,
    lambdaVisitante: 1.06,
    rho: -0.06,
    resumen: {
      formaLocal: "E-P-G-E-P-G-E-P-E-G (13 pts / 10p)",
      formaVisitante: "G-G-E-G-P-G-E-G-P-G (20 pts / 10p)",
      xgLocal: "1.24 xG a favor · 1.15 xGA en casa",
      xgVisitante: "1.19 xG a favor · 0.98 xGA fuera",
      estilo: "Zaragoza sufre en transiciones cuando adelanta líneas; Mirandés presiona compacto en 5-3-2 y castiga muy bien al espacio.",
      tendencias: "El mercado sobrevalora el nombre histórico del Zaragoza en La Romareda (+0.20 de sesgo en 1X2).",
    },
    mercados: [
      {
        clave: "ahVisitanteMas025",
        nombre: "Hándicap Asiático · Mirandés +0.25",
        cuotaApertura: 2.04,
        cuotaActual: 1.94,
        ajusteBayesiano: 0.02,
        nota: "Sesgo de prestigio a favor del local mal precificado",
        justificacion: "El modelo proyecta partido prácticamente parejo (1.18 vs 1.06 xG), pero el mercado paga 1.94 por Mirandés +0.25 por el peso del nombre del Zaragoza. Con empate cobramos media apuesta y el movimiento 2.04 → 1.94 confirma lectura sharp.",
      },
      {
        clave: "dobleX2",
        nombre: "Doble Oportunidad · Mirandés X2",
        cuotaApertura: 1.72,
        cuotaActual: 1.68,
        ajusteBayesiano: 0.01,
        nota: "Alternativa conservadora con menor varianza",
        justificacion: "Mirandés puntuó en 7 de sus últimas 10 jornadas con métricas subyacentes sólidas (0.98 xGA). El X2 conserva EV+ moderado con menor volatilidad.",
      },
      {
        clave: "over25",
        nombre: "Total · Más de 2.5 goles",
        cuotaApertura: 2.25,
        cuotaActual: 2.30,
        ajusteBayesiano: 0.0,
        nota: "Precio justo para proyección de 2.24 goles",
      },
    ],
    riesgos: [
      "Sesgo de localía emocional en La Romareda si Zaragoza marca temprano en los primeros 15 minutos.",
      "Mirandés tiene plantilla corta y acumula minutos en sus carrileros titulares.",
    ],
  },
  {
    id: "craft-laliga2-3",
    ligaId: "esp.2",
    liga: "LaLiga 2 (Hypermotion)",
    local: "SD Huesca",
    visitante: "Elche CF",
    fechaTexto: "Mañana · 16:15 (Maqueta)",
    estadio: "El Alcoraz",
    lambdaLocal: 0.92,
    lambdaVisitante: 1.02,
    rho: -0.07,
    resumen: {
      formaLocal: "E-G-E-E-P-G-E-P-G-E (15 pts / 10p)",
      formaVisitante: "G-E-G-G-E-P-G-E-G-E (20 pts / 10p)",
      xgLocal: "0.96 xG a favor · 0.89 xGA en casa",
      xgVisitante: "1.14 xG a favor · 0.94 xGA fuera",
      estilo: "Huesca en El Alcoraz es el equipo más cerrado de la categoría (bloque medio-bajo y juego directo); Elche monopoliza posesión (64%) pero le cuesta romper bloques cerrados.",
      tendencias: "8 de los últimos 10 partidos del Huesca en casa terminaron con 2 goles o menos.",
    },
    mercados: [
      {
        clave: "under20",
        nombre: "Total Asiático · Menos de 2.0 goles",
        cuotaApertura: 1.98,
        cuotaActual: 1.92,
        ajusteBayesiano: 0.02,
        nota: "Choque de estilos cerrados en El Alcoraz (push con 2 goles)",
        justificacion: "Suma esperada de apenas 1.94 goles con alta probabilidad de 0-0, 1-0 o 1-1. La línea asiática Under 2.0 devuelve stake si hay exactamente 2 goles y ofrece EV+ sólido frente al 52.1% implícito.",
      },
      {
        clave: "empate",
        nombre: "1X2 · Empate (X)",
        cuotaApertura: 3.05,
        cuotaActual: 3.12,
        ajusteBayesiano: 0.01,
        nota: "Varianza media, pero edge real por baja anotación",
        justificacion: "Cuando ambos equipos proyectan ~1.0 gol en Poisson con ajuste Dixon-Coles, el empate supera el 34% real frente al 32.1% implícito en cuota 3.12.",
      },
      {
        clave: "visitante",
        nombre: "1X2 · Gana Elche",
        cuotaApertura: 2.35,
        cuotaActual: 2.40,
        ajusteBayesiano: 0.0,
        nota: "Sin valor suficiente en campo complicado",
      },
    ],
    riesgos: [
      "Viento frecuente en El Alcoraz: refuerza el escenario under, pero puede provocar algún error puntual en salida de balón del Elche.",
      "Un gol temprano antes del minuto 20 rompería el guion de partido cerrado.",
    ],
  },
];
