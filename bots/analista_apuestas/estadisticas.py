# -*- coding: utf-8 -*-
"""
Estadisticas deportivas gratuitas y estructuradas desde los endpoints publicos de ESPN
(sin API key). Complementa a Pinnacle y a la busqueda web con datos objetivos:
estado real del partido (pre / en juego / finalizado), forma reciente, record local/visitante,
posicion en tabla y promedios de goles/puntos. Nunca lanza error.
"""
import datetime as dt
import logging
import time

import httpx

from cuotas import norm, sim

log = logging.getLogger("analista")
BASE = "https://site.api.espn.com/apis/site/v2/sports"

# sport_key (The Odds API) -> (deporte_espn, liga_espn)
MAPA_SPORT_KEY = {
    "soccer_uefa_champs_league": ("soccer", "uefa.champions"),
    "soccer_uefa_europa_league": ("soccer", "uefa.europa"),
    "soccer_uefa_europa_conference_league": ("soccer", "uefa.europa.conf"),
    "soccer_epl": ("soccer", "eng.1"),
    "soccer_efl_champ": ("soccer", "eng.2"),
    "soccer_spain_la_liga": ("soccer", "esp.1"),
    "soccer_spain_segunda_division": ("soccer", "esp.2"),
    "soccer_italy_serie_a": ("soccer", "ita.1"),
    "soccer_italy_serie_b": ("soccer", "ita.2"),
    "soccer_germany_bundesliga": ("soccer", "ger.1"),
    "soccer_germany_bundesliga2": ("soccer", "ger.2"),
    "soccer_france_ligue_one": ("soccer", "fra.1"),
    "soccer_france_ligue_two": ("soccer", "fra.2"),
    "soccer_mexico_ligamx": ("soccer", "mex.1"),
    "soccer_portugal_primeira_liga": ("soccer", "por.1"),
    "soccer_netherlands_eredivisie": ("soccer", "ned.1"),
    "soccer_belgium_first_div": ("soccer", "bel.1"),
    "soccer_turkey_super_league": ("soccer", "tur.1"),
    "soccer_argentina_primera_division": ("soccer", "arg.1"),
    "soccer_brazil_campeonato": ("soccer", "bra.1"),
    "soccer_usa_mls": ("soccer", "usa.1"),
    "soccer_conmebol_copa_libertadores": ("soccer", "conmebol.libertadores"),
    "soccer_conmebol_copa_sudamericana": ("soccer", "conmebol.sudamericana"),
    "basketball_nba": ("basketball", "nba"),
    "basketball_wnba": ("basketball", "wnba"),
    "icehockey_nhl": ("hockey", "nhl"),
    "americanfootball_nfl": ("football", "nfl"),
    "baseball_mlb": ("baseball", "mlb"),
}

# Fallback por texto de liga/deporte cuando no vino sport_key
MAPA_NOMBRE = [
    ("champions league", ("soccer", "uefa.champions")),
    ("europa league", ("soccer", "uefa.europa")),
    ("premier league", ("soccer", "eng.1")),
    ("championship", ("soccer", "eng.2")),
    ("laliga 2", ("soccer", "esp.2")),
    ("segunda division", ("soccer", "esp.2")),
    ("la liga", ("soccer", "esp.1")),
    ("laliga", ("soccer", "esp.1")),
    ("serie b", ("soccer", "ita.2")),
    ("serie a", ("soccer", "ita.1")),
    ("bundesliga 2", ("soccer", "ger.2")),
    ("bundesliga", ("soccer", "ger.1")),
    ("ligue 2", ("soccer", "fra.2")),
    ("ligue 1", ("soccer", "fra.1")),
    ("liga mx", ("soccer", "mex.1")),
    ("eredivisie", ("soccer", "ned.1")),
    ("primeira liga", ("soccer", "por.1")),
    ("superlig", ("soccer", "tur.1")),
    ("libertadores", ("soccer", "conmebol.libertadores")),
    ("sudamericana", ("soccer", "conmebol.sudamericana")),
    ("brasileirao", ("soccer", "bra.1")),
    ("mls", ("soccer", "usa.1")),
    ("nba", ("basketball", "nba")),
    ("nhl", ("hockey", "nhl")),
    ("nfl", ("football", "nfl")),
    ("mlb", ("baseball", "mlb")),
]


def ruta_espn(sport_key=None, liga=None, deporte=None):
    if sport_key and sport_key in MAPA_SPORT_KEY:
        return MAPA_SPORT_KEY[sport_key]
    txt = norm("%s %s" % (liga or "", deporte or ""))
    for clave, par in MAPA_NOMBRE:
        if clave in txt:
            return par
    return None


def _extraer_standings(data):
    """Convierte la respuesta /standings de ESPN en un mapa nombre_norm -> resumen de tabla."""
    tabla = {}

    def recorrer(nodo):
        if isinstance(nodo, dict):
            entries = (nodo.get("standings") or {}).get("entries") or []
            for e in entries:
                team = e.get("team") or {}
                nombre = team.get("displayName") or team.get("name") or ""
                if not nombre:
                    continue
                stats = {}
                for st in e.get("stats") or []:
                    k = st.get("name") or st.get("abbreviation")
                    if k:
                        stats[k] = st.get("displayValue") if st.get("displayValue") is not None else st.get("value")
                resumen = {}
                for campo_out, claves in (
                    ("posicion", ("rank", "playoffSeed")),
                    ("puntos", ("points",)),
                    ("pj", ("gamesPlayed",)),
                    ("record", ("overall", "summary")),
                    ("casa", ("Home", "home")),
                    ("fuera", ("Road", "Away", "away")),
                    ("gf", ("pointsFor", "goalsFor")),
                    ("gc", ("pointsAgainst", "goalsAgainst")),
                    ("dif", ("pointDifferential", "goalDifference")),
                    ("racha", ("streak",)),
                    ("ultimos_10", ("Last Ten Games", "L10")),
                ):
                    for c in claves:
                        if c in stats and stats[c] not in (None, ""):
                            resumen[campo_out] = stats[c]
                            break
                if resumen:
                    tabla[nombre] = resumen
            for child in nodo.get("children") or []:
                recorrer(child)
        elif isinstance(nodo, list):
            for item in nodo:
                recorrer(item)

    recorrer(data or {})
    return tabla


