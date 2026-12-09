# -*- coding: utf-8 -*-
"""
PICKS PROPIOS con cuotas reales (The Odds API) + Power devig + estadisticas ESPN.

Metodo (value betting puro):
  1. Mira que ligas tienen partidos en las proximas horas (gratis).
  2. Baja las cuotas de esas ligas (h2h, totals y opcionalmente spreads) de muchas casas.
  3. Calcula la probabilidad JUSTA con Pinnacle (Power devig, sin sesgo favorito-underdog)
     y busca la MEJOR cuota del mercado filtrando precios aislados o errores de feed.
  4. Los mejores candidatos se pasan a la IA junto con datos de ESPN y noticias web,
     descartando trampas (lesiones, rotaciones, cuotas viejas).
  5. Publica los que pasan los filtros con Kelly limpio y lleva el record automatico.
"""
import datetime as dt
import json
import logging
import statistics
import time

import formato
from cuotas import EXCHANGES, devig_power, sim

log = logging.getLogger("analista")

NOMBRE_LIGA = {
    "soccer_spain_segunda_division": "LaLiga 2", "soccer_italy_serie_b": "Serie B",
    "soccer_germany_bundesliga2": "Bundesliga 2", "soccer_france_ligue_two": "Ligue 2",
    "soccer_efl_champ": "Championship", "soccer_belgium_first_div": "Liga Belga",
    "soccer_turkey_super_league": "Superliga Turca",
    "soccer_uefa_champs_league": "Champions League", "soccer_epl": "Premier League",
    "soccer_spain_la_liga": "LaLiga", "soccer_italy_serie_a": "Serie A",
    "soccer_germany_bundesliga": "Bundesliga", "soccer_france_ligue_one": "Ligue 1",
    "soccer_uefa_europa_league": "Europa League", "soccer_mexico_ligamx": "Liga MX",
    "soccer_portugal_primeira_liga": "Liga Portugal", "soccer_netherlands_eredivisie": "Eredivisie",
    "soccer_argentina_primera_division": "Liga Argentina", "soccer_brazil_campeonato": "Brasileirao",
    "basketball_nba": "NBA", "icehockey_nhl": "NHL", "americanfootball_nfl": "NFL", "baseball_mlb": "MLB",
    "basketball_euroleague": "Euroliga",
}

ESQUEMA_VALIDAR = {
    "type": "object",
    "properties": {
        "apostar": {"type": "boolean", "description": "true si la apuesta sigue teniendo valor real despues de revisar noticias, estadisticas y contexto."},
        "probabilidad": {"type": "number", "description": "Tu probabilidad final calibrada (0-1). Parte de la probabilidad justa del mercado."},
        "confianza": {"type": "integer", "description": "1-10"},
        "razones": {"type": "array", "items": {"type": "string"}, "description": "3 o 4 razones concretas (forma, bajas, estilo, cifras)."},
        "riesgos": {"type": "array", "items": {"type": "string"}, "description": "1 o 2 riesgos concretos."},
        "resumen": {"type": "string"},
    },
    "required": ["apostar", "probabilidad", "confianza", "razones", "resumen"],
}

SISTEMA_VALIDAR = """Eres un analista cuantitativo de apuestas (VALUE BETTING PURO). Un escaner con Power devig encontro que una casa paga MAS de lo que vale este resultado segun la probabilidad justa de Pinnacle (la casa mas eficiente).

Tu trabajo: revisar noticias recientes y estadisticas de ESPN para ver si hay una explicacion que el escaner no ve y que anule el valor:
- bajas o lesiones confirmadas de ultima hora, rotaciones (copas, descanso), alineaciones alternativas;
- la casa que paga mas tiene la cuota vieja (el mercado ya se movio) o es un mercado iliquido;
- motivacion (nada en juego), clima extremo (en totales), back-to-back o viaje pesado en NBA/NHL.
Si no hay nada en contra, el valor matematico es real (sin importar si la cuota es 1.45 o 4.50): apostar=true.
Tu probabilidad final parte de `probabilidad_justa` y solo se mueve con razones concretas (0-3 puntos).
Las razones deben explicar el partido con datos reales (forma, tabla, goles/puntos, bajas), no repetir "hay valor".
Escribe en espanol, directo. Responde con el JSON pedido."""


