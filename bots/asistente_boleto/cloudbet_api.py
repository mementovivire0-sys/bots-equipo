# -*- coding: utf-8 -*-
"""
Cliente de solo lectura para Cloudbet Feed API v2 y Account API v1.

Usado por el Motor Híbrido Cloudbet (Opción 1):
  1. Lee saldo real y monedas habilitadas (/pub/v1/account/currencies).
  2. Encuentra el partido exacto por deporte, competición y equipos (/pub/v2/odds/...),
     construyendo la URL directa al partido en cloudbet.com (sin depender de buscadores web).
  3. Consulta en solo lectura si la selección solicitada está habilitada en la API o si
     permanece restringida por el Cloudbet API Rebuild (en cuyo caso abre directo en Chrome).

IMPORTANTE: Este módulo NO realiza apuestas ni llama a /pub/v4/bets/place/ (AVISOS A001 / A010).
"""
from __future__ import annotations

import logging
import os
import re
import time

import httpx

from emparejador import (
    elegir_opcion_mercado,
    mapear_deporte_cloudbet,
    puntaje_partido,
    separar_equipos,
)

log = logging.getLogger("asistente_boleto")

BASE_URL_CLOUDBET = "https://sports-api.cloudbet.com"

_ESTADOS_CERRADOS = {"RESULTED", "CANCELLED", "SETTLED", "CLOSED", "INTERRUPTED", "POSTPONED"}

_LIGAS_PRIORITARIAS = (
    "england-premier-league",
    "spain-laliga",
    "italy-serie-a",
    "germany-bundesliga",
    "france-ligue-1",
    "uefa-champions-league",
    "uefa-europa-league",
    "uefa-conference-league",
    "england-championship",
    "portugal-primeira-liga",
    "netherlands-eredivisie",
    "brazil-serie-a",
    "argentina-liga-profesional",
    "usa-mls",
    "mexico-liga-mx",
    "nba",
    "euroleague",
)


def construir_url_evento_cloudbet(
    sport_key: str,
    comp_key: str,
    event_id: str | int,
    idioma: str = "es",
) -> str:
    """Construye la URL directa a la ficha del partido en cloudbet.com."""
    lang = "es" if str(idioma or "es").lower().startswith("es") else "en"
    sp = str(sport_key or "soccer").strip().lower()
    ck = str(comp_key or "").strip().lower()
    ev_txt = str(event_id or "").strip()

    comp_slug = ck
    for pref in (f"{sp}-", f"{sp.replace('-', '_')}-"):
        if ck.startswith(pref):
            comp_slug = ck[len(pref):]
            break

    if comp_slug and ev_txt:
        return f"https://www.cloudbet.com/{lang}/sports/{sp}/{comp_slug}/{ev_txt}"
    return f"https://www.cloudbet.com/{lang}/sports/{sp}"


def _invertir_signo_numero(num_txt: str) -> str:
    try:
        val = -float(str(num_txt).replace(",", "."))
        if val.is_integer():
            txt = str(int(val))
        else:
            txt = f"{val:g}"
        return f"+{txt}" if val > 0 else txt
    except Exception:
        return str(num_txt)


def _formatear_linea_handicap(num_txt: str, invertir: bool = False) -> str:
    if invertir:
        return _invertir_signo_numero(num_txt)
    try:
        val = float(str(num_txt).replace(",", "."))
        txt = str(int(val)) if val.is_integer() else f"{val:g}"
        return f"+{txt}" if val > 0 else txt
    except Exception:
        return str(num_txt)


