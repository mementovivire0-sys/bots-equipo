// HQ Espejo — funciones comunes (sin DOM) para los lectores de Flashscore y WhoScored.
// Se cargan antes de cada lector (manifest.json) y también en Node para las pruebas (pruebas/prueba_node.js).
// Regla: aquí no se lee nada de la web ni del navegador; solo se transforma lo que el lector ya leyó.
(function (raiz) {
  "use strict";

  const limpiar = (t) => String(t == null ? "" : t).replace(/\s+/g, " ").trim();

  /** «Finished» / «Half-time» / «2nd Half» / «FT» / «67'» … → fase normalizada. */
  function faseDe(estado, minuto, hayMarcador) {
    const s = limpiar(estado).toLowerCase();
    if (/postpon|aplazad|cancel|suspend|abandon|interrump/.test(s)) return "aplazado";
    if (/finish|finaliz|^final|^ft$|after (pen|extra)|terminad|concluid|full.?time/.test(s)) return "final";
    if (/half.?time|descanso|medio tiempo|entretiempo|^ht$/.test(s)) return "descanso";
    if (limpiar(minuto) || /half|tiempo|parte|live|en vivo|en juego|extra|penalt|\d+'|^\d+\+?\d*$/.test(s)) return "en_vivo";
    if (!hayMarcador) return "por_empezar";
    return "desconocida";
  }

  /** «361(85%)» → «361 (85%)», «(90%)508» → «508 (90%)», el resto igual. */
  function valorStat(t) {
    const s = limpiar(t);
    const pct = s.match(/\((\d+(?:[.,]\d+)?%)\)/);
    if (!pct) return s;
    const resto = limpiar(s.replace(pct[0], ""));
    return resto ? `${resto} (${pct[1]})` : pct[1];
  }

  /** Icono de incidente de Flashscore (data-icon) → tipo en español. */
  function tipoIncidente(icono, texto) {
    const s = `${icono || ""} ${texto || ""}`.toLowerCase();
    if (/yellow-?red|second-?yellow|segunda amarilla|doble amarilla/.test(s)) return "doble_amarilla";
    if (/red-?card|tarjeta roja|roja/.test(s)) return "roja";
    if (/yellow|amarilla/.test(s)) return "amarilla";
    if (/substitution|sustituci|cambio/.test(s)) return "cambio";
    if (/penalty-?miss|missed-?penalty|penalti fallado|penal fallado/.test(s)) return "penal_fallado";
    if (/own-?goal|autogol|propia puerta/.test(s)) return "autogol";
    if (/\bvar\b|var-/.test(s)) return "var";
    if (/soccer|goal|ball|\bgol/.test(s)) return "gol";
    return limpiar(icono).replace(/^incidents_/, "") || "otro";
  }

  /**
   * Reloj de Flashscore en vivo → minuto de fútbol: «6:53» → «7'», «45+1:23» → «45+2'», «67'» igual.
   * Así el dato cambia una vez por minuto (no cada segundo) y se manda mucho menos.
   */
  function minutoDe(t) {
    const s = limpiar(t);
    let m = s.match(/^(\d{1,3})\+(\d{1,2}):\d{2}$/);
    if (m) return `${m[1]}+${Number(m[2]) + 1}'`;
    m = s.match(/^(\d{1,3}):\d{2}$/);
    if (m) return `${Number(m[1]) + 1}'`;
    return /\d/.test(s) ? s : "";
  }

  /** «1 - 0» / «2:1» / «0 : 0» → [1, 0]; sin números → [null, null]. */
  function marcadorDe(t) {
    const m = limpiar(t).match(/(\d{1,3})\s*[-:–]\s*(\d{1,3})/);
    return m ? [Number(m[1]), Number(m[2])] : [null, null];
  }

  /** «09.12.2026 13:45» (hora local del navegador) → ISO en UTC, o "" si no se entiende. */
  function inicioDe(t) {
    const m = limpiar(t).match(/(\d{1,2})[./](\d{1,2})[./](\d{2,4})\s+(\d{1,2}):(\d{2})/);
    if (!m) return "";
    const anio = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = new Date(anio, Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]));
    return isNaN(d) ? "" : d.toISOString();
  }

  /** Texto duplicado de las cabeceras de Flashscore («RatingRating») → «Rating». */
  function sinDuplicar(t) {
    const s = limpiar(t);
    const h = s.length / 2;
    return s.length % 2 === 0 && s.slice(0, h) === s.slice(h) ? s.slice(0, h) : s;
  }

  /**
   * Saca el objeto JSON que sigue a «clave:» dentro de un texto de <script> (WhoScored:
   * `matchCentreData: {...},`). Respeta llaves dentro de cadenas. Devuelve null si no lo encuentra.
   */
  function extraerObjeto(texto, clave) {
    const s = String(texto || "");
    const re = new RegExp(`["']?${clave}["']?\\s*[:=]\\s*\\{`);
    const m = re.exec(s);
    if (!m) return null;
    let i = m.index + m[0].length - 1;
    const ini = i;
    let prof = 0, enCadena = null, escape = false;
    for (; i < s.length; i++) {
      const c = s[i];
      if (enCadena) {
        if (escape) escape = false;
        else if (c === "\\") escape = true;
        else if (c === enCadena) enCadena = null;
        continue;
      }
      if (c === '"' || c === "'") enCadena = c;
      else if (c === "{") prof++;
      else if (c === "}") {
        prof--;
        if (prof === 0) {
          try { return JSON.parse(s.slice(ini, i + 1)); } catch (e) { return null; }
        }
      }
    }
    return null;
  }

  // Estadísticas de equipo de WhoScored que son porcentaje o nota: se toma el último minuto, no la suma.
  const WS_ULTIMO = /possession|success|rating|accuracy|percent/i;
  const WS_NOMBRES = {
    possession: "Posesión", ratings: "Nota media", shotsTotal: "Remates", shotsOnTarget: "Remates a puerta",
    shotsOffTarget: "Remates fuera", shotsBlocked: "Remates bloqueados", passesTotal: "Pases",
    passesAccurate: "Pases buenos", passSuccess: "Acierto de pase", cornersTotal: "Córners",
    foulsCommited: "Faltas", offsidesCaught: "Fueras de juego", tacklesTotal: "Entradas",
    tackleSuccessful: "Entradas ganadas", interceptions: "Intercepciones", clearances: "Despejes",
    dribblesAttempted: "Regates intentados", dribblesWon: "Regates buenos", aerialsTotal: "Duelos aéreos",
    aerialsWon: "Duelos aéreos ganados", dispossessed: "Pérdidas", errors: "Errores", saves: "Paradas",
    touches: "Toques", throwInsTotal: "Saques de banda",
  };

  function valorWs(clave, porMinuto) {
    if (porMinuto == null || typeof porMinuto !== "object") return porMinuto;
    const mins = Object.keys(porMinuto).map(Number).filter((n) => !isNaN(n)).sort((a, b) => a - b);
    if (!mins.length) return null;
    if (WS_ULTIMO.test(clave)) return Math.round(Number(porMinuto[mins[mins.length - 1]]) * 100) / 100;
    return Math.round(mins.reduce((a, m) => a + (Number(porMinuto[m]) || 0), 0) * 100) / 100;
  }

  function equipoWs(eq) {
    eq = eq || {};
    const stats = {};
    for (const [k, v] of Object.entries(eq.stats || {})) {
      const val = valorWs(k, v);
      if (val != null && !isNaN(val)) stats[k] = val;
    }
    const jugadores = (eq.players || []).map((p) => {
      const notas = (p.stats && p.stats.ratings) || {};
      const nota = valorWs("ratings", notas);
      return {
        id: p.playerId, nombre: p.name || "", dorsal: p.shirtNo, posicion: p.position || "",
        titular: Boolean(p.isFirstEleven), mvp: Boolean(p.isManOfTheMatch),
        nota: nota == null ? null : Math.round(nota * 100) / 100, edad: p.age,
      };
    }).sort((a, b) => (b.titular - a.titular) || ((b.nota || 0) - (a.nota || 0)));
    const formacion = (eq.formations && eq.formations[0] && eq.formations[0].formationName) || "";
    return {
      nombre: eq.name || "", entrenador: eq.managerName || "", formacion,
      nota_media: stats.ratings != null ? stats.ratings : null,
      estadisticas: Object.entries(stats)
        .filter(([k]) => k !== "ratings")
        .map(([k, v]) => ({ clave: k, nombre: WS_NOMBRES[k] || k, valor: v })),
      jugadores,
    };
  }

  /** matchCentreData de WhoScored → partido para HQ (mismo formato que el de Flashscore). */
  function analizarMatchCentre(mcd, matchId, url) {
    if (!mcd || typeof mcd !== "object" || !mcd.home || !mcd.away) return null;
    const local = equipoWs(mcd.home);
    const visitante = equipoWs(mcd.away);
    const running = mcd.score || (mcd.home.scores && `${mcd.home.scores.running}:${mcd.away.scores.running}`) || "";
    const [gl, gv] = marcadorDe(running);
    const estado = limpiar(mcd.elapsed || mcd.statusCode || "");
    const minuto = /\d/.test(estado) ? estado : "";
    const nombres = mcd.playerIdNameDictionary || {};
    const eventos = []
      .concat(((mcd.home && mcd.home.incidentEvents) || []).map((e) => ({ e, lado: "local" })))
      .concat(((mcd.away && mcd.away.incidentEvents) || []).map((e) => ({ e, lado: "visitante" })))
      .map(({ e, lado }) => ({
        min: e.expandedMinute != null ? e.expandedMinute : e.minute,
        minuto: `${e.minute}'`,
        lado,
        tipo: limpiar((e.type && e.type.displayName) || ""),
        detalle: limpiar((e.cardType && e.cardType.displayName) || ""),
        jugador: nombres[e.playerId] || "",
        otro: nombres[e.relatedPlayerId] || "",
      }))
      .sort((a, b) => (a.min || 0) - (b.min || 0));
    const mvp = [...local.jugadores, ...visitante.jugadores].find((j) => j.mvp);
    return {
      fuente: "whoscored",
      partido_id: String(matchId || ""),
      url: url || "",
      local: local.nombre,
      visitante: visitante.nombre,
      goles_local: gl,
      goles_visitante: gv,
      estado,
      fase: faseDe(estado, minuto, gl != null),
      minuto,
      datos: {
        whoscored: {
          local, visitante, eventos,
          mvp: mvp ? mvp.nombre : "",
          arbitro: (mcd.referee && mcd.referee.name) || "",
          estadio: mcd.venueName || "",
          asistencia: mcd.attendance || null,
          medio_tiempo: mcd.htScore || "",
          final: mcd.ftScore || "",
          inicio_texto: mcd.startTime || mcd.startDate || "",
        },
      },
    };
  }

  /** Huella corta de un objeto para no mandar dos veces lo mismo. */
  function huella(obj) {
    const s = JSON.stringify(obj);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return `${s.length}:${h >>> 0}`;
  }

  const HQE = { limpiar, faseDe, valorStat, tipoIncidente, minutoDe, marcadorDe, inicioDe, sinDuplicar, extraerObjeto, analizarMatchCentre, huella };
  raiz.HQE = HQE;
  if (typeof module !== "undefined" && module.exports) module.exports = HQE;
})(typeof globalThis !== "undefined" ? globalThis : this);
