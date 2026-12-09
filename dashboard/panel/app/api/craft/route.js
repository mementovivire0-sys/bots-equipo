// API interna de HeadQuarters para alimentar el Analista C.R.A.F.T. con partidos reales de ESPN (gratis, sin clave).
// Lee próximos partidos + tabla de posiciones de la liga seleccionada para proyectar lambdas iniciales (Poisson).
import { NextResponse } from "next/server";
import { LIGAS_CRAFT, probabilidadesDesdePoisson } from "@/lib/motor_craft";

const ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const ESPN_STANDINGS = "https://site.api.espn.com/apis/v2/sports/soccer";

async function fetchJson(url) {
  try {
    const res = await fetch(url, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function statDe(entry, nombre) {
  const s = (entry?.stats || []).find((x) => x.name === nombre || x.abbreviation === nombre);
  return s ? Number(s.value) : null;
}

function cuotaDesdeProb(prob, margen = 1.055) {
  const p = Math.max(0.06, Math.min(0.92, prob));
  return Math.round((1 / (p * margen)) * 100) / 100;
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const ligaId = searchParams.get("liga") || "esp.2";
  const ligaInfo = LIGAS_CRAFT.find((l) => l.id === ligaId) || LIGAS_CRAFT[0];

  // Rango de fechas: hoy hasta +7 días para encontrar siempre la próxima jornada real
  const hoy = new Date();
  const fin = new Date(hoy.getTime() + 7 * 86400 * 1000);
  const fmt = (d) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const rango = `${fmt(hoy)}-${fmt(fin)}`;

  const [scoreboard, standings] = await Promise.all([
    fetchJson(`${ESPN_BASE}/${ligaInfo.id}/scoreboard?dates=${rango}`),
    fetchJson(`${ESPN_STANDINGS}/${ligaInfo.id}/standings`),
  ]);

  // Mapa de estadísticas reales de tabla por ID de equipo
  const tablaPorId = {};
  const grupos = standings?.children || [];
  for (const g of grupos) {
    for (const entry of g?.standings?.entries || []) {
      const id = entry?.team?.id;
      if (!id) continue;
      const pj = Math.max(1, statDe(entry, "gamesPlayed") || 1);
      const gf = statDe(entry, "pointsFor") ?? 0;
      const gc = statDe(entry, "pointsAgainst") ?? 0;
      const pts = statDe(entry, "points") ?? 0;
      const rank = statDe(entry, "rank") ?? null;
      tablaPorId[id] = {
        pj,
        gf,
        gc,
        pts,
        rank,
        gfPorPartido: gf / pj,
        gcPorPartido: gc / pj,
      };
    }
  }

  const promedioPorEquipo = (ligaInfo.promedioGoles || 2.4) / 2;
  const eventos = (scoreboard?.events || []).slice(0, 8);

  const partidos = eventos.map((ev) => {
    const comp = ev?.competitions?.[0] || {};
    const comps = comp?.competitors || [];
    const loc = comps.find((c) => c.homeAway === "home") || comps[0] || {};
    const vis = comps.find((c) => c.homeAway === "away") || comps[1] || {};

    const nombreLoc = loc?.team?.displayName || "Local";
    const nombreVis = vis?.team?.displayName || "Visitante";
    const stLoc = tablaPorId[loc?.team?.id];
    const stVis = tablaPorId[vis?.team?.id];

    // Proyección Poisson basada en goles a favor/en contra reales + factor localía (+12%)
    const ataqueLoc = stLoc ? (stLoc.gfPorPartido / promedioPorEquipo) : 1.0;
    const defensaLoc = stLoc ? (stLoc.gcPorPartido / promedioPorEquipo) : 1.0;
    const ataqueVis = stVis ? (stVis.gfPorPartido / promedioPorEquipo) : 1.0;
    const defensaVis = stVis ? (stVis.gcPorPartido / promedioPorEquipo) : 1.0;

    const lambdaLocal = Math.round(Math.max(0.45, Math.min(3.2, promedioPorEquipo * ataqueLoc * defensaVis * 1.12)) * 100) / 100;
    const lambdaVisitante = Math.round(Math.max(0.35, Math.min(2.9, promedioPorEquipo * ataqueVis * defensaLoc * 0.9)) * 100) / 100;

    const probs = probabilidadesDesdePoisson(lambdaLocal, lambdaVisitante, -0.06);
    const fechaIso = ev?.date;
    let fechaTexto = "Próximo partido";
    if (fechaIso) {
      try {
        fechaTexto = new Intl.DateTimeFormat("es-ES", {
          weekday: "short",
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(fechaIso));
      } catch {
        fechaTexto = fechaIso;
      }
    }

    const recordLoc = loc?.records?.[0]?.summary || (stLoc ? `${stLoc.pts} pts (${stLoc.pj}p)` : "Sin registro");
    const recordVis = vis?.records?.[0]?.summary || (stVis ? `${stVis.pts} pts (${stVis.pj}p)` : "Sin registro");

    return {
      id: `espn-${ev.id}`,
      ligaId: ligaInfo.id,
      liga: ligaInfo.nombre,
      local: nombreLoc,
      visitante: nombreVis,
      fechaTexto,
      estadio: comp?.venue?.fullName || "Estadio oficial",
      esRealEspn: true,
      lambdaLocal,
      lambdaVisitante,
      rho: -0.06,
      resumen: {
        formaLocal: `${nombreLoc}: ${recordLoc}${stLoc?.rank ? ` · #${stLoc.rank} en tabla` : ""}`,
        formaVisitante: `${nombreVis}: ${recordVis}${stVis?.rank ? ` · #${stVis.rank} en tabla` : ""}`,
        xgLocal: stLoc ? `${stLoc.gfPorPartido.toFixed(2)} goles/p a favor · ${stLoc.gcPorPartido.toFixed(2)} en contra (ESPN)` : "Promedio de liga (sin tabla)",
        xgVisitante: stVis ? `${stVis.gfPorPartido.toFixed(2)} goles/p a favor · ${stVis.gcPorPartido.toFixed(2)} en contra (ESPN)` : "Promedio de liga (sin tabla)",
        estilo: `Proyección Poisson con datos reales de tabla ESPN (${ligaInfo.nombre}). Edita las cuotas con las de tu casa (Bet365/Pinnacle) para detectar EV+ real.`,
        tendencias: `Total esperado del partido: ${(lambdaLocal + lambdaVisitante).toFixed(2)} goles · Probabilidad Under 2.5: ${Math.round(probs.under25 * 100)}%.`,
      },
      mercados: [
        {
          clave: "local",
          nombre: `1X2 · Gana ${nombreLoc}`,
          cuotaApertura: cuotaDesdeProb(probs.local, 1.055),
          cuotaActual: cuotaDesdeProb(probs.local, 1.055),
          nota: "Cuota base estimada — edítala con la de tu casa",
          justificacion: `Modelo Poisson proyecta ${Math.round(probs.local * 100)}% para ${nombreLoc} (${lambdaLocal} goles esperados). Introduce la cuota real de tu casa para confirmar si supera el umbral EV+.`,
        },
        {
          clave: "under25",
          nombre: "Total · Menos de 2.5 goles",
          cuotaApertura: cuotaDesdeProb(probs.under25, 1.055),
          cuotaActual: cuotaDesdeProb(probs.under25, 1.055),
          nota: "Cuota base estimada — edítala con la de tu casa",
          justificacion: `Proyección combinada de ${(lambdaLocal + lambdaVisitante).toFixed(2)} goles esperados con ajuste Dixon-Coles para marcadores bajos.`,
        },
        {
          clave: "bttsNo",
          nombre: "BTTS · Ambos marcan: No",
          cuotaApertura: cuotaDesdeProb(probs.bttsNo, 1.055),
          cuotaActual: cuotaDesdeProb(probs.bttsNo, 1.055),
          nota: "Cuota base estimada — edítala con la de tu casa",
          justificacion: `Probabilidad Poisson de que al menos un equipo no anote: ${Math.round(probs.bttsNo * 100)}%.`,
        },
        {
          clave: "ahVisitanteMas025",
          nombre: `Hándicap · ${nombreVis} +0.25`,
          cuotaApertura: cuotaDesdeProb(probs.ahVisitanteMas025, 1.055),
          cuotaActual: cuotaDesdeProb(probs.ahVisitanteMas025, 1.055),
          nota: "Cuota base estimada — edítala con la de tu casa",
          justificacion: `Cubre victoria visitante y devuelve media apuesta en empate (${Math.round(probs.empate * 100)}% prob. empate).`,
        },
      ],
      riesgos: [
        "Las cuotas iniciales mostradas son referencia del modelo; escribe las cuotas reales de Pinnacle/Bet365 en la tabla para medir el EV+ real.",
        "Confirma alineaciones oficiales y bajas de última hora 45 minutos antes del inicio.",
      ],
    };
  });

  return NextResponse.json({
    ok: true,
    liga: ligaInfo,
    total: partidos.length,
    partidos,
  });
}
