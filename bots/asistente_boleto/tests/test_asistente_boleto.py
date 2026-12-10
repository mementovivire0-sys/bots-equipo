# -*- coding: utf-8 -*-
"""Tests del Asistente de Boleto · KingDeportes."""
import os
import sys

CARPETA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if CARPETA not in sys.path:
    sys.path.insert(0, CARPETA)

from emparejador import (  # noqa: E402
    dividir_combinada,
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


def test_puntaje_partido_y_abreviaturas():
    assert puntaje_partido("Real Madrid vs Barcelona", ["Real Madrid", "FC Barcelona"]) >= 0.8
    assert puntaje_partido("Lyon vs Union Saint-Gilloise", ["Olympique Lyon", "Royale Union SG"]) >= 0.7
    assert puntaje_partido("Real Madrid vs Barcelona", ["Arsenal", "Chelsea"]) < 0.3


def test_gana_equipo_abreviado_y_respaldo_posicional():
    # Caso real que falló en v1.0: "Gana Union Saint-Gilloise" vs botón "Royale Union SG"
    obj = interpretar_seleccion("Gana Union Saint-Gilloise", "Lyon vs Union Saint-Gilloise")
    assert obj["tipo"] == "1x2" and obj["lado"] == "visita"
    opciones = [
        {"indice": 0, "mercado": "1x2", "etiqueta": "Olympique Lyon", "cuota": "-130", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 1, "mercado": "1x2", "etiqueta": "Draw", "cuota": "+260", "pos_en_mercado": 1, "total_en_mercado": 3},
        {"indice": 2, "mercado": "1x2", "etiqueta": "Royale Union SG", "cuota": "+340", "pos_en_mercado": 2, "total_en_mercado": 3},
    ]
    elegida = elegir_opcion_mercado(obj, opciones)
    assert elegida is not None and elegida["indice"] == 2

    # Incluso si el botón solo dice "2" o nombre raro, el respaldo posicional lo encuentra en 1x2
    opciones_num = [
        {"indice": 0, "mercado": "Resultado del partido", "etiqueta": "Local", "cuota": "1.75", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 1, "mercado": "Resultado del partido", "etiqueta": "Empate", "cuota": "3.60", "pos_en_mercado": 1, "total_en_mercado": 3},
        {"indice": 2, "mercado": "Resultado del partido", "etiqueta": "USG", "cuota": "4.40", "pos_en_mercado": 2, "total_en_mercado": 3},
    ]
    assert elegir_opcion_mercado(obj, opciones_num)["indice"] == 2


def test_dnb_y_doble_oportunidad():
    obj_dnb = interpretar_seleccion("Preston - Apuesta sin Empate", "Preston vs Portsmouth")
    assert obj_dnb["tipo"] == "dnb" and obj_dnb["lado"] == "local"
    ops_dnb = [
        {"indice": 4, "mercado": "Draw no bet", "etiqueta": "Preston North End", "cuota": "-140", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 5, "mercado": "Draw no bet", "etiqueta": "Portsmouth", "cuota": "+110", "pos_en_mercado": 1, "total_en_mercado": 2},
    ]
    assert elegir_opcion_mercado(obj_dnb, ops_dnb)["indice"] == 4

    obj_dc = interpretar_seleccion("Real Madrid o empate", "Arsenal vs Real Madrid")
    assert obj_dc["tipo"] == "doble_oportunidad" and obj_dc["codigo"] == "x2"
    ops_dc = [
        {"indice": 0, "mercado": "Double chance", "etiqueta": "Arsenal or Draw", "cuota": "-250", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 1, "mercado": "Double chance", "etiqueta": "Arsenal or Real Madrid", "cuota": "-300", "pos_en_mercado": 1, "total_en_mercado": 3},
        {"indice": 2, "mercado": "Double chance", "etiqueta": "Draw or Real Madrid", "cuota": "-120", "pos_en_mercado": 2, "total_en_mercado": 3},
    ]
    assert elegir_opcion_mercado(obj_dc, ops_dc)["indice"] == 2


def test_totales_goles_corners_y_handicap():
    obj = interpretar_seleccion("Más de 2.5 goles", "Arsenal vs Chelsea")
    assert obj["tipo"] == "total" and obj["subtipo"] == "goles" and obj["linea"] == "2.5"
    opciones = [
        {"indice": 0, "mercado": "1st half - Total", "etiqueta": "Over 2.5", "cuota": "+300", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 1, "mercado": "Total", "etiqueta": "Over 2.5", "cuota": "-110", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 2, "mercado": "Total", "etiqueta": "Under 2.5", "cuota": "-110", "pos_en_mercado": 1, "total_en_mercado": 2},
    ]
    assert elegir_opcion_mercado(obj, opciones)["indice"] == 1

    obj_c = interpretar_seleccion("Over 8.5 corners Borussia Dortmund vs. Inter", "Borussia Dortmund vs Inter Milan")
    assert obj_c["tipo"] == "total" and obj_c["subtipo"] == "corners" and obj_c["linea"] == "8.5"
    ops_c = [
        {"indice": 0, "mercado": "Total", "etiqueta": "Over 8.5", "cuota": "+900", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 1, "mercado": "Total corners", "etiqueta": "Over 8.5", "cuota": "-135", "pos_en_mercado": 0, "total_en_mercado": 2},
    ]
    assert elegir_opcion_mercado(obj_c, ops_c)["indice"] == 1

    obj_ah = interpretar_seleccion("Celta Vigo +0.5", "Marseille vs Celta Vigo")
    assert obj_ah["tipo"] == "handicap" and obj_ah["lado"] == "visita" and obj_ah["linea"] == "+0.5"
    ops_ah = [
        {"indice": 0, "mercado": "Asian handicap", "etiqueta": "Marseille -0.5", "cuota": "-110", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 1, "mercado": "Asian handicap", "etiqueta": "Celta Vigo +0.5", "cuota": "-110", "pos_en_mercado": 1, "total_en_mercado": 2},
    ]
    assert elegir_opcion_mercado(obj_ah, ops_ah)["indice"] == 1


def test_interpretar_y_elegir_btts():
    obj_btts = interpretar_seleccion("Ambos marcan: Sí", "Lyon vs Betis")
    assert obj_btts["tipo"] == "btts" and obj_btts["valor"] == "si"
    opciones = [
        {"indice": 0, "mercado": "1x2", "etiqueta": "Lyon", "cuota": "+120", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 2, "mercado": "Both teams to score", "etiqueta": "Yes", "cuota": "-125", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 3, "mercado": "Both teams to score", "etiqueta": "No", "cuota": "+105", "pos_en_mercado": 1, "total_en_mercado": 2},
    ]
    assert elegir_opcion_mercado(obj_btts, opciones)["indice"] == 2


def test_dividir_combinada():
    patas = dividir_combinada(
        "Combinada de 3",
        "Over 9.5 corners PSV vs. Atletico Madrid + Mas de 9.5 remates a puerta LASK vs. Fenerbahce + Over 5.5 corners VfB Stuttgart vs. Lille",
    )
    assert len(patas) == 3
    assert "PSV" in patas[0]["evento"] and "9.5 corners" in patas[0]["seleccion"]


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


def test_leer_ejecucion(tmp_path, monkeypatch):
    from puente_supabase import leer_ejecucion
    monkeypatch.delenv("HQ_EJECUCION_ARCHIVO", raising=False)
    assert leer_ejecucion() == {"modo": "manual"}
    archivo = tmp_path / "ejecucion.json"
    archivo.write_text('{"modo":"automatico","estado":"al_dia","version":"1.1.1"}', encoding="utf-8")
    monkeypatch.setenv("HQ_EJECUCION_ARCHIVO", str(archivo))
    assert leer_ejecucion()["modo"] == "automatico"

