# -*- coding: utf-8 -*-
"""
Cuotas reales de las casas de apuestas (The Odds API, v4) y probabilidad "justa"
(sin el margen de la casa) usando Power devig (reduce el sesgo favorito-underdog).
Si hay Pinnacle se usa como referencia: es la casa mas eficiente del mercado.
Si no, la mediana de todas las casas.
"""
import difflib
import logging
import re
import statistics
import time
import unicodedata

import httpx

log = logging.getLogger("analista")
BASE = "https://api.the-odds-api.com/v4"
_RELLENO = {"fc", "cf", "cd", "sc", "ac", "afc", "club", "de", "la", "el", "the", "ca", "sd", "ud", "fk", "sk"}
EXCHANGES = {"betfair_ex_eu", "betfair_ex_uk", "betfair_ex_au", "matchbook", "smarkets"}


def norm(s):
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return " ".join(t for t in s.split() if t not in _RELLENO)


def sim(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    if len(min(a, b, key=len)) >= 4 and (a in b or b in a):
        return 0.95
    return difflib.SequenceMatcher(None, a, b).ratio()


def devig_power(precios):
    """
    Quita el margen de la casa con el metodo Power: encuentra k tal que sum((1/o_i)^k) = 1.
    Mucho mas preciso que la normalizacion lineal en favoritos fuertes y underdogs largos.
    Recibe dict {nombre: cuota_decimal} y devuelve ({nombre: prob_justa}, margen).
    """
    inv = {}
    for k, o in precios.items():
        try:
            v = float(o)
        except (TypeError, ValueError):
            return None, 0.0
        if v <= 1.0:
            return None, 0.0
        inv[k] = 1.0 / v
    tot = sum(inv.values())
    if tot <= 0:
        return None, 0.0
    margen = tot - 1.0
    # Si no hay overround positivo (o es diminuto), normalizacion directa
    if tot <= 1.0001:
        return {k: v / tot for k, v in inv.items()}, margen
    # Biseccion para f(exp) = sum(inv_i ** exp) - 1 = 0 en [1.0, hi]
    lo, hi = 1.0, 2.0
    while sum(v ** hi for v in inv.values()) > 1.0 and hi < 64.0:
        hi *= 2.0
    if sum(v ** hi for v in inv.values()) > 1.0:
        return {k: v / tot for k, v in inv.items()}, margen
    for _ in range(45):
        mid = (lo + hi) / 2.0
        s = sum(v ** mid for v in inv.values())
        if s > 1.0:
            lo = mid
        else:
            hi = mid
    k_opt = (lo + hi) / 2.0
    probs = {k: v ** k_opt for k, v in inv.items()}
    s_final = sum(probs.values())
    return {k: v / s_final for k, v in probs.items()}, margen


def emparejar(eventos, local, visitante):
    """Busca el partido entre los eventos de un deporte. Devuelve (evento, invertido) o (None, False)."""
    mejor, mejor_s, inv = None, 0.0, False
    for e in eventos or []:
        h, a = e.get("home_team", ""), e.get("away_team", "")
        if local and visitante:
            s1 = (sim(local, h) + sim(visitante, a)) / 2
            s2 = (sim(local, a) + sim(visitante, h)) / 2
            s, i = (s1, False) if s1 >= s2 else (s2, True)
            umbral = 0.70
        else:
            t = local or visitante
            if not t:
                continue
            s, i = max(sim(t, h), sim(t, a)), False
            umbral = 0.82
        if s < umbral:
            continue
        # empate en parecido: el partido mas cercano en el tiempo
        if s > mejor_s + 0.01 or (abs(s - mejor_s) <= 0.01 and mejor is not None
                                  and e.get("commence_time", "") < mejor.get("commence_time", "")):
            mejor, mejor_s, inv = e, s, i
    return mejor, inv


def _equipo_api(evento, equipo):
    """Devuelve home_team o away_team segun a cual se parezca el equipo elegido."""
    h, a = evento["home_team"], evento["away_team"]
    return h if sim(equipo, h) >= sim(equipo, a) else a


def prob_justa(evento, mercado, lado, equipo, linea, mercado_pick=None):
    """
    Calcula, para la seleccion, la probabilidad sin margen (Power devig) en cada casa.
    mercado: h2h | spreads | totals | btts
    lado: equipo | empate | equipo_o_empate | cualquiera_gana | over | under | si | no
    mercado_pick: opcional, permite derivar 'empate_no_apuesta' (DNB) directo desde h2h.
    """
    home, away = evento["home_team"], evento["away_team"]
    elegido = _equipo_api(evento, equipo) if equipo else None
    otro = (away if elegido == home else home) if elegido else None
    es_dnb = (mercado_pick == "empate_no_apuesta") and mercado == "h2h" and bool(elegido)

    filas = []
    for b in evento.get("bookmakers", []):
        if b.get("key") in EXCHANGES:
            continue
        for m in b.get("markets", []):
            if m.get("key") != mercado:
                continue
            outs = m.get("outcomes", [])
            objetivo, precio = [], None
            if mercado == "totals":
                if linea is None or lado not in ("over", "under"):
                    continue
                grupo = [o for o in outs if o.get("point") is not None and abs(o["point"] - linea) < 1e-6]
                objetivo = ["Over" if lado == "over" else "Under"]
            elif mercado == "spreads":
                if linea is None or not elegido:
                    continue
                grupo = [o for o in outs if o.get("point") is not None and (
                    (o["name"] == elegido and abs(o["point"] - linea) < 1e-6) or
                    (o["name"] == otro and abs(o["point"] + linea) < 1e-6))]
                objetivo = [elegido]
            elif mercado == "btts":
                if lado not in ("si", "no"):
                    continue
                grupo = outs
                objetivo = ["Yes" if lado == "si" else "No"]
            elif mercado == "h2h":
                grupo = outs
                if es_dnb:
                    objetivo = [elegido]
                elif lado == "equipo" and elegido:
                    objetivo = [elegido]
                elif lado == "empate":
                    objetivo = ["Draw"]
                elif lado == "equipo_o_empate" and elegido:
                    objetivo = [elegido, "Draw"]
                elif lado == "cualquiera_gana":
                    objetivo = [home, away]
                else:
                    continue
            else:
                continue
            if len(grupo) < 2:
                continue
            precios_g = {o["name"]: o["price"] for o in grupo}
            probs, margen = devig_power(precios_g)
            if not probs or any(n not in probs for n in objetivo):
                continue

            p_push = 0.0
            if es_dnb and "Draw" in probs and otro in probs:
                p_draw = probs["Draw"]
                denom = probs[elegido] + probs[otro]
                if denom <= 0:
                    continue
                p = probs[elegido] / denom
                p_push = p_draw
                # cuota sintetica de DNB no se ofrece directo en h2h
                precio = None
            else:
                p = sum(probs[n] for n in objetivo)
                if len(objetivo) == 1:
                    precio = float(precios_g[objetivo[0]])

            filas.append({
                "casa": b.get("key"),
                "titulo": b.get("title"),
                "p": p,
                "p_push": p_push,
                "precio": precio,
                "margen": margen,
            })
    if not filas:
        return None
    pin = [f for f in filas if f["casa"] == "pinnacle"]
    p_cons = statistics.median(f["p"] for f in filas)
    p_justa_val = pin[0]["p"] if pin else p_cons
    p_push_val = pin[0]["p_push"] if pin else statistics.median(f["p_push"] for f in filas)
    con_precio = [f for f in filas if f["precio"]]
    mejor = max(con_precio, key=lambda f: f["precio"]) if con_precio else None
    precios_validos = [f["precio"] for f in con_precio]
    mediana_cuota = round(statistics.median(precios_validos), 3) if precios_validos else None
    pinnacle_cuota = round(pin[0]["precio"], 3) if (pin and pin[0]["precio"]) else None
    segundo_cuota = (round(sorted(precios_validos, reverse=True)[1], 3)
                     if len(precios_validos) >= 2 else None)

    res = {
        "p_justa": round(p_justa_val, 4),
        "p_consenso": round(p_cons, 4),
        "referencia": "Pinnacle" if pin else "%d casas" % len(filas),
        "n_casas": len(filas),
        "mejor_cuota": mejor["precio"] if mejor else None,
        "mejor_casa": mejor["titulo"] if mejor else None,
        "mediana_cuota": mediana_cuota,
        "segundo_cuota": segundo_cuota,
        "pinnacle_cuota": pinnacle_cuota,
        "margen_medio": round(statistics.mean(f["margen"] for f in filas), 4),
        "devig": "power",
    }
    if p_push_val > 0:
        res["p_push"] = round(p_push_val, 4)
    if pin:
        res["diferencia_pin_consenso"] = round(pin[0]["p"] - p_cons, 4)
    return res


class Cuotas:
    def __init__(self, api_key, region="eu"):
        self.key = (api_key or "").strip()
        self.region = region or "eu"
        self.cache = {}
        self.restantes = None
        self.reserva_grupos = 150
        self.http = httpx.AsyncClient(timeout=20)

    @property
    def activo(self):
        return bool(self.key)

    async def _get(self, path, params, ttl):
        k = path + repr(sorted(params.items()))
        hit = self.cache.get(k)
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
        try:
            r = await self.http.get(BASE + path, params=dict(params, apiKey=self.key))
        except Exception as e:
            log.warning("Odds API sin conexion: %s", e)
            return None
        self.restantes = r.headers.get("x-requests-remaining", self.restantes)
        if r.status_code != 200:
            log.warning("Odds API %s -> %s %s", path, r.status_code, r.text[:200])
            return None
        data = r.json()
        self.cache[k] = (time.time(), data)
        return data

    async def deportes(self):
        if not self.activo:
            return []
        d = await self._get("/sports", {}, 6 * 3600) or []
        return [x for x in d if x.get("active") and not x.get("has_outrights")]

    async def eventos(self, sport_key):
        return await self._get("/sports/%s/events" % sport_key, {"dateFormat": "iso"}, 1800) or []

    async def mercado_para(self, sel):
        """Datos de mercado para una seleccion extraida por la IA. Nunca lanza error."""
        try:
            return await self._mercado_para(sel)
        except Exception as e:
            log.exception("mercado_para: %s", e)
            return None

    async def _mercado_para(self, sel):
        if not self.activo or not sel.get("sport_key"):
            return None
        evs = await self.eventos(sel["sport_key"])
        ev, _ = emparejar(evs, sel.get("local"), sel.get("visitante"))
        if not ev:
            return {"evento_encontrado": False}
        base = {"evento_encontrado": True, "evento_id": ev["id"], "local": ev["home_team"],
                "visitante": ev["away_team"], "inicio_utc": ev.get("commence_time")}

        mercado_pick = sel.get("mercado")
        mercado = sel.get("mercado_api")
        # Derivar DNB desde h2h y permitir BTTS en futbol
        if mercado_pick == "empate_no_apuesta" and not mercado:
            mercado = "h2h"
        elif mercado_pick == "ambos_marcan" and sel["sport_key"].startswith("soccer"):
            mercado = "btts"

        if mercado not in ("h2h", "spreads", "totals", "btts"):
            return base
        if self.restantes is not None and int(float(self.restantes)) < self.reserva_grupos:
            return base   # ahorro consultas del plan gratis para los picks propios
        data = await self._get("/sports/%s/events/%s/odds" % (sel["sport_key"], ev["id"]),
                               {"regions": self.region, "markets": mercado,
                                "oddsFormat": "decimal", "dateFormat": "iso"}, 600)
        if not data:
            return base
        pj = prob_justa(data, mercado, sel.get("lado"), sel.get("equipo_elegido"), sel.get("linea"),
                        mercado_pick=mercado_pick)
        if pj:
            base.update(pj)
        return base
