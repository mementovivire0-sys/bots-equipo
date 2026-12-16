# -*- coding: utf-8 -*-
"""
Emparejador universal de partidos y mercados para KingDeportes (Altenar).
Funciones puras sin navegador para poder probarlas con pytest.

Soporta:
  - Fútbol, NBA/Baloncesto, Tenis, MLB/Béisbol, NFL/Fútbol Americano y En Vivo
  - 1X2 / Ganador / Moneyline / Winner (incl. overtime) (por nombre, iniciales o posición 1 / X / 2)
  - Apuesta sin empate / Draw No Bet (DNB / PK)
  - Doble oportunidad (1X, X2, 12, "X o empate", "Empate o X")
  - Totales (Over/Under, Más/Menos) de goles, puntos, carreras, juegos, córners, tarjetas y remates a puerta
  - Totales por equipo (Home Total / Away Total)
  - Hándicap / Asian Handicap / Spread / Run Line (+0.5, -1.5, AH +0.25, +1.75, etc.)
  - Ambos equipos marcan (BTTS / GG / NG)
  - Periodos (1er tiempo / 2do tiempo / partido completo incl. prórroga)
  - Combinadas / Parlays separadas por " + "
  - Conversión automática de cuotas Americanas (+500 / -225) y Decimales (2.10)
"""
from __future__ import annotations

import re
import unicodedata


PALABRAS_RUIDO = {
    "fc", "cf", "sc", "ac", "cd", "ud", "sd", "rc", "rcd", "ca", "club", "jk", "fk", "sk",
    "de", "del", "la", "el", "los", "las", "the",
    "olympique", "royale", "afc", "ssc", "bsc", "vfl", "fsv", "vfb", "rb", "sv",
    "vs", "v", "u20", "u21", "u23",
    "gana", "victoria", "triunfo", "ml", "moneyline", "win", "winner", "goles", "goals", "puntos",
    "points", "runs", "carreras",
}

ALIAS_EQUIPOS: dict[str, tuple[str, ...]] = {
    "lyon": ("olympique lyonnais", "lyonnais"),
    "olympique lyonnais": ("lyon", "lyonnais"),
    "lyonnais": ("lyon", "olympique lyonnais"),
    "usg": ("union saint gilloise", "royale union sg", "union sg"),
    "union sg": ("union saint gilloise", "royale union sg", "usg"),
    "union saint gilloise": ("royale union sg", "union sg", "usg"),
    "royale union sg": ("union saint gilloise", "union sg", "usg"),
    "celta": ("celta vigo", "rc celta de vigo"),
    "celta vigo": ("celta", "rc celta de vigo"),
    "rc celta de vigo": ("celta", "celta vigo"),
    "psg": ("paris saint germain",),
    "paris saint germain": ("psg",),
    "man utd": ("manchester united", "man united"),
    "man united": ("manchester united", "man utd"),
    "manchester united": ("man utd", "man united"),
    "man city": ("manchester city",),
    "manchester city": ("man city",),
    "inter": ("inter milan", "internazionale"),
    "inter milan": ("inter", "internazionale"),
    "internazionale": ("inter", "inter milan"),
    "spurs": ("tottenham", "tottenham hotspur"),
    "tottenham": ("tottenham hotspur", "spurs"),
    "tottenham hotspur": ("tottenham", "spurs"),
    "wolves": ("wolverhampton", "wolverhampton wanderers"),
    "wolverhampton": ("wolves", "wolverhampton wanderers"),
    "wolverhampton wanderers": ("wolves", "wolverhampton"),
    "gladbach": ("monchengladbach", "borussia m gladbach", "borussia monchengladbach"),
    "monchengladbach": ("gladbach", "borussia m gladbach", "borussia monchengladbach"),
    "borussia m gladbach": ("gladbach", "monchengladbach", "borussia monchengladbach"),
    "borussia monchengladbach": ("gladbach", "monchengladbach", "borussia m gladbach"),
    "athletic bilbao": ("athletic club", "athletic club bilbao"),
    "athletic club": ("athletic bilbao", "athletic club bilbao"),
    "athletic club bilbao": ("athletic bilbao", "athletic club"),
    "bayern": ("bayern munich", "bayern munchen"),
    "bayern munich": ("bayern", "bayern munchen"),
    "bayern munchen": ("bayern", "bayern munich"),
    "betis": ("real betis", "real betis balompie"),
    "real betis": ("betis",),
    "alaves": ("deportivo alaves",),
    "deportivo alaves": ("alaves",),
}

_MODIFICADORES_DERBI = (("united", "city"), ("real", "atletico"))


