// JUGADA DEL DÍA — datos del partido desde ESPN (gratis, sin clave). Solo se usa en el servidor (app/api/partido).
// Traído de ASIGNADORbot (central/partido_vivo.py, v1.7.244–v1.7.260) y pasado a JavaScript.
//
// Reglas (no romper):
//  - SOLO LEE la API pública de ESPN (site.api.espn.com). Cero pagos, cero claves.
//  - Todo (tarjeta + ficha de 4 pestañas) sale del MISMO `summary` de ESPN: cero peticiones extra.
//  - NO se entra ni se raspa Flashscore / WhoScored (solo se arma una búsqueda de Google en el navegador).
//  - Aquí no llega NADA de lo que se navega en el mini navegador (eso vive solo en el navegador de cada uno).

import { decidir, textoMercado } from "./mercados";

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/";

const STATS = [
  ["possessionPct", "Posesión %"], ["totalShots", "Tiros"], ["shotsOnTarget", "Tiros a puerta"],
  ["wonCorners", "Córners"], ["foulsCommitted", "Faltas"], ["yellowCards", "Amarillas"],
  ["redCards", "Rojas"], ["offsides", "Fueras de juego"], ["saves", "Atajadas"],
];

// Ficha completa (pestañas Resumen / Estadísticas / Alineaciones / Previa).
const FICHA_GRUPOS = [
  ["Principales", [["possessionPct", "Posesión", "%"], ["totalShots", "Tiros totales", ""], ["shotsOnTarget", "Tiros a puerta", ""],
    ["wonCorners", "Córners", ""], ["offsides", "Fueras de juego", ""], ["foulsCommitted", "Faltas", ""],
    ["yellowCards", "Tarjetas amarillas", ""], ["redCards", "Tarjetas rojas", ""], ["saves", "Paradas del portero", ""]]],
  ["Ataque", [["blockedShots", "Tiros bloqueados", ""], ["totalCrosses", "Centros", ""], ["accurateCrosses", "Centros buenos", ""],
    ["penaltyKickShots", "Penaltis lanzados", ""], ["penaltyKickGoals", "Penaltis marcados", ""]]],
  ["Pases", [["totalPasses", "Pases", ""], ["accuratePasses", "Pases buenos", ""], ["%accuratePasses/totalPasses", "Acierto en pases", "%"],
    ["totalLongBalls", "Balones largos", ""], ["accurateLongBalls", "Balones largos buenos", ""]]],
  ["Defensa", [["totalTackles", "Entradas", ""], ["effectiveTackles", "Entradas ganadas", ""],
    ["interceptions", "Intercepciones", ""], ["totalClearance", "Despejes", ""]]],
];

// ------------------------------------------------------------------ caché en memoria
const cache = new Map();  // url → [vence (ms), json]
const eventos = new Map(); // clave del partido → [vence, [idESPN, invertido] | null]

async function traer(url, ttlSeg) {
  const c = cache.get(url);
  if (c && c[0] > Date.now()) return c[1];
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json();
  cache.set(url, [Date.now() + ttlSeg * 1000, j]);
  if (cache.size > 60) [...cache.keys()].slice(0, 20).forEach((k) => cache.delete(k));
  return j;
}

// ------------------------------------------------------------------ emparejar nombres (como jugada_dia._encajar)
export function normalizar(s) {
  let t = String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  t = t.replace(/[^a-z0-9 ]/g, " ").replace(/\bpsg\b/g, "paris saint germain").replace(/\bman\b/g, "manchester");
  const quita = new Set(["fc", "cf", "cd", "club", "de", "deportivo", "sc", "ac", "afc", "the", "atletico", "real", "fk", "sk", "united", "city"]);
  const pal = t.split(/\s+/).filter((w) => w && !quita.has(w));
  return pal.join(" ") || t.trim();
}

// Parecido tipo difflib.SequenceMatcher.ratio() (Ratcliff/Obershelp).
function coincidencias(a, b) {
  if (!a || !b) return 0;
  let mejor = 0, ia = 0, ib = 0;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      let k = 0;
      while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k++;
      if (k > mejor) { mejor = k; ia = i; ib = j; }
    }
  if (!mejor) return 0;
  return mejor + coincidencias(a.slice(0, ia), b.slice(0, ib)) + coincidencias(a.slice(ia + mejor), b.slice(ib + mejor));
}

export function parecido(a, b) {
  a = normalizar(a); b = normalizar(b);
  if (!a || !b) return 0;
  if (a.includes(b) || b.includes(a)) return 0.95;
  return (2 * coincidencias(a, b)) / (a.length + b.length);
}

/** [puntaje, invertido] si los equipos son los mismos (invertido = el local de la jugada juega fuera en ESPN). */
export function encajar(local, visitante, casa, fuera) {
  const d = (parecido(local, casa) + parecido(visitante, fuera)) / 2;
  const inv = (parecido(local, fuera) + parecido(visitante, casa)) / 2;
  return d >= inv ? [d, false] : [inv, true];
}

