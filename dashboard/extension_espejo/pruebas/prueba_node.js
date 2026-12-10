// Pruebas de comun.js sin navegador: `node dashboard/extension_espejo/pruebas/prueba_node.js`
// (también las corre dashboard/tests/test_espejo.py). Sale con código 1 si algo falla.
"use strict";
const path = require("path");
const fs = require("fs");
const H = require(path.join(__dirname, "..", "comun.js"));

let fallos = 0;
function igual(nombre, real, esperado) {
  const a = JSON.stringify(real);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    fallos++;
    console.log(`❌ ${nombre}\n   real:     ${a}\n   esperado: ${b}`);
  } else console.log(`✅ ${nombre}`);
}

// Fases (inglés y español)
igual("fase final", H.faseDe("Finished", "", true), "final");
igual("fase final es", H.faseDe("Finalizado", "", true), "final");
igual("fase descanso", H.faseDe("Half-time", "", true), "descanso");
igual("fase en vivo con minuto", H.faseDe("2nd Half", "67'", true), "en_vivo");
igual("fase en vivo sin minuto", H.faseDe("1st Half", "", true), "en_vivo");
igual("fase por empezar", H.faseDe("", "", false), "por_empezar");
igual("fase aplazado", H.faseDe("Postponed", "", false), "aplazado");
igual("fase whoscored FT", H.faseDe("FT", "", true), "final");
igual("fase whoscored HT", H.faseDe("HT", "", true), "descanso");

// Valores de estadísticas
igual("valor con % delante", H.valorStat("(90%)508"), "508 (90%)");
igual("valor con % detrás", H.valorStat("361(85%)"), "361 (85%)");
igual("valor simple", H.valorStat(" 0.36 "), "0.36");

// Incidentes
igual("amarilla", H.tipoIncidente("incidents_yellow-card", ""), "amarilla");
igual("roja", H.tipoIncidente("incidents_red-card", ""), "roja");
igual("doble amarilla", H.tipoIncidente("incidents_yellow-red-card", ""), "doble_amarilla");
igual("cambio", H.tipoIncidente("incidents_substitution", ""), "cambio");
igual("gol", H.tipoIncidente("incidents_soccer-ball", ""), "gol");
igual("autogol", H.tipoIncidente("incidents_soccer-ball-own-goal", ""), "autogol");

// Buscar el partido que pide el Analista (v0.18.0)
igual("iniciales SG", H.parecidoEquipo("Union Saint-Gilloise", "Royale Union SG") >= 0.9, true);
igual("PSG", H.parecidoEquipo("Paris Saint Germain", "PSG") >= 0.9, true);
igual("Lyon ≠ Lille", H.parecidoEquipo("Lyon", "Lille"), 0);
igual("partido directo", H.parecidoPartido("Lyon", "Union Saint-Gilloise", "Lyon", "Royale Union SG"), 1);
igual("partido al revés", H.parecidoPartido("Union Saint-Gilloise", "Lyon", "Lyon", "Royale Union SG") < 1, true);
igual("otro partido", H.parecidoPartido("Arsenal", "Real Madrid", "Lyon", "Royale Union SG") < 0.5, true);
igual("días hoy", H.diasHasta("2026-12-09T20:00:00", "2026-12-09T08:00:00"), 0);
igual("días mañana", H.diasHasta("2026-12-10T16:00:00", "2026-12-09T23:00:00"), 1);
igual("días sin fecha", H.diasHasta("", "2026-12-09T08:00:00"), null);
igual("forma", JSON.stringify(H.formaDe(["FORM", "14.", "Lyon", "W", "L", "D", "W", "L", "6.", "Royale Union SG", "W", "W", "D", "W", "W"])),
  JSON.stringify([{ pos: 14, equipo: "Lyon", forma: "WLDWL" }, { pos: 6, equipo: "Royale Union SG", forma: "WWDWW" }]));
igual("fila tabla", JSON.stringify(H.filaTabla("6.|Royale Union SG|5|3|2|0|12:4|8|11|?|D|W|W|D|W".split("|"))),
  JSON.stringify({ pos: 6, equipo: "Royale Union SG", pj: 5, g: 3, e: 2, p: 0, goles: "12:4", dif: "8", pts: 11, forma: "DWWDW" }));

// Minuto en vivo (reloj de Flashscore → minuto de fútbol)
igual("reloj → minuto", H.minutoDe("6:53"), "7'");
igual("reloj añadido", H.minutoDe("45+1:23"), "45+2'");
igual("minuto ya hecho", H.minutoDe("67'"), "67'");
igual("sin minuto", H.minutoDe(""), "");
igual("texto sin número", H.minutoDe("Half-time"), "");

// Marcador, hora y cabeceras
igual("marcador guion", H.marcadorDe("2 - 1"), [2, 1]);
igual("marcador dos puntos", H.marcadorDe("0 : 3"), [0, 3]);
igual("sin marcador", H.marcadorDe("-"), [null, null]);
igual("hora válida", Boolean(H.inicioDe("09.12.2026 13:45")), true);
igual("hora inválida", H.inicioDe("mañana"), "");
igual("sin duplicar", H.sinDuplicar("RatingRating"), "Rating");
igual("no toca lo normal", H.sinDuplicar("Touches"), "Touches");

// WhoScored: extraer matchCentreData de un <script> y convertirlo
const script = fs.readFileSync(path.join(__dirname, "whoscored_script_ejemplo.js"), "utf8");
const mcd = H.extraerObjeto(script, "matchCentreData");
igual("extrae matchCentreData", Boolean(mcd && mcd.home && mcd.away), true);
igual("no se confunde con llaves en cadenas", mcd && mcd.venueName, "Estadio {raro}");
const p = H.analizarMatchCentre(mcd, "1900123", "https://www.whoscored.com/matches/1900123/live/x");
igual("equipos", [p.local, p.visitante], ["Betis", "Como"]);
igual("marcador ws", [p.goles_local, p.goles_visitante], [1, 0]);
igual("fase ws en vivo", [p.fase, p.minuto], ["en_vivo", "67'"]);
igual("nota = último minuto", p.datos.whoscored.local.jugadores[0].nota, 7.4);
igual("titular primero", p.datos.whoscored.local.jugadores[0].titular, true);
igual("mvp", p.datos.whoscored.mvp, "Isco");
igual("formación", p.datos.whoscored.local.formacion, "4231");
const remates = p.datos.whoscored.local.estadisticas.find((e) => e.clave === "shotsTotal");
igual("remates = suma por minuto", remates && remates.valor, 7);
const pos = p.datos.whoscored.local.estadisticas.find((e) => e.clave === "possession");
igual("posesión = último minuto", pos && pos.valor, 48.5);
igual("evento con jugador", p.datos.whoscored.eventos.map((e) => `${e.minuto} ${e.tipo} ${e.jugador}`), ["12' Card Fornals", "55' Goal Isco"]);
igual("matchCentre vacío → null", H.analizarMatchCentre({}, "1", ""), null);

// Huella estable
igual("huella igual para lo mismo", H.huella({ a: 1 }) === H.huella({ a: 1 }), true);
igual("huella cambia", H.huella({ a: 1 }) === H.huella({ a: 2 }), false);

if (fallos) {
  console.log(`\n${fallos} prueba(s) fallaron`);
  process.exit(1);
}
console.log("\nTodo bien");