class ClienteCloudbetAPI:
    def __init__(self, api_key: str = "", idioma: str = "es", timeout: float = 12.0, proxy: str = ""):
        self.api_key = (api_key or os.environ.get("CLOUDBET_API_KEY") or "").strip()
        self.idioma = "es" if str(idioma or "es").lower().startswith("es") else "en"
        self.timeout = float(timeout)
        self.proxy = (proxy or os.environ.get("CLOUDBET_PROXY") or "").strip()
        self.activo = bool(self.api_key)
        self._cache_eventos: dict[str, tuple[float, list[dict]]] = {}
        self._cache_saldo: tuple[float, dict | None] | None = None

    def _headers(self) -> dict[str, str]:
        return {
            "X-API-Key": self.api_key,
            "accept": "application/json",
            "User-Agent": "HeadQuarters/1.5",
        }

    def _get_json(self, path: str, params: dict | None = None) -> tuple[int, dict]:
        """Ejecuta GET en solo lectura contra sports-api.cloudbet.com sin exponer claves en logs."""
        try:
            kwargs: dict = {
                "headers": self._headers(),
                "params": params,
                "timeout": self.timeout,
            }
            if self.proxy:
                kwargs["proxy"] = self.proxy
            r = httpx.get(
                f"{BASE_URL_CLOUDBET}{path}",
                **kwargs,
            )
            data = {}
            if r.text:
                try:
                    data = r.json()
                except ValueError:
                    data = {"_raw": r.text[:250]}
            return int(r.status_code), data if isinstance(data, dict) else {"data": data}
        except Exception as e:
            log.warning("Error consultando Cloudbet API (%s): %s", path, type(e).__name__)
            return 0, {"_error": type(e).__name__}

    def obtener_saldo(self, forzar: bool = False) -> dict:
        """Consulta las monedas activas y devuelve el saldo actual de la cuenta."""
        if not self.activo:
            return {"ok": False, "moneda": "", "saldo": None, "saldos": {}, "error": "Falta cloudbet_api_key"}

        ahora = time.time()
        if not forzar and self._cache_saldo and (ahora - self._cache_saldo[0]) < 45 and self._cache_saldo[1]:
            return dict(self._cache_saldo[1])

        st, data = self._get_json("/pub/v1/account/currencies")
        if st >= 400 or st == 0:
            return {
                "ok": False,
                "moneda": "",
                "saldo": None,
                "saldos": {},
                "error": f"No se pudo consultar monedas en Cloudbet (HTTP {st}).",
            }

        monedas = [str(m).strip().upper() for m in (data.get("currencies") or []) if str(m).strip()]
        if not monedas:
            monedas = ["USDC", "USDT"]

        saldos: dict[str, float] = {}
        for cur in monedas[:10]:
            s_bal, d_bal = self._get_json(f"/pub/v1/account/currencies/{cur}/balance")
            if s_bal == 200 and isinstance(d_bal, dict):
                try:
                    saldos[cur] = float(d_bal.get("amount") or 0)
                except (TypeError, ValueError):
                    pass

        if not saldos:
            res = {"ok": True, "moneda": monedas[0], "saldo": 0.0, "saldos": {}}
        else:
            moneda_top = max(saldos.keys(), key=lambda k: saldos[k])
            res = {
                "ok": True,
                "moneda": moneda_top,
                "saldo": round(saldos[moneda_top], 8),
                "saldos": saldos,
            }
        self._cache_saldo = (ahora, res)
        return dict(res)

    def _normalizar_evento(self, ev: dict, fallback_sport: str = "", fallback_comp: str = "") -> dict | None:
        if not isinstance(ev, dict):
            return None
        ev_id = ev.get("id")
        if not ev_id:
            return None

        status = str(ev.get("status") or "").upper()
        if status in _ESTADOS_CERRADOS:
            return None

        home_obj = ev.get("home") if isinstance(ev.get("home"), dict) else {}
        away_obj = ev.get("away") if isinstance(ev.get("away"), dict) else {}
        home = str(home_obj.get("name") or "").strip()
        away = str(away_obj.get("name") or "").strip()
        nombre = str(ev.get("name") or "").strip()

        if not (home and away) and nombre:
            h2, a2 = separar_equipos(nombre)
            if h2 and a2:
                home, away = home or h2, away or a2

        # Descartar outrights / futuros sin enfrentamiento de dos lados
        if not (home and away):
            return None

        sp_obj = ev.get("sport") if isinstance(ev.get("sport"), dict) else {}
        comp_obj = ev.get("competition") if isinstance(ev.get("competition"), dict) else {}
        sp_key = str(sp_obj.get("key") or fallback_sport or "soccer").strip().lower()
        comp_key = str(comp_obj.get("key") or fallback_comp or "").strip().lower()
        comp_slug = comp_key[len(sp_key) + 1:] if comp_key.startswith(f"{sp_key}-") else comp_key

        return {
            "id": str(ev_id),
            "nombre": nombre or f"{home} v {away}",
            "home": home,
            "away": away,
            "sport_key": sp_key,
            "comp_key": comp_key,
            "comp_slug": comp_slug,
            "status": status,
            "cutoff_time": ev.get("cutoffTime") or "",
            "url_web": construir_url_evento_cloudbet(sp_key, comp_key, ev_id, self.idioma),
        }

    def _extraer_eventos_respuesta(self, data: dict, fallback_sport: str = "", fallback_comp: str = "") -> list[dict]:
        vistos: dict[str, dict] = {}
        if not isinstance(data, dict):
            return []

        for comp in data.get("competitions") or []:
            if not isinstance(comp, dict):
                continue
            ckey = str(comp.get("key") or fallback_comp or "")
            for ev in comp.get("events") or []:
                norm = self._normalizar_evento(ev, fallback_sport=fallback_sport, fallback_comp=ckey)
                if norm:
                    vistos[norm["id"]] = norm

        for ev in data.get("events") or []:
            norm = self._normalizar_evento(ev, fallback_sport=fallback_sport, fallback_comp=fallback_comp)
            if norm:
                vistos[norm["id"]] = norm

        return list(vistos.values())

    def _ordenar_competiciones(self, categorias: list[dict]) -> list[str]:
        comps: list[tuple[int, int, str]] = []
        for cat in categorias or []:
            if not isinstance(cat, dict):
                continue
            for comp in cat.get("competitions") or []:
                if not isinstance(comp, dict) or not comp.get("key"):
                    continue
                ckey = str(comp["key"]).strip().lower()
                cnt = int(comp.get("eventCount") or 0)
                if cnt <= 0:
                    continue
                prio = 1 if any(p in ckey for p in _LIGAS_PRIORITARIAS) else 0
                comps.append((prio, cnt, ckey))
        comps.sort(reverse=True)
        return [ckey for _, _, ckey in comps]

    def listar_eventos_deporte(self, sport_key: str, forzar: bool = False, max_competiciones: int = 20) -> list[dict]:
        """Lista partidos activos de un deporte con caché de 60 s y respaldo por competiciones."""
        if not self.activo:
            return []

        sp = str(sport_key or "soccer").strip().lower()
        ahora = time.time()
        if not forzar and sp in self._cache_eventos:
            ts, cached = self._cache_eventos[sp]
            if (ahora - ts) < 60:
                return list(cached)

        ahora_int = int(ahora)
        st, data = self._get_json(
            "/pub/v2/odds/events",
            params={
                "sport": sp,
                "from": str(ahora_int - 14400),
                "to": str(ahora_int + 5 * 86400),
                "limit": "500",
            },
        )
        eventos = self._extraer_eventos_respuesta(data, fallback_sport=sp) if st == 200 else []

        if len(eventos) < 5:
            st_sp, data_sp = self._get_json(f"/pub/v2/odds/sports/{sp}")
            if st_sp == 200:
                ckeys = self._ordenar_competiciones(data_sp.get("categories") or [])
                por_id: dict[str, dict] = {e["id"]: e for e in eventos}
                for ckey in ckeys[:max_competiciones]:
                    st_c, data_c = self._get_json(f"/pub/v2/odds/competitions/{ckey}")
                    if st_c == 200:
                        for ev in self._extraer_eventos_respuesta(data_c, fallback_sport=sp, fallback_comp=ckey):
                            por_id[ev["id"]] = ev
                eventos = list(por_id.values())

        self._cache_eventos[sp] = (ahora, eventos)
        return list(eventos)

    def _evaluar_candidatos(self, evento: str, candidatos: list[dict], preferir_vivo: bool = False) -> tuple[dict | None, float]:
        mejor = None
        mejor_score = 0.0
        for ev in candidatos:
            sc = puntaje_partido(evento, [ev["home"], ev["away"]])
            if sc < 0.65:
                continue
            bono = 0.0
            if preferir_vivo and ev.get("status") == "TRADING_LIVE":
                bono += 0.03
            elif ev.get("status") in ("TRADING", "TRADING_LIVE"):
                bono += 0.01
            total = sc + bono
            if total > mejor_score:
                mejor_score = total
                mejor = ev
        return mejor, mejor_score

    def buscar_evento(self, evento: str, deporte: str = "", seleccion: str = "") -> dict | None:
        """Busca el partido más coincidente en Cloudbet y retorna su metadata + url_web directa."""
        if not self.activo or not str(evento or "").strip():
            return None

        deportes = mapear_deporte_cloudbet(deporte, seleccion, evento)
        combo_norm = f"{deporte} {seleccion} {evento}".lower()
        preferir_vivo = ("en vivo" in combo_norm) or ("live" in combo_norm)

        mejor_global = None
        score_global = 0.0

        for sp in deportes:
            lista = self.listar_eventos_deporte(sp)
            cand, sc = self._evaluar_candidatos(evento, lista, preferir_vivo=preferir_vivo)
            if cand and sc > score_global:
                mejor_global = cand
                score_global = sc
            if score_global >= 0.85:
                break

            # Si no apareció en los top 20 y es el deporte principal esperado, revisar competiciones restantes
            if not cand and sp == deportes[0]:
                st_sp, data_sp = self._get_json(f"/pub/v2/odds/sports/{sp}")
                if st_sp == 200:
                    ckeys = self._ordenar_competiciones(data_sp.get("categories") or [])
                    vistos_ids = {e["id"] for e in lista}
                    extra: list[dict] = []
                    for ckey in ckeys[20:65]:
                        st_c, data_c = self._get_json(f"/pub/v2/odds/competitions/{ckey}")
                        if st_c != 200:
                            continue
                        evs_c = self._extraer_eventos_respuesta(data_c, fallback_sport=sp, fallback_comp=ckey)
                        for e in evs_c:
                            if e["id"] not in vistos_ids:
                                extra.append(e)
                                vistos_ids.add(e["id"])
                        c2, sc2 = self._evaluar_candidatos(evento, evs_c, preferir_vivo=preferir_vivo)
                        if c2 and sc2 > score_global:
                            mejor_global = c2
                            score_global = sc2
                        if score_global >= 0.85:
                            break
                    if extra and sp in self._cache_eventos:
                        ts_old, prev_list = self._cache_eventos[sp]
                        self._cache_eventos[sp] = (ts_old, prev_list + extra)
                    if score_global >= 0.85:
                        break

        if not mejor_global or score_global < 0.65:
            return None

        salida = dict(mejor_global)
        salida["puntaje"] = round(min(1.0, score_global), 3)
        return salida

    def obtener_mercados_evento(self, event_id: str | int) -> dict:
        if not self.activo or not event_id:
            return {}
        st, data = self._get_json(f"/pub/v2/odds/events/{event_id}")
        return data if st == 200 and isinstance(data, dict) else {}

    def cotizar_seleccion_api(self, ev_data: dict, objetivo: dict) -> dict:
        """
        Comprueba en solo lectura si alguna selección del evento devuelto por Feed API v2
        está habilitada (SELECTION_ENABLED y price > 1.0) para el objetivo dado.
        """
        if not isinstance(ev_data, dict) or not isinstance(objetivo, dict):
            return {"disponible_api": False, "motivo": "sin_datos"}

        markets = ev_data.get("markets")
        if not isinstance(markets, dict) or not markets:
            return {"disponible_api": False, "motivo": "sin_mercados_api"}

        home_name = ((ev_data.get("home") or {}).get("name") if isinstance(ev_data.get("home"), dict) else "") or "Home"
        away_name = ((ev_data.get("away") or {}).get("name") if isinstance(ev_data.get("away"), dict) else "") or "Away"
        ev_id = str(ev_data.get("id") or "")

        opciones: list[dict] = []
        uid = 0

        permitir_texto = objetivo.get("tipo") == "texto"

        for mkey, mval in markets.items():
            if not isinstance(mval, dict):
                continue
            mlow = mkey.lower()
            if "_and_" in mlow or "exact_" in mlow:
                continue
            base_m = ""
            if (
                mlow.endswith(".match_odds")
                or mlow.endswith(".1x2")
                or ".match_odds_period_" in mlow
                or ".1x2_period_" in mlow
                or mlow.endswith(".1st_half_1x2")
            ) and not any(x in mlow for x in ("corner", "booking", "card", "handicap")):
                base_m = "1x2"
            elif mlow.endswith(".moneyline") or ".moneyline_" in mlow:
                base_m = "Moneyline"
            elif mlow.endswith(".winner") or ".winner_of_set" in mlow:
                base_m = "Winner"
            elif "both_teams_to_score" in mlow:
                base_m = "Both teams to score"
            elif "double_chance" in mlow:
                base_m = "Double chance"
            elif "draw_no_bet" in mlow:
                base_m = "Draw no bet"
            elif "corner_match_odds" in mlow:
                base_m = "Corner match odds"
            elif ("total_corners" in mlow) or ("corners_total" in mlow):
                base_m = "Total corners"
            elif ("total_bookings" in mlow) or ("total_cards" in mlow):
                base_m = "Total bookings"
            elif (
                ("asian_handicap" in mlow)
                or mlow.endswith(".handicap")
                or ".handicap_period_" in mlow
                or mlow.endswith(".run_line")
                or mlow.endswith(".game_handicap")
                or mlow.endswith(".set_handicap")
            ) and not any(x in mlow for x in ("1x2", "corner", "booking")):
                base_m = "Asian handicap"
            elif "team_total" in mlow:
                base_m = "Team total"
            elif (
                mlow.endswith(".total_goals")
                or ".total_goals_period_" in mlow
                or mlow.endswith(".totals")
                or ".totals_period_" in mlow
                or mlow.endswith(".total_games")
                or mlow.endswith(".total_points")
            ):
                base_m = "Total Goals"
            elif permitir_texto:
                base_m = mkey.split(".")[-1].replace("_", " ")
            else:
                continue

            submarkets = mval.get("submarkets") if isinstance(mval.get("submarkets"), dict) else {}
            for skey, sval in submarkets.items():
                if not isinstance(sval, dict):
                    continue
                slow = str(skey or "").lower()
                # Detectar periodo evitando confundir combinaciones "period=ft&period=1h" de segunda mitad
                es_2h = ("second_half" in mlow or "2nd_half" in mlow or "period=2h" in slow)
                es_1h = (not es_2h) and (
                    "first_half" in mlow or "_1h" in mlow or "halftime" in mlow or "period=1h" in slow
                )
                base_sub = base_m
                if base_m == "Team total":
                    if "team=home" in slow:
                        base_sub = f"{home_name} total"
                    elif "team=away" in slow:
                        base_sub = f"{away_name} total"
                mercado_txt = base_sub
                if es_2h and "2nd" not in mercado_txt.lower():
                    mercado_txt = f"2nd half - {base_sub}"
                elif es_1h and "1st" not in mercado_txt.lower():
                    mercado_txt = f"1st half - {base_sub}"

                sels = [s for s in (sval.get("selections") or []) if isinstance(s, dict)]
                activas = [
                    s for s in sels
                    if s.get("status") == "SELECTION_ENABLED" and float(s.get("price") or 0) > 1.0
                ]
                for pos, sel in enumerate(activas):
                    outcome = str(sel.get("outcome") or "").strip()
                    params = str(sel.get("params") or "").strip()
                    price = float(sel.get("price") or 0)

                    etiqueta = outcome
                    if outcome == "home":
                        etiqueta = home_name
                    elif outcome == "away":
                        etiqueta = away_name
                    elif outcome == "draw":
                        etiqueta = "Draw"
                    elif outcome == "yes":
                        etiqueta = "Yes"
                    elif outcome == "no":
                        etiqueta = "No"
                    elif outcome == "home_draw":
                        etiqueta = f"{home_name} or Draw"
                    elif outcome == "home_away":
                        etiqueta = f"{home_name} or {away_name}"
                    elif outcome == "draw_away":
                        etiqueta = f"Draw or {away_name}"
                    elif outcome in ("over", "under"):
                        m_tot = re.search(r"total=([+-]?\d+(?:\.\d+)?)", params)
                        etiqueta = f"{outcome.capitalize()} {m_tot.group(1)}" if m_tot else outcome.capitalize()

                    m_hcp = re.search(r"handicap=([+-]?\d+(?:\.\d+)?)", params)
                    if m_hcp and outcome in ("home", "away"):
                        linea = _formatear_linea_handicap(m_hcp.group(1), invertir=(outcome == "away"))
                        etiqueta = f"{etiqueta} {linea}"

                    market_url = sel.get("marketUrl") or (
                        f"{mkey}/{outcome}?{params}" if params else f"{mkey}/{outcome}"
                    )
                    opciones.append(
                        {
                            "indice": uid,
                            "mercado": mercado_txt,
                            "etiqueta": etiqueta,
                            "cuota": f"{price:.3f}".rstrip("0").rstrip("."),
                            "pos_en_mercado": pos,
                            "total_en_mercado": len(activas),
                            "market_url": market_url,
                            "price": price,
                            "min_stake": sel.get("minStake"),
                            "max_stake": sel.get("maxStake"),
                        }
                    )
                    uid += 1

        if not opciones:
            return {"disponible_api": False, "motivo": "mercados_principales_deshabilitados_en_api"}

        elegida = elegir_opcion_mercado(objetivo, opciones)
        if not elegida:
            return {"disponible_api": False, "motivo": "seleccion_deshabilitada_en_api"}

        return {
            "disponible_api": True,
            "event_id": ev_id,
            "market_url": elegida["market_url"],
            "price": elegida["price"],
            "min_stake": elegida.get("min_stake"),
            "max_stake": elegida.get("max_stake"),
            "etiqueta": elegida["etiqueta"],
        }