// ------------------------------------------------------------------ fechas
function dia(fechaISO, delta) {
  const d = new Date(fechaISO + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

/** Partidos de fútbol de ESPN de un día (para elegir rápido sin escribir). */
export async function partidosDelDia(fechaISO) {
  const j = await traer(ESPN + `scoreboard?dates=${dia(fechaISO, 0)}&limit=1000`, 600);
  return (j.events || []).map((e) => {
    const cs = e.competitions?.[0]?.competitors || [];
    const h = cs.find((x) => x.homeAway === "home") || {}, a = cs.find((x) => x.homeAway === "away") || {};
    return {
      id: e.id, inicio: e.date,  // (el scoreboard «all» no trae el nombre de la liga; sale en la tarjeta)
      local: h.team?.displayName || "", visitante: a.team?.displayName || "",
      estado: e.status?.type?.state || "", detalle: e.status?.type?.shortDetail || "",
    };
  }).filter((p) => p.local && p.visitante);
}

async function buscarEvento(j) {
  const clave = [j.local, j.visitante, j.fecha].join("|");
  const c = eventos.get(clave);
  if (c && c[0] > Date.now()) return c[1];
  let mejor = null, leidos = 0;
  for (const d of [0, -1, 1]) {
    let sb;
    try { sb = await traer(ESPN + `scoreboard?dates=${dia(j.fecha, d)}&limit=1000`, 600); leidos++; } catch { continue; }
    for (const e of sb.events || []) {
      try {
        const cs = e.competitions[0].competitors;
        const h = cs.find((x) => x.homeAway === "home"), a = cs.find((x) => x.homeAway === "away");
        const [p, inv] = encajar(j.local, j.visitante, h.team.displayName, a.team.displayName);
        if (p >= 0.72 && (!mejor || p > mejor[0])) mejor = [p, [e.id, inv]];
      } catch { /* evento raro: se salta */ }
    }
  }
  // v0.7.4: si ESPN no respondió ningún día, NO se guarda «no está» (antes quedaba 1 h sin encontrarlo): se reintenta.
  if (!leidos) throw new Error("ESPN sin respuesta");
  const res = mejor ? mejor[1] : null;
  eventos.set(clave, [Date.now() + (res ? 3600e3 : 600e3), res]);
  return res;
}

function num(d, k) {
  try {
    if (k.startsWith("%")) {
      const [a, b] = k.slice(1).split("/");
      const x = parseFloat(d[a]), y = parseFloat(d[b]);
      return Number.isFinite(x) && y ? Math.round((100 * x) / y) : null;
    }
    const v = parseFloat(d[k]);
    return Number.isFinite(v) ? v : null;
  } catch { return null; }
}

/** Todo lo de las 4 pestañas. Si a una liga le falta algo, esa parte va vacía (la pestaña avisa cuándo sale). */
export function armarFicha(s, L, V, ladoDe, tms) {
  const f = { stats: [], linea: [], alin: {}, forma: {}, h2h: [], tabla: [] };
  const sl = tms[L.id] || {}, sv = tms[V.id] || {};
  for (const [g, filas] of FICHA_GRUPOS) {
    const fs = [];
    for (const [k, n, u] of filas) {
      const a = num(sl, k), b = num(sv, k);
      if (a === null && b === null) continue;
      fs.push({ n, l: a, v: b, u });
    }
    if (fs.length) f.stats.push({ g, filas: fs });
  }
  const TIP = { "yellow-card": "amarilla", "red-card": "roja", "yellow-red-card": "roja", substitution: "cambio", halftime: "descanso" };
  for (const k of s.keyEvents || []) {
    const t = k.type?.type || "";
    const gol = !!k.scoringPlay || t.startsWith("goal") || t === "own-goal";
    const tipo = gol ? "gol" : t.startsWith("penalty") && t.includes("miss") ? "penal_fallado" : TIP[t];
    if (!tipo) continue;
    const q = (k.participants || []).map((p) => p.athlete?.displayName || "");
    f.linea.push({
      min: k.clock?.displayValue || "", tipo, detalle: k.type?.text || "", lado: ladoDe[k.team?.id] || "",
      jugador: q[0] || "", otro: q.length > 1 && (tipo === "gol" || tipo === "cambio") ? q[1] : "",
    });
  }
  for (const ro of s.rosters || []) {
    const lado = ladoDe[ro.team?.id];
    if (!lado) continue;
    f.alin[lado] = {
      formacion: ro.formation || "",
      jug: (ro.roster || []).map((p) => ({
        d: p.jersey || "", n: p.athlete?.displayName || "", p: p.position?.abbreviation || "",
        tit: !!p.starter, entra: !!p.subbedIn, sale: !!p.subbedOut,
      })),
    };
  }
  for (const tf of s.lastFiveGames || []) {
    const tid = tf.team?.id, lado = ladoDe[tid];
    if (!lado) continue;
    f.forma[lado] = (tf.events || []).map((e) => {
      const casa = String(e.homeTeamId) === String(tid);
      const [gf, gc] = casa ? [e.homeTeamScore, e.awayTeamScore] : [e.awayTeamScore, e.homeTeamScore];
      return { r: { W: "V", D: "E", L: "D" }[e.gameResult] || "?", rival: e.opponent?.displayName || "", casa, gf, gc,
        fecha: (e.gameDate || "").slice(0, 10), comp: e.competitionName || "" };
    });
  }
  for (const ss of s.seasonseries || []) {
    for (const e of (ss.events || []).slice(0, 6)) {
      const cs = Object.fromEntries((e.competitors || []).map((c) => [c.homeAway, c]));
      const h = cs.home || {}, a = cs.away || {};
      f.h2h.push({ fecha: (e.date || "").slice(0, 10), local: h.team?.displayName || "", visitante: a.team?.displayName || "", gl: h.score, gv: a.score });
    }
    if (f.h2h.length) break;
  }
  const ids = new Set([String(L.id), String(V.id)]);
  for (const gr of s.standings?.groups || []) {
    const ent = gr.standings?.entries || [];
    if (!ent.some((e) => ids.has(String(e.id)))) continue;
    for (const e of ent) {
      const st = Object.fromEntries((e.stats || []).map((x) => [x.name, x.displayValue]));
      f.tabla.push({ pos: st.rank, eq: e.team, pj: st.gamesPlayed, g: st.wins, e: st.ties, p: st.losses,
        dg: st.pointDifferential, pts: st.points, lado: ladoDe[String(e.id)] || "" });
    }
    break;
  }
  return f;
}

/** Tarjeta del partido. j = { local, visitante, fecha: "AAAA-MM-DD", tipo, linea }. */
export async function partidoVivo(j) {
  if (!j || !j.local || !j.visitante || !/^\d{4}-\d{2}-\d{2}$/.test(j.fecha || "")) return { ok: false, motivo: "faltan los equipos o la fecha" };
  let ev;
  try { ev = await buscarEvento(j); } catch (e) { return { ok: false, motivo: `ESPN no responde (${e.name})` }; }
  if (!ev) return { ok: false, motivo: "no encuentro el partido en ESPN (fútbol, ±1 día)" };
  const [eid, inv] = ev;
  const url = ESPN + `summary?event=${eid}`;
  let s, comp, st;
  try {
    s = await traer(url, 25);
    comp = s.header.competitions[0];
    st = comp.status.type;
    if (st.state !== "in") cache.set(url, [Date.now() + 300e3, s]);  // antes/después del partido: caché larga (5 min)
  } catch (e) {
    return { ok: false, motivo: `ESPN no responde (${e.name})` };
  }
  const cs = Object.fromEntries(comp.competitors.map((c) => [c.homeAway, c]));
  const [ladoL, ladoV] = inv ? ["away", "home"] : ["home", "away"];
  const eq = (lado, nombre) => {
    const c = cs[lado] || {}, t = c.team || {}, g = c.score;
    return { nombre: nombre || t.displayName, espn: t.displayName, id: t.id,
      escudo: t.logo || t.logos?.[0]?.href || "", goles: /^\d+$/.test(String(g ?? "")) ? parseInt(g, 10) : null };
  };
  const L = eq(ladoL, j.local), V = eq(ladoV, j.visitante);
  const ladoDe = { [L.id]: "l", [V.id]: "v" };
  const evs = [];
  for (const k of s.keyEvents || []) {
    const tipo = k.type?.type || "";
    const gol = !!k.scoringPlay || tipo.startsWith("goal") || tipo === "own-goal";
    if (!(gol || ["red-card", "yellow-red-card", "penalty---missed", "penalty-missed"].includes(tipo))) continue;
    const quien = (k.participants || []).map((p) => p.athlete?.displayName);
    evs.push({ min: k.clock?.displayValue || "", tipo: gol ? "gol" : tipo.includes("penalty") ? "penal_fallado" : "roja",
      detalle: k.type?.text || "", lado: ladoDe[k.team?.id] || "", jugador: quien[0] || "", asist: gol && quien.length > 1 ? quien[1] : "" });
  }
  const tms = Object.fromEntries((s.boxscore?.teams || []).map((t) => [t.team.id, Object.fromEntries((t.statistics || []).map((x) => [x.name, x.displayValue]))]));
  const sl = tms[L.id] || {}, sv = tms[V.id] || {};
  const stats = STATS.filter(([k]) => k in sl || k in sv).map(([k, n]) => ({ n, l: sl[k] ?? "–", v: sv[k] ?? "–" }));
  let ficha;
  try { ficha = armarFicha(s, L, V, ladoDe, tms); } catch (e) { ficha = { error: e.name }; }
  const marcha = ["in", "post"].includes(st.state) && L.goles !== null && V.goles !== null ? decidir(j, L.goles, V.goles) : null;
  const gi = s.gameInfo || {};
  return {
    ok: true, espn_id: eid, estado: st.state, detalle: st.shortDetail || st.detail || "", reloj: comp.status.displayClock,
    inicio: comp.date, liga: s.header.league?.name || "", estadio: gi.venue?.fullName || "",
    local: L, visitante: V, eventos: evs, stats, marcha, mercado: textoMercado(j), leido: Date.now() / 1000, ficha,
  };
}
