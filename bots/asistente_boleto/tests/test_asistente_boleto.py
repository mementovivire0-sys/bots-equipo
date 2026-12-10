# -*- coding: utf-8 -*-
"""Tests del Asistente de Boleto · KingDeportes."""
import os
import sys

CARPETA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if CARPETA not in sys.path:
    sys.path.insert(0, CARPETA)

from emparejador import (  # noqa: E402
    elegir_opcion_mercado,
    interpretar_seleccion,
    puntaje_partido,
    separar_equipos,
    terminos_busqueda,
)
from puente_supabase import PuenteSupabase  # noqa: E402


def test_separar_equipos_y_terminos():
    assert separar_equipos("Real Madrid vs Barcelona") == ("Real Madrid", "Barcelona")
    assert separar_equipos("Boca Raton FC - Miami FC U20") == ("Boca Raton FC", "Miami FC U20")
    terms = terminos_busqueda("Real Madrid vs FC Barcelona")
    assert "Real Madrid" in terms and "FC Barcelona" in terms


def test_puntaje_partido():
    assert puntaje_partido("Real Madrid vs Barcelona", ["Real Madrid", "FC Barcelona"]) >= 0.8
    assert puntaje_partido("Real Madrid vs Barcelona", ["Arsenal", "Chelsea"]) < 0.3


def test_interpretar_y_elegir_over_under():
    obj = interpretar_seleccion("Más de 2.5 goles", "Arsenal vs Chelsea")
    assert obj["tipo"] == "total" and obj["direccion"] == "over" and obj["linea"] == "2.5"
    opciones = [
        {"indice": 0, "mercado": "1st half - Total", "etiqueta": "Over 2.5", "cuota": "+300"},
        {"indice": 1, "mercado": "Total", "etiqueta": "Over 2.5", "cuota": "-110"},
        {"indice": 2, "mercado": "Total", "etiqueta": "Under 2.5", "cuota": "-110"},
    ]
    elegida = elegir_opcion_mercado(obj, opciones)
    assert elegida is not None and elegida["indice"] == 1


def test_interpretar_y_elegir_btts_y_1x2():
    obj_btts = interpretar_seleccion("Ambos marcan: Sí", "Lyon vs Betis")
    assert obj_btts["tipo"] == "btts" and obj_btts["valor"] == "si"
    opciones = [
        {"indice": 0, "mercado": "1x2", "etiqueta": "Lyon", "cuota": "+120"},
        {"indice": 1, "mercado": "1x2", "etiqueta": "Draw", "cuota": "+240"},
        {"indice": 2, "mercado": "Both teams to score", "etiqueta": "Yes", "cuota": "-125"},
        {"indice": 3, "mercado": "Both teams to score", "etiqueta": "No", "cuota": "+105"},
    ]
    assert elegir_opcion_mercado(obj_btts, opciones)["indice"] == 2
    obj_1x2 = interpretar_seleccion("Gana Lyon", "Lyon vs Betis")
    assert elegir_opcion_mercado(obj_1x2, opciones)["indice"] == 0


def test_nunca_pulsa_boton_final_de_apuesta():
    # A001: kingdeportes.py jamás debe llamar .click() sobre PlaceBetButton
    with open(os.path.join(CARPETA, "kingdeportes.py"), encoding="utf-8") as f:
        codigo = f.read()
    assert "btn_final.click" not in codigo
    assert "SEL_PLACE_BET).first.click" not in codigo


def test_puente_inactivo_sin_claves(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    p = PuenteSupabase({})
    assert not p.activo
    assert p.latir() is False
    assert p.leer_ordenes_pendientes() == []
    assert p.actualizar_orden("id-1", "en_proceso") is False


def test_compatibilidad_python_39():
    # A004: todos los módulos deben declarar future annotations para funcionar en Python 3.9 (macOS)
    for nombre in ("asistente.py", "emparejador.py", "kingdeportes.py", "puente_supabase.py"):
        with open(os.path.join(CARPETA, nombre), encoding="utf-8") as f:
            txt = f.read()
        assert "from __future__ import annotations" in txt, f"Falta future annotations en {nombre}"