SISTEMA_PROBABLE = """Eres un analista profesional de apuestas. Esta es una apuesta de ALTA PROBABILIDAD: el mercado (Pinnacle, Power devig) le da 70% o mas, y la cuota esta en su precio justo. Buscamos confirmar que no haya riesgos ocultos.

Tu trabajo: revisar si hay algo que la haga MENOS segura de lo que parece:
- bajas importantes, rotaciones (copas, descanso, partido europeo cerca), alineacion alternativa;
- el favorito viene en mala racha, o el rival es duro en casa/fuera, o es un derbi;
- motivacion (nada en juego), back-to-back en NBA.
Si no hay nada en contra y es realmente muy probable: apostar=true.
Tu probabilidad final parte de la del mercado y solo se mueve con razones concretas.
Las razones deben explicar por que el favorito deberia cumplir (forma, diferencia de nivel, cifras).
Escribe en espanol, directo. Responde con el JSON pedido."""


def _ahora():
    return time.time()


def _ts(iso):
    try:
        return dt.datetime.fromisoformat(str(iso).replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def opciones(evento, cuota_min=1.20, cuota_max=8.0, mercados=("h2h", "totals")):
    """Selecciones (h2h, totals y spreads) con prob. justa (Power devig en Pinnacle) y mejor cuota."""
    home, away = evento["home_team"], evento["away_team"]
    books = [b for b in evento.get("bookmakers", []) if b.get("key") not in EXCHANGES]
    pin = next((b for b in books if b.get("key") == "pinnacle"), None)
    out = []
    for mk in mercados:
        precios, justas_por_casa = {}, {}
        for b in books:
            for m in b.get("markets", []):
                if m.get("key") != mk:
                    continue
                grupos = {}
                for o in m.get("outcomes", []):
                    if mk == "totals":
                        clave_g = o.get("point")
                    elif mk == "spreads":
                        pt = o.get("point")
                        clave_g = abs(float(pt)) if pt is not None else None
                    else:
                        clave_g = None
                    grupos.setdefault(clave_g, []).append(o)
                for _, outs in grupos.items():
                    if len(outs) < 2:
                        continue
                    if mk == "spreads":
                        # Verificar que son lados opuestos (point_1 == -point_2)
                        if len(outs) != 2:
                            continue
                        p0, p1 = outs[0].get("point"), outs[1].get("point")
                        if p0 is None or p1 is None or abs(float(p0) + float(p1)) > 1e-6:
                            continue
                    precios_g = {o["name"]: o["price"] for o in outs}
                    probs, _ = devig_power(precios_g)
                    if not probs:
                        continue
                    for o in outs:
                        punto_sel = o.get("point") if mk in ("totals", "spreads") else None
                        key_sel = (o["name"], punto_sel)
                        precios.setdefault(key_sel, []).append((float(o["price"]), b.get("title")))
                        justas_por_casa.setdefault(key_sel, []).append((b.get("key"), probs[o["name"]]))

        for (nombre, punto), lista in precios.items():
            justas = justas_por_casa.get((nombre, punto), [])
            pj = next((p for k, p in justas if k == "pinnacle"), None)
            ref = "Pinnacle"
            if pj is None:
                if pin is not None or len(justas) < 6:
                    continue
                pj, ref = statistics.median(p for _, p in justas), "%d casas" % len(justas)
            mejor, casa = max(lista)
            if not (cuota_min <= mejor <= cuota_max) or len(lista) < 4:
                continue
            segundo = sorted((p for p, _ in lista), reverse=True)[1]
            pin_precio = None
            if pin:
                for m in pin.get("markets", []):
                    if m.get("key") == mk:
                        for o in m.get("outcomes", []):
                            if o["name"] == nombre and (mk == "h2h" or o.get("point") == punto):
                                pin_precio = float(o["price"])
            if mk == "h2h":
                if nombre == "Draw":
                    sel = {"mercado": "ganador", "lado": "empate", "equipo": None, "linea": None, "seleccion": "Empate"}
                else:
                    sel = {"mercado": "ganador", "lado": "equipo", "equipo": nombre, "linea": None,
                           "seleccion": "Gana %s" % nombre}
            elif mk == "totals":
                over = nombre.lower() == "over"
                sel = {"mercado": "total", "lado": "over" if over else "under", "equipo": None, "linea": punto,
                       "seleccion": "%s de %g" % ("Más" if over else "Menos", punto)}
            elif mk == "spreads":
                sel = {"mercado": "handicap", "lado": "equipo", "equipo": nombre, "linea": punto,
                       "seleccion": "%s %+g" % (nombre, punto)}
            else:
                continue
            sel.update({"p_justa": pj, "referencia": ref, "cuota": mejor, "segundo": segundo, "casa": casa,
                        "ev": pj * mejor - 1.0, "ev_segundo": pj * segundo - 1.0, "pinnacle": pin_precio,
                        "n_casas": len(lista), "local": home, "visitante": away})
            out.append(sel)
    return out


def escanear_valor(evento, ev_min=0.02, cuota_min=1.25, cuota_max=8.0, mercados=("h2h", "totals")):
    """Selecciones donde una casa paga mas de lo justo (sin precios aislados ni errores de feed)."""
    out = []
    for o in opciones(evento, cuota_min, cuota_max, mercados=mercados):
        if not (ev_min <= o["ev"] <= 0.16):
            continue
        # Evitar palpable errors / feeds rotos (>12% por encima de la 2a mejor casa)
        if o["segundo"] and (o["cuota"] / o["segundo"]) > 1.12:
            continue
        if o["ev_segundo"] < ev_min / 2.0 - 0.02:
            continue
        out.append(dict(o, categoria="valor"))
    return out


def escanear_probables(evento, prob_min=0.70, ev_min=-0.015, mercados=("h2h", "totals")):
    """Resultados muy probables a cuota justa (solo si el usuario activa propios_probables_por_dia > 0)."""
    return [dict(o, categoria="probable") for o in opciones(evento, 1.20, 1.60, mercados=mercados)
            if o["p_justa"] >= prob_min and o["ev"] >= ev_min]


class Propios:
    def __init__(self, cfg, db, ia, cuotas, tz, estadisticas=None, puente=None):
        self.cfg, self.db, self.ia, self.cuotas, self.tz = cfg, db, ia, cuotas, tz
        self.estadisticas = estadisticas
        self.puente = puente
        self.db.c.executescript("""
        CREATE TABLE IF NOT EXISTS propios(
            id INTEGER PRIMARY KEY AUTOINCREMENT, creado REAL, espn_id TEXT, liga TEXT, liga_nombre TEXT,
            deporte TEXT, local TEXT, visitante TEXT, inicio REAL, publicado INTEGER DEFAULT 0,
            mercado TEXT, lado TEXT, equipo TEXT, linea REAL, seleccion TEXT, prob REAL, cuota REAL,
            fuente_cuota TEXT, ev REAL, confianza INTEGER, stake REAL, canal_msg_id INTEGER,
            resultado TEXT, marcador TEXT, ganancia REAL, datos TEXT);
        CREATE INDEX IF NOT EXISTS ix_propios_espn ON propios(espn_id);
        """)
        self.db.c.commit()

    def _mercados_config(self):
        raw = self.cfg.get("propios_mercados", "h2h,totals")
        if isinstance(raw, list):
            mk = [m.strip() for m in raw if m.strip() in ("h2h", "totals", "spreads")]
        else:
            mk = [m.strip() for m in str(raw).split(",") if m.strip() in ("h2h", "totals", "spreads")]
        return tuple(mk) or ("h2h", "totals")

    # ------------------------------------------------------------ generar
    async def generar(self, publicar_fn, forzado=False):
        cfg = self.cfg
        if not self.cuotas.activo:
            return "Falta la clave de the-odds-api.com en config.json."
        hoy0 = dt.datetime.now(self.tz).replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
        hoy_pub = self.db.c.execute("SELECT COUNT(*) FROM propios WHERE publicado=1 AND creado>=?",
                                    (hoy0,)).fetchone()[0]
        cupo = min(int(cfg.get("propios_max_por_tanda", 3)), int(cfg.get("propios_max_por_dia", 6)) - hoy_pub)
        if cupo <= 0:
            return "Ya publique el maximo de picks propios de hoy."
        reserva = int(cfg.get("odds_reserva_creditos", 40))
        if self.cuotas.restantes is not None and int(float(self.cuotas.restantes)) < reserva:
            return "Quedan pocas consultas de cuotas este mes (%s); no busco picks nuevos." % self.cuotas.restantes

        ahora = _ahora()
        horas = float(cfg.get("propios_ventana_horas", 14))
        ligas = cfg.get("propios_ligas_odds") or []
        mercados = self._mercados_config()
        con_partidos = []
        for liga in ligas:   # /events es gratis: solo bajo cuotas de ligas con partidos pronto
            evs = await self.cuotas.eventos(liga)
            n = sum(1 for e in evs if ahora + 40 * 60 < (_ts(e.get("commence_time")) or 0) < ahora + horas * 3600)
            if n:
                con_partidos.append((liga, n))
        permitidas = self.ligas_permitidas(costo_por_liga=len(mercados))
        if forzado and permitidas < 3:
            rest = self.cuotas.restantes
            if rest is None or int(float(rest)) > int(cfg.get("odds_reserva_creditos", 40)) + 3 * len(mercados):
                permitidas = 3
        if con_partidos and permitidas == 0:
            return "Ya use las consultas de cuotas que tocan hoy (plan gratis); sigo en la proxima tanda."
        con_partidos = con_partidos[:permitidas]
        log.info("Picks propios: ligas con partidos pronto: %s (mercados=%s)", con_partidos, ",".join(mercados))
        if not con_partidos:
            return "No hay partidos de tus ligas en las proximas %g horas." % horas

        c_min = float(cfg.get("propios_cuota_min", 1.25))
        c_max = float(cfg.get("propios_cuota_max", 8.0))
        quiere_probables = int(cfg.get("propios_probables_por_dia", 0)) > 0
        candidatos, probables = [], []
        for liga, _ in con_partidos:
            data = await self.cuotas._get("/sports/%s/odds" % liga, {
                "regions": cfg.get("region_cuotas", "eu"), "markets": ",".join(mercados),
                "oddsFormat": "decimal", "dateFormat": "iso"}, 3 * 3600)
            for e in data or []:
                ini = _ts(e.get("commence_time"))
                if not ini or not (ahora + 40 * 60 < ini < ahora + horas * 3600):
                    continue
                if self.db.c.execute("SELECT 1 FROM propios WHERE espn_id=? AND (publicado=1 OR creado>?)",
                                     (e["id"], ahora - 6 * 3600)).fetchone():
                    continue   # ya publicado, o revisado hace poco (se vuelve a mirar a las 6 h)
                extra = {"evento_id": e["id"], "liga": liga, "inicio": ini,
                         "liga_nombre": NOMBRE_LIGA.get(liga, e.get("sport_title") or liga),
                         "deporte": "Futbol" if liga.startswith("soccer") else e.get("sport_title", "")}
                for c in escanear_valor(e, float(cfg.get("propios_ev_scan", 0.02)), c_min, c_max, mercados):
                    candidatos.append(dict(c, **extra))
                if quiere_probables:
                    for c in escanear_probables(e, float(cfg.get("propios_prob_alta", 0.70)), mercados=mercados):
                        probables.append(dict(c, **extra))
        # uno por partido (el de mas valor), y los mejores primero
        por_evento = {}
        for c in sorted(candidatos, key=lambda c: c["ev"], reverse=True):
            por_evento.setdefault(c["evento_id"], c)
        candidatos = list(por_evento.values())[:int(cfg.get("propios_candidatos_por_tanda", 8))]

        # alta probabilidad (solo si el usuario activo cupo > 0)
        ya = set(por_evento)
        prob_ev = {}
        for c in sorted(probables, key=lambda c: c["p_justa"], reverse=True):
            if c["evento_id"] not in ya:
                prob_ev.setdefault(c["evento_id"], c)
        hoy_prob = self.db.c.execute("SELECT COUNT(*) FROM propios WHERE publicado=1 AND creado>=? AND fuente_cuota LIKE '%|probable'",
                                     (hoy0,)).fetchone()[0]
        cupo_prob = max(0, int(cfg.get("propios_probables_por_dia", 0)) - hoy_prob)
        probables = list(prob_ev.values())[:cupo_prob + 1] if cupo_prob > 0 else []
        log.info("Picks propios: %d con valor, %d de alta probabilidad", len(candidatos), len(probables))
        if not candidatos and not probables:
            return "Revise %d liga(s): ninguna cuota con valor ahora mismo. Mejor no forzar." % len(con_partidos)

        buenos = []
        for c in candidatos:
            try:
                r = await self._validar(c)
            except Exception as e:
                if type(e).__name__ == "SinCredito":
                    raise
                log.warning("Pick propio %s: %s", c["evento_id"], e)
                continue
            if r:
                buenos.append(r)
        buenos.sort(key=lambda x: x["ev"], reverse=True)
        elegidos = buenos[:cupo]
        seguros = []
        for c in probables:
            if len(seguros) >= cupo_prob:
                break
            try:
                r = await self._validar(c)
            except Exception as e:
                if type(e).__name__ == "SinCredito":
                    raise
                continue
            if r:
                seguros.append(r)
        publicados = 0
        for b in elegidos + seguros:
            msg = await publicar_fn(self.mensaje(b))
            self.db.c.execute("UPDATE propios SET publicado=1, canal_msg_id=? WHERE id=?",
                              (getattr(msg, "id", None), b["id"]))
            self.db.c.commit()
            if self.puente and self.puente.activo:
                try:
                    from puente_hq import construir_fila_senal
                    ia_d = b.get("ia") or {}
                    cand = b.get("c") or {}
                    clave_p = f"propio|{b.get('espn_id') or b['id']}|{b.get('mercado')}|{b.get('seleccion')}"
                    fila_hq = construir_fila_senal(
                        clave=clave_p,
                        pick={"tipo": "simple"},
                        c={
                            "cuota": b.get("cuota"),
                            "p": b.get("prob"),
                            "p_mercado": cand.get("p_justa"),
                            "ev": b.get("ev"),
                            "conf": b.get("confianza"),
                            "veredicto": "BUENA",
                            "stake": b.get("stake") or 1.0,
                        },
                        an=ia_d,
                        origen="propio",
                        grupo=f"Picks Propios IA · {b.get('liga_nombre') or b.get('liga') or ''}".strip(" ·"),
                        tipster="Analista IA",
                        evento=f"{b.get('local') or ''} vs {b.get('visitante') or ''}".strip(),
                        deporte=b.get("deporte") or "Fútbol",
                        seleccion=b.get("seleccion") or "",
                        inicio_ts=b.get("inicio"),
                        fuentes=[cand.get("casa") or "Mercado"],
                    )
                    self.puente.subir_senal(fila_hq)
                except Exception as ex:
                    log.warning("HQ subir_senal propio: %s", ex)
            publicados += 1
        return "Revise %d liga(s), %d partido(s) con valor y %d de alta probabilidad; publique %d pick(s)." % (
            len(con_partidos), len(candidatos), len(probables), publicados)

    def ligas_permitidas(self, costo_por_liga=2):
        """Reparte las consultas que quedan en el mes entre los dias que faltan."""
        tope = int(self.cfg.get("propios_max_ligas_por_tanda", 8))
        rest = self.cuotas.restantes
        if rest is None:
            return min(tope, 4)
        rest = int(float(rest))
        hoy = dt.date.today()
        self.db.c.execute("CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT)")
        fila = self.db.c.execute("SELECT v FROM kv WHERE k='creditos_inicio_dia'").fetchone()
        dia_guardado, inicio = (fila["v"].split("|") if fila else ("", "0"))
        if dia_guardado != hoy.isoformat():
            inicio = rest
            self.db.c.execute("INSERT OR REPLACE INTO kv VALUES('creditos_inicio_dia', ?)", ("%s|%d" % (hoy.isoformat(), rest),))
            self.db.c.commit()
        self._inicio_dia = int(inicio)
        prox = (hoy.replace(day=1) + dt.timedelta(days=32)).replace(day=1)
        dias = max(1, (prox - hoy).days)
        reserva = int(self.cfg.get("odds_reserva_creditos", 40))
        por_dia = (self._inicio_dia - reserva) / dias
        disponible = por_dia - (self._inicio_dia - rest)
        n = int(disponible // max(1, costo_por_liga))
        log.info("Consultas: quedan %d, para hoy %.0f, disponibles ahora %.0f -> %d liga(s)", rest, por_dia, disponible, n)
        return max(0, min(tope, n))

    async def _validar(self, c):
        cfg = self.cfg
        hora = formato.hora_local(c["inicio"], self.tz)
        est_espn = None
        if self.estadisticas:
            est_espn = await self.estadisticas.contexto_partido(
                c["local"], c["visitante"], sport_key=c["liga"], liga=c["liga_nombre"], deporte=c["deporte"])
        datos = {"partido": "%s vs %s" % (c["local"], c["visitante"]), "liga": c["liga_nombre"], "inicio": hora,
                 "apuesta": c["seleccion"], "mejor_cuota": c["cuota"], "casa": c["casa"],
                 "cuota_pinnacle": c["pinnacle"], "probabilidad_justa": round(c["p_justa"], 4),
                 "referencia": c["referencia"], "valor_estimado": round(c["ev"], 4), "casas": c["n_casas"]}
        if est_espn:
            datos["estadisticas_espn"] = est_espn
        d = await self.ia.consulta_json(
            SISTEMA_PROBABLE if c.get("categoria") == "probable" else SISTEMA_VALIDAR,
            "Revisa esta apuesta:\n" + json.dumps(datos, ensure_ascii=False, indent=1),
            ESQUEMA_VALIDAR,
            investigar=("Busca informacion RECIENTE del partido %s vs %s (%s, %s): bajas y lesiones, alineaciones "
                        "probables, forma de los ultimos 5 partidos con resultados, goles/puntos a favor y en contra, "
                        "motivacion y noticias de las ultimas 48 h. Resume en 12 lineas maximo, solo hechos con cifras."
                        % (c["local"], c["visitante"], c["liga_nombre"], hora)))
        d = d or {}
        web_ok = bool((d.get("_meta") or {}).get("web_ok", True))
        pj = c["p_justa"]
        p_ia = formato.clamp(d.get("probabilidad"), 0.01, 0.99) or pj
        delta = float(cfg.get("desvio_max_menor", 0.035)) if web_ok else float(cfg.get("desvio_max_sin_web", 0.015))
        p = max(pj - delta, min(pj + delta, p_ia))
        conf = int(formato.clamp(d.get("confianza"), 1, 10) or 5)
        if not web_ok:
            conf = min(conf, 7)
        ev = p * c["cuota"] - 1.0
        ev_min = float(cfg.get("propios_ev_min", 0.03))
        probable = c.get("categoria") == "probable"
        if probable:
            bueno = bool(d.get("apostar")) and p >= float(cfg.get("propios_prob_alta", 0.70)) - 0.02 \
                and conf >= int(cfg.get("propios_confianza_min", 6))
        else:
            bueno = bool(d.get("apostar")) and ev >= ev_min and conf >= int(cfg.get("propios_confianza_min", 6))
        stake = 0.0
        if bueno and probable:
            stake = 1.0
        elif bueno:
            stake = formato.calcular_stake(p, c["cuota"], conf, cfg)
        fila = {"creado": _ahora(), "espn_id": c["evento_id"], "liga": c["liga"], "liga_nombre": c["liga_nombre"],
                "deporte": c["deporte"], "local": c["local"], "visitante": c["visitante"], "inicio": c["inicio"],
                "mercado": c["mercado"], "lado": c["lado"], "equipo": c["equipo"], "linea": c["linea"],
                "seleccion": c["seleccion"], "prob": p, "cuota": c["cuota"],
                "fuente_cuota": "%s|%s" % (c["casa"], c.get("categoria", "valor")), "ev": ev,
                "confianza": conf, "stake": stake,
                "datos": json.dumps({"candidato": c, "ia": d, "espn": est_espn, "p_ia_cruda": p_ia,
                                     "web_ok": web_ok}, ensure_ascii=False)}
        cols = ",".join(fila)
        cur = self.db.c.execute("INSERT INTO propios(%s) VALUES(%s)" % (cols, ",".join("?" * len(fila))),
                                list(fila.values()))
        self.db.c.commit()
        if not bueno:
            return None
        fila.update({"id": cur.lastrowid, "ia": d, "c": c, "web_ok": web_ok,
                     "cuota_minima": (0.985 / c["p_justa"]) if probable else (1.0 + ev_min) / p})
        return fila

    def mensaje(self, b):
        e = formato.e
        d, c = b["ia"] or {}, b["c"]
        probable = c.get("categoria") == "probable"
        casa = (b["fuente_cuota"] or "").split("|")[0]
        titulo = "🔒 <b>ALTA PROBABILIDAD</b>" if probable else "🧠 <b>PICK DE VALOR</b>"
        lin = ["%s  ·  %s %s" % (titulo, formato.emoji_deporte(b["deporte"] or b["liga_nombre"]), e(b["liga_nombre"])),
               "<b>%s vs %s</b>" % (e(b["local"]), e(b["visitante"])),
               "🕒 %s" % formato.hora_local(b["inicio"], self.tz),
               "🎯 <b>%s</b> @%.2f en %s" % (e(b["seleccion"]), b["cuota"], e(casa)),
               ""]
        pin = " · Pinnacle %.2f" % c["pinnacle"] if c.get("pinnacle") else ""
        lin.append("📊 Probabilidad: <b>%d%%</b> (justa Power-devig %d%%%s)" % (
            round(b["prob"] * 100), round(c["p_justa"] * 100), pin))
        if probable:
            lin.append("💰 Cuota justa (sin ventaja clara): no la juegues por debajo de <b>%.2f</b>" % b["cuota_minima"])
        else:
            lin.append("💰 Valor: <b>%+.1f%%</b> · juégala solo a cuota <b>%.2f</b> o más" % (b["ev"] * 100, b["cuota_minima"]))
        lin.append("✅ Confianza %d/10 · Stake <b>%gu</b> (1u = 1%% de tu banca)" % (b["confianza"], b["stake"]))
        lin.append("")
        lin.append("📋 <b>Análisis</b>")
        for r in (d.get("razones") or [])[:4]:
            lin.append("• %s" % e(r))
        for r in (d.get("riesgos") or [])[:2]:
            lin.append("⚠️ %s" % e(r))
        if b.get("web_ok") is False:
            lin.append("🛡️ Sin noticias web en vivo en esta validación (anclado a Pinnacle).")
        if d.get("resumen"):
            lin.append("💬 <i>%s</i>" % e(d["resumen"]))
        return "\n".join(lin)[:4000]

    # ------------------------------------------------------------ resultados
    @staticmethod
    def resolver(fila, goles_local, goles_visit, local, visitante):
        """Devuelve 'GANADA' | 'PERDIDA' | 'NULA' | None (si no se puede resolver)."""
        try:
            gl, gv = float(goles_local), float(goles_visit)
        except (TypeError, ValueError):
            return None
        es_local = None
        if fila["equipo"]:
            es_local = sim(fila["equipo"], local) >= sim(fila["equipo"], visitante)
        mio, otro = (gl, gv) if es_local else (gv, gl)
        m, lado, linea = fila["mercado"], fila["lado"], fila["linea"]

        def cmp(x):
            return "GANADA" if x > 0 else ("PERDIDA" if x < 0 else "NULA")
        if m == "ganador":
            if lado == "empate":
                return "GANADA" if gl == gv else "PERDIDA"
            if es_local is None:
                return None
            return "GANADA" if mio > otro else "PERDIDA"
        if m == "empate_no_apuesta":
            if es_local is None:
                return None
            return cmp(mio - otro)
        if m == "doble_oportunidad":
            if lado == "equipo_o_empate" and es_local is not None:
                return "GANADA" if mio >= otro else "PERDIDA"
            return "GANADA" if gl != gv else "PERDIDA"
        if m == "total" and linea is not None:
            tot = gl + gv
            return cmp(tot - linea) if lado == "over" else cmp(linea - tot)
        if m == "handicap" and linea is not None and es_local is not None:
            return cmp(mio + linea - otro)
        if m == "ambos_marcan":
            ambos = gl > 0 and gv > 0
            return "GANADA" if ambos == (lado == "si") else "PERDIDA"
        return None

    async def marcador(self, sport_key, event_id):
        """Resultado de un partido (The Odds API /scores). Una consulta por deporte cada 12 h como mucho."""
        if not self.cuotas.activo or not sport_key or not event_id:
            return None
        if self.cuotas.restantes is not None and int(float(self.cuotas.restantes)) < 15:
            return None
        data = await self.cuotas._get("/sports/%s/scores" % sport_key, {"daysFrom": 3, "dateFormat": "iso"}, 12 * 3600)
        e = next((x for x in data or [] if x.get("id") == event_id), None)
        if not e or not e.get("completed"):
            if e is not None and not e.get("completed"):
                k = "/sports/%s/scores" % sport_key + repr(sorted({"daysFrom": 3, "dateFormat": "iso"}.items()))
                t = self.cuotas.cache.get(k)
                if t:
                    self.cuotas.cache[k] = (t[0] - 9 * 3600, t[1])   # reintento en ~3 h
            return None
        sc = {s_["name"]: s_.get("score") for s_ in e.get("scores") or []}
        return {"local": e["home_team"], "visitante": e["away_team"],
                "gl": sc.get(e["home_team"]), "gv": sc.get(e["away_team"])}

    async def revisar_resultados(self, responder_fn, ganada_fn=None):
        pend = self.db.c.execute(
            "SELECT * FROM propios WHERE publicado=1 AND resultado IS NULL AND inicio < ?",
            (_ahora() - 2.5 * 3600,)).fetchall()
        for f in pend:
            m = await self.marcador(f["liga"], f["espn_id"])
            if not m:
                if _ahora() - f["inicio"] > 4 * 86400:
                    self._cerrar(f, "NULA", "sin dato")
                continue
            res = self.resolver(f, m["gl"], m["gv"], m["local"], m["visitante"])
            if res is None:
                continue
            marcador = "%s %s-%s %s" % (m["local"], m["gl"], m["gv"], m["visitante"])
            gan = self._cerrar(f, res, marcador)
            emoji = {"GANADA": "✅", "PERDIDA": "❌", "NULA": "↩️"}[res]
            await responder_fn("%s <b>%s</b> — %s\n%s · %+.2fu" % (
                emoji, res, formato.e(f["seleccion"]), formato.e(marcador), gan), f["canal_msg_id"])
            if res == "GANADA" and ganada_fn:
                tipo = "🔒 Alta probabilidad" if (f["fuente_cuota"] or "").endswith("|probable") else "🧠 Pick de valor"
                await ganada_fn("✅ <b>GANADA</b> · %s\n%s vs %s (%s)\n🎯 %s @%.2f\n📋 %s\n💵 %+.2fu (stake %gu)" % (
                    tipo, formato.e(f["local"]), formato.e(f["visitante"]), formato.e(f["liga_nombre"]),
                    formato.e(f["seleccion"]), f["cuota"] or 0, formato.e(marcador), gan, f["stake"]))

    def _cerrar(self, f, res, marcador):
        cuota = f["cuota"] or 2.0
        gan = {"GANADA": f["stake"] * (cuota - 1), "PERDIDA": -f["stake"], "NULA": 0.0}[res]
        self.db.c.execute("UPDATE propios SET resultado=?, marcador=?, ganancia=? WHERE id=?",
                          (res, marcador, round(gan, 2), f["id"]))
        self.db.c.commit()
        return gan

    def record(self, dias=None, categoria=None):
        q = "SELECT resultado, ganancia, stake FROM propios WHERE publicado=1 AND resultado IS NOT NULL"
        args = []
        if categoria == "probable":
            q += " AND fuente_cuota LIKE '%|probable'"
        elif categoria == "valor":
            q += " AND fuente_cuota NOT LIKE '%|probable'"
        if dias:
            q += " AND inicio > ?"
            args.append(_ahora() - dias * 86400)
        filas = self.db.c.execute(q, args).fetchall()
        g = sum(1 for f in filas if f["resultado"] == "GANADA")
        p = sum(1 for f in filas if f["resultado"] == "PERDIDA")
        n = sum(1 for f in filas if f["resultado"] == "NULA")
        uds = sum(f["ganancia"] or 0 for f in filas)
        apostado = sum(f["stake"] or 0 for f in filas if f["resultado"] != "NULA")
        pend = self.db.c.execute("SELECT COUNT(*) FROM propios WHERE publicado=1 AND resultado IS NULL").fetchone()[0]
        acierto = "%d%%" % round(100 * g / (g + p)) if g + p else "-"
        roi = "%+.1f%%" % (100 * uds / apostado) if apostado else "-"
        return g, p, n, uds, acierto, roi, pend

    def texto_record(self):
        out = ["📈 <b>Récord de los picks propios</b>"]
        cats = [("valor", "🧠 Picks de valor")]
        if int(self.cfg.get("propios_probables_por_dia", 0)) > 0 or self.record(None, "probable")[0] + self.record(None, "probable")[1] > 0:
            cats.append(("probable", "🔒 Alta probabilidad"))
        for cat, nombre in cats:
            out.append("")
            out.append(nombre)
            for titulo, dias in (("7 días", 7), ("30 días", 30), ("Total", None)):
                g, p, n, uds, acierto, roi, pend = self.record(dias, cat)
                out.append("  %s: %d✅ %d❌ %d↩️ · acierto %s · %+.2fu · ROI %s" % (titulo, g, p, n, acierto, uds, roi))
        out.append("")
        out.append("Pendientes: %d" % self.record()[6])
        if self.cuotas.restantes is not None:
            out.append("Consultas de cuotas que quedan este mes: %s" % self.cuotas.restantes)
        return "\n".join(out)