def _buscar_en_tabla(tabla, equipo):
    if not tabla or not equipo:
        return None
    mejor, mejor_s = None, 0.0
    for nombre, datos in tabla.items():
        s = sim(equipo, nombre)
        if s > mejor_s:
            mejor, mejor_s = datos, s
    return mejor if mejor_s >= 0.72 else None


class Estadisticas:
    def __init__(self):
        self.http = httpx.AsyncClient(timeout=10, headers={"User-Agent": "Mozilla/5.0"})
        self.cache = {}

    async def _get(self, url, params, ttl):
        k = url + repr(sorted((params or {}).items()))
        hit = self.cache.get(k)
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
        try:
            r = await self.http.get(url, params=params)
            if r.status_code != 200:
                return None
            data = r.json()
            self.cache[k] = (time.time(), data)
            return data
        except Exception as e:
            log.debug("ESPN %s: %s", url, e)
            return None

    async def _scoreboard(self, sport, league):
        hoy = dt.datetime.now(dt.timezone.utc).date()
        rango = "%s-%s" % (hoy.strftime("%Y%m%d"), (hoy + dt.timedelta(days=2)).strftime("%Y%m%d"))
        data = await self._get("%s/%s/%s/scoreboard" % (BASE, sport, league), {"dates": rango}, 1800)
        return (data or {}).get("events") or []

    async def _standings(self, sport, league):
        url = "https://site.api.espn.com/apis/v2/sports/%s/%s/standings" % (sport, league)
        data = await self._get(url, {}, 3 * 3600)
        return _extraer_standings(data) if data else {}

    async def contexto_partido(self, local, visitante, sport_key=None, liga=None, deporte=None):
        """Devuelve estadisticas estructuradas del partido desde ESPN, o None si no se encuentra."""
        try:
            return await self._contexto_partido(local, visitante, sport_key, liga, deporte)
        except Exception as e:
            log.debug("estadisticas.contexto_partido: %s", e)
            return None

    async def _contexto_partido(self, local, visitante, sport_key, liga, deporte):
        if not (local or visitante):
            return None
        ruta = ruta_espn(sport_key, liga, deporte)
        if not ruta:
            return None
        sport, league = ruta
        eventos = await self._scoreboard(sport, league)
        tabla = await self._standings(sport, league)

        # Buscar partido en scoreboard
        mejor_ev, mejor_s = None, 0.0
        for ev in eventos:
            comps = (ev.get("competitions") or [{}])[0].get("competitors") or []
            if len(comps) < 2:
                continue
            home = next((c for c in comps if c.get("homeAway") == "home"), comps[0])
            away = next((c for c in comps if c.get("homeAway") == "away"), comps[1])
            hn = (home.get("team") or {}).get("displayName") or ""
            an = (away.get("team") or {}).get("displayName") or ""
            if local and visitante:
                s = max((sim(local, hn) + sim(visitante, an)) / 2,
                        (sim(local, an) + sim(visitante, hn)) / 2)
                umbral = 0.68
            else:
                t = local or visitante
                s = max(sim(t, hn), sim(t, an))
                umbral = 0.80
            if s >= umbral and s > mejor_s:
                mejor_ev, mejor_s = (ev, home, away), s

        out = {"fuente": "ESPN", "liga_espn": league}
        if mejor_ev:
            ev, home, away = mejor_ev
            comp = (ev.get("competitions") or [{}])[0]
            st_type = ((comp.get("status") or {}).get("type")) or {}
            out["estado"] = st_type.get("state")   # "pre" | "in" | "post"
            out["estado_texto"] = st_type.get("shortDetail") or st_type.get("description")
            out["inicio_utc"] = ev.get("date")
            venue = (comp.get("venue") or {}).get("fullName")
            if venue:
                out["estadio"] = venue

            def _info_equipo(c):
                t = c.get("team") or {}
                nombre = t.get("displayName") or t.get("name") or ""
                d = {"nombre": nombre}
                if c.get("form"):
                    d["forma_reciente"] = c["form"]
                recs = {r.get("name") or r.get("type"): r.get("summary")
                        for r in (c.get("records") or []) if r.get("summary")}
                if recs:
                    d["records"] = recs
                if st_type.get("state") in ("in", "post") and c.get("score") is not None:
                    d["marcador_actual"] = c["score"]
                tb = _buscar_en_tabla(tabla, nombre)
                if tb:
                    d["tabla"] = tb
                return d

            out["local"] = _info_equipo(home)
            out["visitante"] = _info_equipo(away)
            return out

        # Si no esta en la ventana de 2 dias del scoreboard, al menos dar tabla si existe
        tb_l = _buscar_en_tabla(tabla, local) if local else None
        tb_v = _buscar_en_tabla(tabla, visitante) if visitante else None
        if tb_l or tb_v:
            if tb_l:
                out["local"] = {"nombre": local, "tabla": tb_l}
            if tb_v:
                out["visitante"] = {"nombre": visitante, "tabla": tb_v}
            return out
        return None
