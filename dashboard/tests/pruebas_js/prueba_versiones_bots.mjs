// Pruebas de dashboard/panel/lib/versiones_bots.js (las corre tests/test_versiones_bots.py con Node).
// Uso: node prueba_versiones_bots.mjs <ruta a una copia .mjs de versiones_bots.js>
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const v = await import(pathToFileURL(process.argv[2]).href);
const AHORA = Date.parse("2026-12-09T22:00:00Z");
const hace = (min) => new Date(AHORA - min * 60000).toISOString();

// comparar versiones
assert.equal(v.compararVersiones("1.6.0", "1.5.0"), 1);
assert.equal(v.compararVersiones("1.5.0", "1.6.0"), -1);
assert.equal(v.compararVersiones("1.10.0", "1.9.9"), 1); // no es orden alfabético
assert.equal(v.compararVersiones("1.6", "1.6.0"), 0);
assert.equal(v.compararVersiones("?", "1.6.0"), null);

// módulo de bots viejos (sin ejecucion)
assert.equal(v.moduloDeBot({ bot_id: "analista_samuel", nombre: "Analista · Samuel" }), "analista_apuestas");
assert.equal(v.moduloDeBot({ bot_id: "x", ejecucion: { modulo: "lector_jugadas" } }), "lector_jugadas");

const samuelViejo = { bot_id: "analista_samuel", nombre: "Analista · Samuel", version: "1.5.0" }; // sin actualizador
const rafa = {
  bot_id: "analista_apuestas", nombre: "Analista · Rafa", version: "1.7.0",
  ejecucion: { modo: "automatico", modulo: "analista_apuestas", commit: "abc1234", version: "1.7.0",
    version_main: "1.7.0", version_disponible: "1.7.0", estado: "al_dia", detalle: "Al día", revisado_en: hace(2) },
};
const italoManual = { bot_id: "analista_italo", nombre: "Analista · Italo", version: "9.9.9", ejecucion: { modo: "manual" } };

// la referencia solo sale de bots con actualizador (un bot a mano puede correr código sin publicar)
assert.deepEqual(v.ultimasVersiones([samuelViejo, rafa, italoManual]), { analista_apuestas: "1.7.0" });

let e = v.estadoVersionBot(samuelViejo, v.ultimasVersiones([samuelViejo, rafa]), AHORA);
assert.equal(e.atrasado, true);
assert.equal(e.tono, "critico");
assert.equal(e.ultima, "1.7.0");
assert.match(e.actualizacion.texto, /actualizador automático/);

e = v.estadoVersionBot(rafa, v.ultimasVersiones([samuelViejo, rafa]), AHORA);
assert.equal(e.atrasado, false);
assert.equal(e.etiqueta, "Al día");
assert.equal(e.actualizacion.tono, "exito");
assert.equal(e.commit, "abc1234");

// sin ningún bot con actualizador no se inventa que alguien va atrasado (ni al día)
e = v.estadoVersionBot(samuelViejo, v.ultimasVersiones([samuelViejo]), AHORA);
assert.equal(e.atrasado, false);
assert.equal(e.etiqueta, "Sin referencia");

// la versión nueva falló en el PC de Samuel: sigue en la vieja, HQ lo dice
const samuelFallo = {
  bot_id: "analista_samuel", nombre: "Analista · Samuel", version: "1.7.0",
  ejecucion: { modo: "automatico", modulo: "analista_apuestas", version: "1.7.0", version_disponible: "1.8.0",
    estado: "fallo", detalle: "La versión 1a2b3c4 falló en este PC (no dio señal de vida).", revisado_en: hace(1) },
};
e = v.estadoVersionBot(samuelFallo, v.ultimasVersiones([samuelFallo, rafa]), AHORA);
assert.equal(e.atrasado, true);
assert.equal(e.ultima, "1.8.0");
assert.equal(e.actualizacion.tono, "atencion");
assert.match(e.actualizacion.texto, /falló/);

// actualizándose ahora mismo: atrasado, pero en amarillo (no rojo)
const poniendo = { ...samuelFallo, ejecucion: { ...samuelFallo.ejecucion, estado: "probando", detalle: "Probando…" } };
e = v.estadoVersionBot(poniendo, v.ultimasVersiones([poniendo]), AHORA);
assert.equal(e.tono, "atencion");

// actualizador que no mira GitHub hace rato
const dormido = { ...rafa, ejecucion: { ...rafa.ejecucion, revisado_en: hace(45) } };
e = v.estadoVersionBot(dormido, v.ultimasVersiones([dormido]), AHORA);
assert.match(e.actualizacion.texto, /no mira GitHub desde hace 45 min/);

assert.equal(v.botsAtrasados([samuelViejo, rafa], AHORA).length, 1);
assert.equal(v.botsAtrasados([], AHORA).length, 0);
console.log("versiones_bots: OK");