def normalizar(texto: str) -> str:
    """Minúsculas, sin tildes ni símbolos extraños; convierte guiones entre letras en espacio."""
    if not texto:
        return ""
    s = unicodedata.normalize("NFKD", str(texto))
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.lower()
    # Convertir guiones entre palabras ("Ararat-Armenia", "Saint-Gilloise") en espacio,
    # pero conservar signos de handicap/cuota pegados a dígitos ("-1.5", "+0.5", "-225").
    s = re.sub(r"(?<=[a-z])[-–—]+(?=[a-z0-9])", " ", s)
    s = re.sub(r"(?<=[0-9])[-–—]+(?=[a-z])", " ", s)
    s = re.sub(r"[^a-z0-9.+/-]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _contiene_frase(texto_norm: str, frase_norm: str) -> bool:
    """Comprueba coincidencia de palabra/frase completa sin falsos positivos de subcadenas."""
    if not texto_norm or not frase_norm:
        return False
    return bool(re.search(rf"(?<![a-z0-9]){re.escape(frase_norm)}(?![a-z0-9])", texto_norm))


def _tiene_conflicto_derbi(n_eq: str, n_cand: str) -> bool:
    """Detecta enfrentamiento de clubes de la misma ciudad con modificador opuesto (United vs City, Real vs Atletico)."""
    toks_eq_raw = set(re.split(r"[\s-]+", n_eq))
    toks_cand_raw = set(re.split(r"[\s-]+", n_cand))
    for mod_a, mod_b in _MODIFICADORES_DERBI:
        if (mod_a in toks_eq_raw and mod_a not in toks_cand_raw and mod_b in toks_cand_raw) or (
            mod_b in toks_eq_raw and mod_b not in toks_cand_raw and mod_a in toks_cand_raw
        ):
            return True
    return False


def parsear_cuota_decimal(cuota_txt: str | float | int | None) -> float | None:
    """Convierte una cuota decimal ('2.10', '7,00') o americana ('+500', '-225') a float decimal."""
    if cuota_txt is None:
        return None
    txt = str(cuota_txt).strip().replace(",", ".")
    if not txt:
        return None
    m_am = re.match(r"^([+-]\d+)$", txt)
    if m_am:
        am = int(m_am.group(1))
        if am >= 100:
            return round(1.0 + am / 100.0, 2)
        if am <= -100:
            return round(1.0 + 100.0 / abs(am), 2)
        return None
    try:
        val = float(txt)
        return round(val, 3) if val > 1.0 else None
    except ValueError:
        return None


def detectar_deporte_url(deporte: str = "", seleccion: str = "", evento: str = "") -> list[str]:
    """Devuelve rutas hash de KingDeportes (Altenar) ordenadas para encontrar el partido."""
    combo = normalizar(f"{deporte} {seleccion} {evento}")
    es_vivo = any(k in combo for k in ("en vivo", "live"))
    if any(k in combo for k in ("nba", "baloncesto", "basketball", "basquet", "ncaa", "euroliga", "euroleague")):
        rutas = ["#/sport/67", "#/live", "#/overview"]
    elif any(k in combo for k in ("tenis", "tennis", "atp", "wta", "challenger", "itf", "set handicap", "juegos")):
        rutas = ["#/sport/68", "#/live", "#/overview"]
    elif any(k in combo for k in ("nfl", "futbol americano", "american football", "ncaaf")):
        rutas = ["#/sport/75", "#/live", "#/overview"]
    elif any(k in combo for k in ("mlb", "beisbol", "baseball", "innings", "extra innings", "run line", "carreras")):
        rutas = ["#/sport/76", "#/live", "#/overview"]
    else:
        # Fútbol: cupón de hoy, enseguida En Vivo (partidos ya iniciados) y deporte 66
        rutas = ["#/coupon/66/1", "#/live", "#/sport/66", "#/overview"]
    if es_vivo and "#/live" in rutas:
        rutas = ["#/live"] + [r for r in rutas if r != "#/live"]
    return rutas


def deporte_tab_live(deporte: str = "", seleccion: str = "", evento: str = "") -> list[str]:
    """Devuelve los nombres normalizados de la pestaña LiveSportTab en #/live según el deporte."""
    combo = normalizar(f"{deporte} {seleccion} {evento}")
    if any(k in combo for k in ("nba", "baloncesto", "basketball", "basquet", "ncaa", "euroliga", "euroleague")):
        return ["baloncesto", "basketball"]
    if any(k in combo for k in ("tenis", "tennis", "atp", "wta", "challenger", "itf", "set handicap", "juegos")):
        return ["tenis", "tennis"]
    if any(k in combo for k in ("nfl", "futbol americano", "american football", "ncaaf")):
        return ["futbol americano", "american football"]
    if any(k in combo for k in ("mlb", "beisbol", "baseball", "innings", "extra innings", "run line", "carreras")):
        return ["beisbol", "baseball"]
    return ["futbol", "soccer", "football"]


def mapear_deporte_cloudbet(deporte: str = "", seleccion: str = "", evento: str = "") -> list[str]:
    """Devuelve lista priorizada de sport keys de Cloudbet para buscar el evento vía API."""
    combo = normalizar(f"{deporte} {seleccion} {evento}")
    if any(k in combo for k in ("nba", "baloncesto", "basketball", "basquet", "ncaa", "euroliga", "euroleague")):
        return ["basketball", "soccer"]
    if any(k in combo for k in ("tenis", "tennis", "atp", "wta", "challenger", "itf", "set handicap", "juegos")):
        return ["tennis", "soccer"]
    if any(k in combo for k in ("nfl", "futbol americano", "american football", "ncaaf")):
        return ["american-football", "soccer"]
    if any(k in combo for k in ("mlb", "beisbol", "baseball", "innings", "extra innings", "run line", "carreras")):
        return ["baseball", "soccer"]
    if any(k in combo for k in ("nhl", "hockey", "ice hockey")):
        return ["ice-hockey", "soccer"]
    return ["soccer", "basketball", "tennis"]



def separar_equipos(evento: str) -> tuple[str, str]:
    """Separa 'Equipo A vs Equipo B' o 'Equipo A - Equipo B' en (local, visitante)."""
    if not evento:
        return "", ""
    partes = re.split(r"\s+(?:vs\.?|v\.?|contra|@)\s+|\s+[–—-]\s+", str(evento).strip(), maxsplit=1, flags=re.I)
    if len(partes) == 2:
        return partes[0].strip(), partes[1].strip()
    return str(evento).strip(), ""


def iniciales_equipo(nombre: str) -> set[str]:
    """Genera abreviaturas por iniciales (ej. 'Union Saint-Gilloise' -> {'usg', 'sg'})."""
    palabras = [p for p in re.split(r"[\s-]+", normalizar(nombre)) if p and p not in ("fc", "cf", "sc", "ac", "rc")]
    out = set()
    if len(palabras) >= 2:
        out.add("".join(p[0] for p in palabras))
        out.add("".join(p[0] for p in palabras[-2:]))
    return {x for x in out if len(x) >= 2}


def terminos_busqueda(evento: str) -> list[str]:
    """Devuelve términos ordenados para buscar el partido en KingDeportes."""
    local, visita = separar_equipos(evento)
    candidatos = []
    for eq in (local, visita):
        if not eq:
            continue
        limpio = re.sub(r"\([^)]*\)", "", eq).strip()
        if limpio:
            candidatos.append(limpio)
        palabras = [p for p in re.split(r"[\s-]+", normalizar(limpio)) if len(p) >= 4 and p not in PALABRAS_RUIDO]
        if palabras:
            mejor = max(palabras, key=len)
            if mejor not in [normalizar(c) for c in candidatos]:
                candidatos.append(mejor)
    vistos = set()
    salida = []
    for c in candidatos:
        k = normalizar(c)
        if k and k not in vistos:
            vistos.add(k)
            salida.append(c)
    return salida


def tokens_equipo(nombre: str) -> set[str]:
    """Tokens representativos de un equipo (partiendo guiones como Saint-Gilloise)."""
    toks = [t for t in re.split(r"[\s-]+", normalizar(nombre)) if len(t) >= 3]
    filtrados = [t for t in toks if t not in PALABRAS_RUIDO]
    return set(filtrados or toks)


def _aliases_de(nombre_norm: str) -> set[str]:
    """Reúne alias conocidos de un equipo completo o sin prefijos genéricos."""
    encontrados: set[str] = set()
    claves = [nombre_norm]
    sin_ruido = " ".join(p for p in re.split(r"[\s-]+", nombre_norm) if p and p not in PALABRAS_RUIDO).strip()
    if sin_ruido and sin_ruido != nombre_norm:
        claves.append(sin_ruido)
    for k in claves:
        for al in ALIAS_EQUIPOS.get(k, ()):
            encontrados.add(al)
    return encontrados


def similitud_equipo(equipo: str, texto_candidato: str) -> float:
    """Puntaje 0..1 entre un nombre de equipo y un texto candidato (con fronteras de palabra, alias e iniciales)."""
    if not equipo or not texto_candidato:
        return 0.0
    n_eq = normalizar(equipo)
    n_cand = normalizar(texto_candidato)
    if not n_eq or not n_cand:
        return 0.0

    if _tiene_conflicto_derbi(n_eq, n_cand):
        return 0.0

    toks_cand_sig = tokens_equipo(texto_candidato)
    if _contiene_frase(n_cand, n_eq) or (
        len(n_cand) >= 4 and toks_cand_sig and _contiene_frase(n_eq, n_cand)
    ):
        return 1.0

    # Alias conocidos (ej. "Lyon" <-> "Olympique Lyonnais", "Celta Vigo" <-> "Celta", "Union Saint-Gilloise" <-> "Royale Union SG")
    aliases_eq = _aliases_de(n_eq)
    if any(_contiene_frase(n_cand, al) for al in aliases_eq):
        return 0.95
    aliases_cand = _aliases_de(n_cand)
    if _contiene_frase(n_eq, n_cand) if aliases_cand else False:
        return 0.95
    if n_eq in aliases_cand or (aliases_eq & aliases_cand):
        return 0.95

    toks_eq = tokens_equipo(equipo)
    toks_cand = set(re.split(r"[\s-]+", n_cand))
    if not toks_eq:
        return 0.0

    aciertos = 0.0
    inics_eq = iniciales_equipo(equipo)
    inics_cand = iniciales_equipo(texto_candidato)

    for t in toks_eq:
        if t in toks_cand:
            aciertos += 1.0
        elif len(t) >= 6 and any(
            len(c) >= 6
            and (c.startswith(t) or t.startswith(c))
            and (min(len(t), len(c)) / max(len(t), len(c)) >= 0.72)
            for c in toks_cand
        ):
            aciertos += 0.85

    score = aciertos / len(toks_eq)
    if (inics_eq & toks_cand) or (inics_cand & toks_eq) or (inics_eq & inics_cand):
        score = min(1.0, score + 0.45)
    return min(1.0, score)


def puntaje_partido(evento_buscado: str, equipos_candidato: list[str]) -> float:
    """Devuelve un puntaje 0..1 indicando qué tan bien coincide un partido candidato."""
    local, visita = separar_equipos(evento_buscado)
    lista_cand = [str(x).strip() for x in (equipos_candidato or []) if str(x).strip()]
    if not lista_cand:
        return 0.0

    if len(lista_cand) == 1:
        c_loc, c_vis = separar_equipos(lista_cand[0])
        if c_loc and c_vis:
            lista_cand = [c_loc, c_vis]

    if visita and len(lista_cand) >= 2:
        p1_dir = similitud_equipo(local, lista_cand[0])
        p2_dir = similitud_equipo(visita, lista_cand[1])
        score_dir = (p1_dir + p2_dir) * 0.25 if (p1_dir < 0.25 or p2_dir < 0.25) else (p1_dir + p2_dir) / 2.0

        p1_inv = similitud_equipo(local, lista_cand[1])
        p2_inv = similitud_equipo(visita, lista_cand[0])
        score_inv = ((p1_inv + p2_inv) * 0.25 if (p1_inv < 0.25 or p2_inv < 0.25) else (p1_inv + p2_inv) / 2.0) * 0.9
        return max(score_dir, score_inv)

    texto_cand = normalizar(" ".join(lista_cand))
    if not texto_cand:
        return 0.0

    p1 = similitud_equipo(local, texto_cand)
    p2 = similitud_equipo(visita, texto_cand) if visita else p1
    if visita:
        if p1 < 0.25 or p2 < 0.25:
            return (p1 + p2) * 0.25
        return (p1 + p2) / 2.0
    return p1


def _detectar_periodo(n: str) -> str:
    if any(
        k in n
        for k in (
            "1er tiempo", "1st half", "1a mitad", "1ª mitad", "primera mitad", "primer tiempo",
            "1h", "mt", "al descanso", "1er cuarto", "1o cuarto", "1st quarter", "1st set", "1er set", "first half",
        )
    ):
        return "1h"
    if any(
        k in n
        for k in (
            "2do tiempo", "2nd half", "2a mitad", "2ª mitad", "segunda mitad", "segundo tiempo",
            "2h", "second half", "2o cuarto", "2nd quarter", "2nd set", "2o set", "2do set",
        )
    ):
        return "2h"
    return "full"


def _detectar_lado(texto: str, local: str, visita: str) -> str:
    """Devuelve 'local', 'visita' o '' según qué equipo del partido aparece en texto."""
    n = normalizar(texto)
    s_loc = similitud_equipo(local, n) if local else 0.0
    s_vis = similitud_equipo(visita, n) if visita else 0.0
    if s_loc >= 0.4 and s_loc > s_vis:
        return "local"
    if s_vis >= 0.4 and s_vis > s_loc:
        return "visita"
    if re.search(r"\b(local|home)\b", n):
        return "local"
    if re.search(r"\b(visitante|visita|away)\b", n):
        return "visita"
    return ""


def _limpiar_numero(val: str) -> str:
    s = str(val).replace(",", ".").strip()
    if re.match(r"^[+-]?\d+\.0+$", s):
        s = s.split(".")[0]
    return s


def _extraer_numero_linea(texto: str) -> float | None:
    """Extrae el valor numérico de línea de total o handicap ('Over 2.5' -> 2.5, 'Team +1.75' -> 1.75)."""
    m = re.search(r"([+-]?\d+(?:[.,]\d+)?)", str(texto or ""))
    if not m:
        return None
    try:
        return float(m.group(1).replace(",", "."))
    except ValueError:
        return None


def interpretar_seleccion(seleccion: str, evento: str = "") -> dict:
    """
    Traduce la selección en texto libre (español o inglés) a un objetivo estructurado
    para buscar el botón exacto dentro de la ficha del partido en KingDeportes (Altenar).
    """
    raw = str(seleccion or "").strip()
    n = normalizar(raw)
    local, visita = separar_equipos(evento)
    periodo = _detectar_periodo(n)
    lado = _detectar_lado(raw, local, visita)

    # 1. Apuesta sin empate / Draw No Bet (DNB)
    if any(k in n for k in ("sin empate", "draw no bet", "dnb", "empate no apuesta")):
        etiquetas = []
        if lado == "local" and local:
            etiquetas = [normalizar(local), "1"]
        elif lado == "visita" and visita:
            etiquetas = [normalizar(visita), "2"]
        else:
            etiquetas = [re.sub(r"\b(apuesta|sin|empate|draw|no|bet|dnb)\b", "", n).strip()]
        return {
            "tipo": "dnb",
            "lado": lado,
            "equipo": local if lado == "local" else (visita if lado == "visita" else ""),
            "periodo": periodo,
            "pestanas": _pestanas_periodo(periodo, ["Main", "Principal", "All", "Todas", "Todos"]),
            "mercados": ["draw no bet", "apuesta sin empate", "empate no apuesta", "empate no accion", "dnb"],
            "etiquetas": [e for e in etiquetas if e],
            "pos_en_mercado": {2: 0 if lado == "local" else (1 if lado == "visita" else None)},
        }

    # 2. Doble oportunidad (1X, X2, 12, "X o empate", "Empate o X")
    m_dc = re.search(r"\b(1x|x2|12)\b", n)
    tiene_o_empate = bool(re.search(r"\b(o empate|empate o|or draw|draw or)\b", n))
    if m_dc or tiene_o_empate or "doble oportunidad" in n or "double chance" in n:
        cod = m_dc.group(1) if m_dc else ""
        if not cod and tiene_o_empate:
            if lado == "local":
                cod = "1x"
            elif lado == "visita":
                cod = "x2"
        etiquetas = [cod] if cod else []
        pos_map = {}
        if cod == "1x":
            pos_map = {3: 0}
            if local:
                etiquetas.extend([f"{normalizar(local)} or draw", f"{normalizar(local)} o empate", "1x"])
        elif cod == "12":
            pos_map = {3: 1}
            if local and visita:
                etiquetas.extend([f"{normalizar(local)} or {normalizar(visita)}", f"{normalizar(local)} o {normalizar(visita)}"])
            etiquetas.append("12")
        elif cod == "x2":
            pos_map = {3: 2}
            if visita:
                etiquetas.extend([f"draw or {normalizar(visita)}", f"empate o {normalizar(visita)}", "x2"])
        return {
            "tipo": "doble_oportunidad",
            "codigo": cod,
            "lado": lado,
            "periodo": periodo,
            "pestanas": _pestanas_periodo(periodo, ["Main", "Principal", "All", "Todas", "Todos"]),
            "mercados": ["double chance", "doble oportunidad"],
            "etiquetas": etiquetas,
            "pos_en_mercado": pos_map,
        }

    # 3. Totales (Goles, Puntos NBA/NFL, Carreras MLB, Juegos Tenis, Córners, Tarjetas, Remates a puerta, Equipo)
    m_over = re.search(r"\b(?:over|mas de|mas|o)\s*(\d+(?:[.,]\d+)?)", n) or re.search(
        r"(?:^|\s)\+(\d+(?:[.,]\d+)?)\s*(?:goles|goals|corners|tarjetas|bookings|cards|puntos|points|carreras|runs|juegos|games|remates)",
        n,
    )
    m_under = re.search(r"\b(?:under|menos de|menos|u)\s*(\d+(?:[.,]\d+)?)", n)
    if m_over or m_under:
        es_over = bool(m_over)
        linea = _limpiar_numero((m_over or m_under).group(1))
        etiquetas = (
            [f"over {linea}", f"mas de {linea}", f"mas {linea}", f"o {linea}"]
            if es_over
            else [f"under {linea}", f"menos de {linea}", f"menos {linea}", f"u {linea}"]
        )

        if any(k in n for k in ("corner", "esquina")):
            subtipo = "corners"
            pestanas = _pestanas_periodo(periodo, ["Corners", "Córners", "Tiros esquina", "Tiros de esquina", "Esquinas", "All", "Todas", "Todos"])
            mercados = [
                "total corners",
                "corners total",
                "total de corners",
                "total de corneres",
                "total tiros de esquina",
                "tiros de esquina",
                "tiros esquina",
                "corners",
                "corneres",
            ]
        elif any(k in n for k in ("tarjeta", "card", "amarilla", "booking")):
            subtipo = "cards"
            pestanas = _pestanas_periodo(periodo, ["Bookings", "Cards", "Tarjetas", "All", "Todas", "Todos"])
            mercados = ["total bookings", "bookings", "total cards", "cards total", "total tarjetas", "total de tarjetas", "tarjetas"]
        elif any(k in n for k in ("remate", "tiro a puerta", "tiros a puerta", "shot")):
            subtipo = "shots"
            pestanas = _pestanas_periodo(periodo, ["Shots", "Remates", "Stats", "Estadísticas", "Teams", "Equipos", "All", "Todas", "Todos"])
            mercados = ["shots on target", "total shots on target", "remates a puerta", "tiros a puerta", "total shots"]
        elif lado in ("local", "visita"):
            subtipo = "equipo_total"
            eq_txt = normalizar(local if lado == "local" else visita)
            etiquetas.extend([f"{eq_txt} over {linea}", f"{eq_txt} under {linea}"])
            pestanas = _pestanas_periodo(periodo, ["Teams", "Equipos", "All", "Todas", "Todos", "Main", "Principal"])
            mercados = [
                f"{eq_txt} total",
                "home total" if lado == "local" else "away total",
                "total local" if lado == "local" else "total visitante",
                "team total",
            ]
        else:
            subtipo = "goles"
            pestanas = _pestanas_periodo(periodo, ["Main", "Principal", "Totals", "Totales", "All", "Todas", "Todos"])
            mercados = [
                "total",
                "totales",
                "total de goles",
                "total goles",
                "total goals",
                "total (incl. overtime)",
                "total (incl. extra innings)",
                "total (incl. prorroga)",
                "total (incl. tiempo extra)",
                "goals",
                "goles",
                "total points",
                "puntos totales",
                "total games",
                "total de juegos",
                "total runs",
                "total de carreras",
                "over/under",
                "mas/menos",
            ]

        return {
            "tipo": "total",
            "subtipo": subtipo,
            "direccion": "over" if es_over else "under",
            "linea": linea,
            "lado": lado,
            "periodo": periodo,
            "pestanas": pestanas,
            "mercados": mercados,
            "etiquetas": etiquetas,
        }

    # 4. Hándicap / Asian Handicap / Spread / Run Line (ej. "Arsenal -1.5", "AH +0.25", "Spread +4.5")
    m_ah = re.search(r"([+-]\d+(?:[.,]\d+)?)", n)
    if m_ah and (any(k in n for k in ("handicap", "ah", "asian", "asiatico", "spread", "run line")) or lado):
        raw_num = m_ah.group(1)
        signo = "+" if raw_num.startswith("+") else ("-" if raw_num.startswith("-") else "")
        linea = _limpiar_numero(raw_num)
        if signo and not linea.startswith(("+", "-")):
            linea = signo + linea
        etiquetas = [linea]
        if lado == "local" and local:
            etiquetas.extend([f"{normalizar(local)} {linea}", f"1 {linea}", f"({linea})"])
        elif lado == "visita" and visita:
            etiquetas.extend([f"{normalizar(visita)} {linea}", f"2 {linea}", f"({linea})"])
        return {
            "tipo": "handicap",
            "lado": lado,
            "equipo": local if lado == "local" else (visita if lado == "visita" else ""),
            "linea": linea,
            "periodo": periodo,
            "pestanas": _pestanas_periodo(periodo, ["Main", "Principal", "Handicaps", "Hándicaps", "Asian", "All", "Todas", "Todos"]),
            "mercados": [
                "handicap",
                "asian handicap",
                "handicap asiatico",
                "handicap (incl. overtime)",
                "handicap (incl. extra innings)",
                "handicap (incl. prorroga)",
                "spread",
                "point spread",
                "run line",
                "linea de carreras",
                "game handicap",
                "set handicap",
                "handicap de juegos",
                "handicap de sets",
            ],
            "etiquetas": etiquetas,
        }

    # 5. Ambos equipos marcan (BTTS)
    if any(k in n for k in ("ambos marcan", "ambos anotan", "btts", "both teams to score", "gg", "ng")):
        es_no = bool(re.search(r"\b(no|ng)\b", n))
        return {
            "tipo": "btts",
            "valor": "no" if es_no else "si",
            "periodo": periodo,
            "pestanas": _pestanas_periodo(periodo, ["Main", "Principal", "All", "Todas", "Todos"]),
            "mercados": ["both teams to score", "ambos equipos marcan", "ambos equipos anotan", "ambos marcan", "gg/ng"],
            "etiquetas": ["no"] if es_no else ["yes", "si"],
            "pos_en_mercado": {2: 1 if es_no else 0},
        }

    # 6. Empate (Draw / X)
    if n in ("empate", "draw", "x") or re.search(r"\b(empate|draw)\b", n):
        return {
            "tipo": "1x2",
            "lado": "empate",
            "periodo": periodo,
            "pestanas": _pestanas_periodo(periodo, ["Main", "Principal", "All", "Todas", "Todos"]),
            "mercados": [
                "1x2",
                "resultado",
                "resultado del partido",
                "match result",
                "resultado final",
                "resultado a tiempo completo",
                "full time result",
                "match winner",
                "match odds",
                "winner",
                "ganador",
            ],
            "etiquetas": ["draw", "empate", "x"],
            "pos_en_mercado": {3: 1},
        }

    # 7. Ganador (1X2 / Moneyline / Winner incl. overtime / nombre del equipo)
    if lado in ("local", "visita"):
        equipo_obj = local if lado == "local" else visita
        return {
            "tipo": "1x2",
            "lado": lado,
            "equipo": equipo_obj,
            "periodo": periodo,
            "pestanas": _pestanas_periodo(periodo, ["Main", "Principal", "All", "Todas", "Todos"]),
            "mercados": [
                "1x2",
                "resultado",
                "resultado del partido",
                "match result",
                "resultado final",
                "resultado a tiempo completo",
                "full time result",
                "match winner",
                "match odds",
                "moneyline",
                "money line",
                "linea de dinero",
                "winner",
                "winner (incl. overtime)",
                "winner (incl. extra innings)",
                "ganador",
                "ganador del partido",
                "ganador (incl. prorroga)",
                "ganador (incl. tiempo extra)",
                "ganador (incl. entradas extra)",
            ],
            "etiquetas": [normalizar(equipo_obj), "1" if lado == "local" else "2"],
            "pos_en_mercado": {3: 0 if lado == "local" else 2, 2: 0 if lado == "local" else 1},
        }

    # 8. Genérico: búsqueda por coincidencia textual directa
    return {
        "tipo": "texto",
        "periodo": periodo,
        "pestanas": _pestanas_periodo(periodo, ["Main", "Principal", "All", "Todas", "Todos"]),
        "mercados": [],
        "etiquetas": [n],
    }


def _pestanas_periodo(periodo: str, base: list[str]) -> list[str]:
    """Antepone las pestañas de mitad/tiempo si la apuesta no es de partido completo."""
    pref: list[str] = []
    if periodo == "1h":
        pref = ["1st Half", "1ª mitad", "1a mitad", "1er tiempo"]
    elif periodo == "2h":
        pref = ["2nd Half", "2ª mitad", "2a mitad", "2do tiempo"]
    return list(dict.fromkeys(pref + base))


def dividir_combinada(evento: str, seleccion: str) -> list[dict]:
    """
    Si la jugada es una combinada ("Combinada de 3" o selección con " + "),
    separa cada pata en {"evento": ..., "seleccion": ...}.
    Si es simple, devuelve [{"evento": evento, "seleccion": seleccion}].
    """
    sel = str(seleccion or "").strip()
    ev = str(evento or "").strip()
    if " + " not in sel and not re.match(r"combinada|parlay", normalizar(ev)):
        return [{"evento": ev, "seleccion": sel}]

    patas = [p.strip() for p in re.split(r"\s+\+\s+", sel) if p.strip()]
    if len(patas) <= 1:
        return [{"evento": ev, "seleccion": sel}]

    resultado = []
    for pata in patas:
        m_vs = re.search(
            r"([A-Za-zÀ-ÿ0-9.'-]+(?:\s+[A-Za-zÀ-ÿ0-9.'-]+){0,3}\s+vs\.?\s+[A-Za-zÀ-ÿ0-9.'-]+(?:\s+[A-Za-zÀ-ÿ0-9.'-]+){0,3})",
            pata,
            flags=re.I,
        )
        if m_vs:
            ev_pata = m_vs.group(1).strip()
            sel_pata = pata.replace(m_vs.group(1), "").strip(" -·,") or pata
            resultado.append({"evento": ev_pata, "seleccion": sel_pata})
        else:
            resultado.append({"evento": ev, "seleccion": pata})
    return resultado


def _compatibilidad_mercado(m_dom: str, objetivo: dict) -> float:
    """Evalúa qué tan compatible es el título del mercado en Altenar con el objetivo."""
    mercados_obj = [normalizar(m) for m in objetivo.get("mercados") or []]
    periodo = objetivo.get("periodo", "full")
    subtipo = objetivo.get("subtipo", "")
    tipo = objetivo.get("tipo", "")

    # Quitar insignias de oferta Altenar que a veces llegan pegadas ("1x2 bb ep" -> "1x2")
    m_limpio = re.sub(r"\b(?:bb|ep)\b", "", m_dom).strip()
    m_limpio = re.sub(r"\s+", " ", m_limpio)

    # Detectar mitades/cuartos/sets sin confundir "overtime" / "tiempo extra"
    es_1h = any(
        x in m_limpio
        for x in (
            "1st half", "first half", "1er tiempo", "primer tiempo",
            "primera mitad", "1a mitad", "1st quarter", "1er cuarto", "1o cuarto",
            "1st set", "1er set", "1st inning", "half time", "halftime", "resultado al descanso",
        )
    )
    es_2h = any(
        x in m_limpio
        for x in (
            "2nd half", "second half", "2do tiempo", "segundo tiempo",
            "segunda mitad", "2a mitad", "2nd quarter", "2do cuarto", "2o cuarto",
            "2nd set", "2do set", "2o set",
        )
    )
    es_otro_periodo = any(
        x in m_limpio
        for x in ("3rd quarter", "4th quarter", "3er cuarto", "4to cuarto", "3o cuarto", "4o cuarto")
    )
    es_mitad = es_1h or es_2h or es_otro_periodo
    es_corner = any(x in m_limpio for x in ("corner", "esquina"))
    es_card = any(x in m_limpio for x in ("card", "tarjeta", "booking"))
    es_shot = any(x in m_limpio for x in ("shot", "remate", "tiro"))
    es_equipo_total = any(x in m_limpio for x in ("home total", "away total", "team total", "total local", "total visitante"))
    es_combo_mercado = ("&" in m_limpio or " bet builder " in f" {m_limpio} " or " and both " in m_limpio or " y ambos " in m_limpio)

    if periodo == "full" and es_mitad:
        return -1.0
    if periodo == "1h" and (es_2h or es_otro_periodo or not es_1h):
        return -1.0 if (es_2h or es_otro_periodo) else -0.5
    if periodo == "2h" and (es_1h or es_otro_periodo or not es_2h):
        return -1.0 if (es_1h or es_otro_periodo) else -0.5
    if tipo in ("1x2", "dnb", "doble_oportunidad", "btts", "total", "handicap") and es_combo_mercado:
        return -1.0
    if subtipo == "corners" and not es_corner:
        return -0.8
    if subtipo == "cards" and not es_card:
        return -0.8
    if subtipo == "shots" and not es_shot:
        return -0.8
    if subtipo == "equipo_total" and not es_equipo_total and "total" not in m_limpio:
        return -0.8
    if subtipo == "goles" and (es_corner or es_card or es_shot or es_equipo_total):
        return -1.0
    if tipo in ("1x2", "dnb", "doble_oportunidad", "btts") and (es_corner or es_card or es_shot):
        return -1.0
    # Evitar confundir "Handicap 1x2" (3 vías) con Asian Handicap / Spread (2 vías)
    if tipo == "handicap" and ("handicap 1x2" in m_limpio or "european" in m_limpio):
        return -0.9

    if not mercados_obj:
        return 0.0
    if any(m_limpio == m for m in mercados_obj):
        return 0.8
    if any(m in m_limpio for m in mercados_obj):
        return 0.5
    return -0.2


def elegir_opcion_mercado(objetivo: dict, opciones: list[dict]) -> dict | None:
    """
    Dada una lista de opciones leídas del DOM:
      [{"mercado": "1x2", "etiqueta": "Royale Union SG", "cuota": "3.10",
        "indice": 2, "pos_en_mercado": 2, "total_en_mercado": 3}, ...]
    devuelve la mejor coincidencia o None.
    """
    etiquetas_obj = [normalizar(e) for e in objetivo.get("etiquetas") or [] if e]
    pos_map = objetivo.get("pos_en_mercado") or {}
    equipo_obj = objetivo.get("equipo") or ""
    tipo = objetivo.get("tipo", "")

    mejor = None
    mejor_score = 0.0

    for op in opciones:
        m_dom = normalizar(op.get("mercado", ""))
        e_dom = normalizar(op.get("etiqueta", ""))
        if not e_dom:
            continue

        score_m = _compatibilidad_mercado(m_dom, objetivo)
        if score_m <= -0.5:
            continue

        # Validación estricta de línea y dirección para Totales (evita "Over 1" -> "Over 1.5")
        if tipo == "total":
            dir_obj = objetivo.get("direccion")
            es_over_dom = bool(re.search(r"\b(over|mas|o)\b", e_dom))
            es_under_dom = bool(re.search(r"\b(under|menos|u)\b", e_dom))
            if dir_obj == "over" and not es_over_dom:
                continue
            if dir_obj == "under" and not es_under_dom:
                continue
            num_obj = _extraer_numero_linea(objetivo.get("linea"))
            num_dom = _extraer_numero_linea(e_dom)
            if num_obj is not None and num_dom is not None and abs(num_obj - num_dom) > 1e-6:
                continue

        # Validación estricta de línea para Hándicap (evita "+0.5" -> "+1.5")
        if tipo == "handicap":
            num_obj = _extraer_numero_linea(objetivo.get("linea"))
            num_dom = _extraer_numero_linea(e_dom)
            if num_obj is not None and num_dom is not None and abs(num_obj - num_dom) > 1e-6:
                continue

        # 1. Coincidencia directa o fuzzy de etiqueta (sin subcadenas engañosas)
        score_e = 0.0
        for et in etiquetas_obj:
            if e_dom == et:
                score_e = max(score_e, 1.0)
            elif _contiene_frase(e_dom, et):
                score_e = max(score_e, 0.9)
            elif equipo_obj and len(et) >= 5 and len(e_dom) >= 4 and not _tiene_conflicto_derbi(et, e_dom) and _contiene_frase(et, e_dom):
                score_e = max(score_e, 0.72)
            elif tipo == "texto" and len(et) >= 5 and len(e_dom) >= 4 and (et in e_dom or e_dom in et):
                score_e = max(score_e, 0.72)

        # 2. Similitud de equipo con soporte de alias e iniciales (ej. "Union Saint-Gilloise" -> "Royale Union SG")
        if equipo_obj and score_e < 0.85:
            sim = similitud_equipo(equipo_obj, e_dom)
            if sim >= 0.55:
                score_e = max(score_e, sim)

        # Para handicap, si coincide tanto el equipo como el número exacto, dar prioridad máxima
        if tipo == "handicap" and equipo_obj:
            sim_h = similitud_equipo(equipo_obj, e_dom)
            num_obj = _extraer_numero_linea(objetivo.get("linea"))
            num_dom = _extraer_numero_linea(e_dom)
            if sim_h >= 0.55 and num_obj is not None and num_dom is not None and abs(num_obj - num_dom) <= 1e-6:
                score_e = max(score_e, 0.96)

        # 3. Respaldo posicional dentro del mercado correcto (ej. 1X2 botón 2 de 3 = visitante)
        pos_dom = op.get("pos_en_mercado")
        tot_dom = op.get("total_en_mercado")
        if score_m >= 0.5 and pos_dom is not None and tot_dom in pos_map and pos_map[tot_dom] == pos_dom:
            if tipo in ("1x2", "dnb", "doble_oportunidad", "btts"):
                score_e = max(score_e, 0.88)

        if score_e <= 0:
            continue

        total = score_e + score_m
        if total > mejor_score:
            mejor_score = total
            mejor = op

    return mejor if mejor_score >= 0.65 else None


_MERCADOS_RAPIDOS_1X2 = {
    "1x2",
    "winner",
    "ganador",
    "resultado",
    "moneyline",
    "winner (incl. overtime)",
    "ganador (incl. prorroga)",
    "ganador (incl. tiempo extra)",
    "ganador (incl. entradas extra)",
    "winner (incl. extra innings)",
}


def elegir_boton_rapido_lista(objetivo: dict, tarjeta: dict) -> dict | None:
    """
    Si objetivo es 1x2/ganador de partido completo y la fila de #/live o #/coupon/66/1 muestra
    las columnas de 1x2, devuelve el botón inline exacto para seleccionarlo en 1 clic sin abrir ficha.
    """
    if not isinstance(objetivo, dict) or not isinstance(tarjeta, dict):
        return None
    if objetivo.get("tipo") != "1x2" or objetivo.get("periodo", "full") != "full":
        return None

    m_hdr = normalizar(tarjeta.get("mercado_header") or "")
    cols_norm = [normalizar(c) for c in (tarjeta.get("cols_header") or []) if normalizar(c)]
    hdr_ok = (not m_hdr) or (m_hdr in _MERCADOS_RAPIDOS_1X2)
    cols_ok = (
        (not cols_norm)
        or (cols_norm[:3] in (["1", "empate", "2"], ["1", "draw", "2"], ["1", "x", "2"]))
        or (cols_norm[:2] == ["1", "2"])
    )
    if not hdr_ok or not cols_ok:
        return None

    botones = tarjeta.get("botones") or []
    equipos = [str(e).strip() for e in (tarjeta.get("equipos") or []) if str(e).strip()]
    if not botones:
        return None

    idx_btn = -1
    etiqueta = ""
    if objetivo.get("lado") == "empate":
        if len(botones) != 3:
            return None
        idx_btn = 1
        etiqueta = "Empate"
    else:
        equipo_obj = str(objetivo.get("equipo") or "").strip()
        if not equipo_obj or len(equipos) < 2:
            return None
        s0 = similitud_equipo(equipo_obj, equipos[0])
        s1 = similitud_equipo(equipo_obj, equipos[1])
        if s0 >= 0.55 and s0 > s1:
            idx_btn = 0
            etiqueta = equipos[0]
        elif s1 >= 0.55 and s1 > s0:
            if len(botones) == 3:
                idx_btn = 2
            elif len(botones) == 2:
                idx_btn = 1
            else:
                return None
            etiqueta = equipos[1]
        else:
            return None

    if idx_btn < 0 or idx_btn >= len(botones):
        return None
    btn = botones[idx_btn]
    if not isinstance(btn, dict) or btn.get("disabled"):
        return None
    cuota_txt = str(btn.get("texto") or "").strip()
    if parsear_cuota_decimal(cuota_txt) is None:
        return None

    idx_tarjeta = int(tarjeta.get("idx", 0))
    return {
        "idx_tarjeta": idx_tarjeta,
        "idx_btn": idx_btn,
        "attr": btn.get("attr") or f"{idx_tarjeta}-{idx_btn}",
        "mercado": tarjeta.get("mercado_header") or "1x2",
        "etiqueta": etiqueta,
        "cuota": cuota_txt,
    }

