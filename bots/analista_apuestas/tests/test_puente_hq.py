# -*- coding: utf-8 -*-
"""Tests del puente opcional de Analista de apuestas con HeadQuarters (Supabase) y despliegue en nube."""
import os
import sys

CARPETA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if CARPETA not in sys.path:
    sys.path.insert(0, CARPETA)

from puente_hq import BOT_ID, PuenteHQ, construir_fila_senal  # noqa: E402


def test_puente_inactivo_sin_claves(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    p = PuenteHQ({})
    assert not p.activo
    assert p.latir() is False
    assert p.subir_senal({"clave_unica": "x"}) is False
    assert p.leer_comandos_pendientes() == []


def test_puente_activo_desde_env(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://ejemplo.supabase.co/")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "clave-de-prueba-no-real")
    p = PuenteHQ({}, version="1.1.0")
    assert p.activo
    assert p.url == "https://ejemplo.supabase.co"
    assert p.version == "1.1.0"


def test_construir_fila_senal():
    fila = construir_fila_senal(
        clave="racing|burgos|total|under|2.5",
        pick={"tipo": "simple"},
        c={"cuota": 1.82, "p": 0.61, "p_mercado": 0.56, "ev": 0.1102, "conf": 8, "veredicto": "BUENA", "stake": 2.0},
        an={"resumen": "Under sólido", "razones": ["xG bajo"], "riesgos": ["Balón parado"]},
        origen="grupo",
        grupo="APUESTAS VIP",
        tipster="Tipster1",
        evento="Racing vs Burgos",
        deporte="Fútbol",
        seleccion="Menos de 2.5 goles",
    )
    assert fila["clave_unica"] == "racing|burgos|total|under|2.5"
    assert fila["bot_id"] == BOT_ID
    assert fila["veredicto"] == "BUENA"
    assert fila["cuota"] == 1.82
    assert fila["stake"] == 2.0
    assert fila["razones"] == ["xG bajo"]


def test_archivos_despliegue_nube_existen():
    for nombre in ("Dockerfile", "generar_sesion.py", "DESPLEGAR_NUBE.md", "puente_hq.py"):
        assert os.path.isfile(os.path.join(CARPETA, nombre)), f"Falta {nombre} en bots/analista_apuestas/"


def test_grupos_ids_y_propios_en_hq():
    with open(os.path.join(CARPETA, "bot.py"), encoding="utf-8") as f:
        b_txt = f.read()
    assert "GRUPOS_IDS" in b_txt and "PALABRAS_GRUPOS" in b_txt and "leer_grupos_activos" in b_txt
    with open(os.path.join(CARPETA, "propios.py"), encoding="utf-8") as f:
        p_txt = f.read()
    assert "self.puente.subir_senal" in p_txt
    assert PuenteHQ({}).leer_grupos_activos() == []
    assert PuenteHQ({}).actualizar_resultado("clave", "GANADA", "2-1") is False
    assert PuenteHQ({}).subir_avatar_grupo(999, b"img") is None
    with open(os.path.join(CARPETA, "resultados.py"), encoding="utf-8") as f:
        r_txt = f.read()
    assert "actualizar_resultado" in r_txt

    fila_con_avatar = construir_fila_senal(
        clave="a|b|c",
        pick={},
        c={},
        an={},
        origen="grupo",
        grupo="TipsAnalistas",
        tipster="",
        evento="A vs B",
        deporte="Fútbol",
        seleccion="Over 2.5",
        avatar_url="https://ejemplo.supabase.co/storage/v1/object/public/avatares-grupos/-100123.jpg",
    )
    assert fila_con_avatar["avatar_url"].endswith("-100123.jpg")


