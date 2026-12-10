# -*- coding: utf-8 -*-
"""
Emparejador de partidos y mercados para KingDeportes (Altenar).
Funciones puras sin navegador para poder probarlas con pytest.
"""
from __future__ import annotations

import re
import unicodedata


PALABRAS_RUIDO = {
    "fc", "cf", "sc", "ac", "cd", "ud", "sd", "rc", "rcd", "ca", "club",
    "de", "del", "la", "el", "los", "las", "the", "united", "city", "real",
    "atletico", "sporting", "deportivo", "vs", "v", "u20", "u21", "u23",
}


def normalizar(texto: str) -> str:
    """Minúsculas, sin tildes ni símbolos extraños."""
    if not texto:
        return ""
    s = unicodedata.normalize("NFKD", str(texto))
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.lower()
    s = re.sub(r"[^a-z0-9.+/-]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def separar_equipos(evento: str) -> tuple[str, str]:
    """Separa 'Equipo A vs Equipo B' o 'Equipo A - Equipo B' en (local, visitante)."""
    if not evento:
        return "", ""
    partes = re.split(r"\s+(?:vs\.?|v\.?|contra)\s+|\s+[–—-]\s+", str(evento).strip(), maxsplit=1, flags=re.I)
    if len(partes) == 2:
        return partes[0].strip(), partes[1].strip()
    return str(evento).strip(), ""


def terminos_busqueda(evento: str) -> list[str]:
    """Devuelve términos ordenados para buscar el partido en la caja de búsqueda de KingDeportes."""
    local, visita = separar_equipos(evento)
    candidatos = []
    for eq in (local, visita):
        if not eq:
            continue
        limpio = re.sub(r"\([^)]*\)", "", eq).strip()
        if limpio:
            candidatos.append(limpio)
        palabras = [p for p in normalizar(limpio).split() if len(p) >= 4 and p not in PALABRAS_RUIDO]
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
    """Tokens representativos de un equipo."""
    toks = [t for t in normalizar(nombre).split() if len(t) >= 3]
    filtrados = [t for t in toks if t not in PALABRAS_RUIDO]
    return set(filtrados or toks)


def puntaje_partido(evento_buscado: str, equipos_candidato: list[str]) -> float:
    """Devuelve un puntaje 0..1 indicando qué tan bien coincide un partido candidato."""
    local, visita = separar_equipos(evento_buscado)
    texto_cand = normalizar(" ".join(equipos_candidato))
    toks_cand = set(texto_cand.split())
    if not texto_cand:
        return 0.0

    def match_uno(eq: str) -> float:
        if not eq:
            return 0.0
        n = normalizar(eq)
        if n and n in texto_cand:
            return 1.0
        toks = tokens_equipo(eq)
        if not toks:
            return 0.0
        aciertos = sum(1 for t in toks if t in toks_cand or any(t in c or c in t for c in toks_cand if len(c) >= 4))
        return aciertos / len(toks)

    p1 = match_uno(local)
    p2 = match_uno(visita) if visita else p1
    if visita:
        if p1 == 0 or p2 == 0:
            return (p1 + p2) * 0.25
        return (p1 + p2) / 2.0
    return p1


def interpretar_seleccion(seleccion: str, evento: str = "") -> dict:
    """
    Traduce la selección en texto libre (español o inglés) a un objetivo estructurado
    para buscar el botón exacto dentro de la ficha del partido en KingDeportes (Altenar).
    """
    raw = str(seleccion or "").strip()
    n = normalizar(raw)
    local, visita = separar_equipos(evento)

    # 1. Totales (Over / Under / Más de / Menos de)
    m_over = re.search(r"(?:over|mas de|mas|\+|o)\s*(\d+(?:[.,]\d+)?)", n)
    m_under = re.search(r"(?:under|menos de|menos|u)\s*(\d+(?:[.,]\d+)?)", n)
    if re.search(r"\b(over|mas de|mas)\b", n) and m_over:
        linea = m_over.group(1).replace(",", ".")
        return {
            "tipo": "total",
            "direccion": "over",
            "linea": linea,
            "mercados": ["total", "totales", "goals", "goles"],
            "etiquetas": [f"over {linea}", f"mas de {linea}", f"mas {linea}", f"+{linea}"],
        }
    if re.search(r"\b(under|menos de|menos)\b", n) and m_under:
        linea = m_under.group(1).replace(",", ".")
        return {
            "tipo": "total",
            "direccion": "under",
            "linea": linea,
            "mercados": ["total", "totales", "goals", "goles"],
            "etiquetas": [f"under {linea}", f"menos de {linea}", f"menos {linea}", f"-{linea}"],
        }

    # 2. Ambos equipos marcan (BTTS)
    if any(k in n for k in ("ambos marcan", "ambos anotan", "btts", "both teams to score", "gg", "ng")):
        es_no = bool(re.search(r"\b(no|ng)\b", n))
        return {
            "tipo": "btts",
            "valor": "no" if es_no else "si",
            "mercados": ["both teams to score", "ambos equipos marcan", "ambos marcan", "gg/ng"],
            "etiquetas": ["no"] if es_no else ["yes", "si"],
        }

    # 3. Doble oportunidad (1X, X2, 12)
    m_dc = re.search(r"\b(1x|x2|12)\b", n)
    if m_dc or "doble oportunidad" in n or "double chance" in n:
        cod = m_dc.group(1) if m_dc else ""
        etiquetas = [cod] if cod else []
        if cod == "1x" and local:
            etiquetas.extend([f"{normalizar(local)} or draw", f"{normalizar(local)} o empate"])
        elif cod == "x2" and visita:
            etiquetas.extend([f"draw or {normalizar(visita)}", f"empate o {normalizar(visita)}"])
        return {
            "tipo": "doble_oportunidad",
            "codigo": cod,
            "mercados": ["double chance", "doble oportunidad"],
            "etiquetas": etiquetas,
        }

    # 4. Empate (Draw / X)
    if n in ("empate", "draw", "x") or re.search(r"\b(empate|draw)\b", n):
        return {
            "tipo": "1x2",
            "lado": "empate",
            "mercados": ["1x2", "resultado del partido", "match result", "moneyline", "ganador"],
            "etiquetas": ["draw", "empate", "x"],
        }

    # 5. Ganador (1X2 / Moneyline / nombre del equipo)
    if local and puntaje_partido(local, [raw]) >= 0.5:
        return {
            "tipo": "1x2",
            "lado": "local",
            "mercados": ["1x2", "resultado del partido", "match result", "moneyline", "winner", "ganador"],
            "etiquetas": [normalizar(local), "1"],
        }
    if visita and puntaje_partido(visita, [raw]) >= 0.5:
        return {
            "tipo": "1x2",
            "lado": "visita",
            "mercados": ["1x2", "resultado del partido", "match result", "moneyline", "winner", "ganador"],
            "etiquetas": [normalizar(visita), "2"],
        }

    # Genérico: buscar por coincidencia textual directa en la etiqueta del botón
    return {
        "tipo": "texto",
        "mercados": [],
        "etiquetas": [n],
    }


def elegir_opcion_mercado(objetivo: dict, opciones: list[dict]) -> dict | None:
    """
    Dada una lista de opciones leídas del DOM:
      [{"mercado": "Total", "etiqueta": "Over 2.5", "cuota": "-110", "indice": 0}, ...]
    devuelve la mejor coincidencia o None.
    """
    mercados_obj = [normalizar(m) for m in objetivo.get("mercados") or []]
    etiquetas_obj = [normalizar(e) for e in objetivo.get("etiquetas") or [] if e]
    if not etiquetas_obj:
        return None

    mejor = None
    mejor_score = 0.0

    for op in opciones:
        m_dom = normalizar(op.get("mercado", ""))
        e_dom = normalizar(op.get("etiqueta", ""))
        if not e_dom:
            continue

        # Coincidencia de etiqueta
        score_e = 0.0
        for et in etiquetas_obj:
            if e_dom == et:
                score_e = max(score_e, 1.0)
            elif et in e_dom or e_dom in et:
                # Evitar que "no" coincida dentro de "norwich" o "over 2.5" dentro de "over 12.5"
                if re.search(rf"(?:^|\s){re.escape(et)}(?:$|\s)", e_dom):
                    score_e = max(score_e, 0.85)
                elif len(et) >= 5 and (et in e_dom or e_dom in et):
                    score_e = max(score_e, 0.65)

        if score_e <= 0:
            continue

        # Bono por mercado compatible (evita elegir "Over 2.5" de 1er tiempo si existe Total del partido)
        score_m = 0.0
        if mercados_obj:
            if any(m_dom == m for m in mercados_obj):
                score_m = 0.5
            elif any(m in m_dom for m in mercados_obj):
                score_m = 0.3
            # Penalizar mercados de 1ª mitad / 2ª mitad / corners si no se pidieron
            if any(x in m_dom for x in ("1st half", "2nd half", "1er tiempo", "2do tiempo", "corner", "card", "tarjeta", "mitad")):
                score_m -= 0.4

        total = score_e + score_m
        if total > mejor_score:
            mejor_score = total
            mejor = op

    return mejor if mejor_score >= 0.6 else None
