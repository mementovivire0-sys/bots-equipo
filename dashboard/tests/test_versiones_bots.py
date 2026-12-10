# -*- coding: utf-8 -*-
"""HQ → Bots: versión de cada bot, aviso de atrasado y actualizador automático (dashboard 0.20.0).

Cuidan que HQ no se invente avisos (falsos positivos) ni se calle un bot atrasado (falsos negativos):
la lógica pura de panel/lib/versiones_bots.js se prueba en Node (si hay Node en la máquina).
"""
import os
import shutil
import subprocess

DASH = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PANEL = os.path.join(DASH, "panel")


def _leer(*partes):
    with open(os.path.join(*partes), encoding="utf-8") as f:
        return f.read()


def test_pagina_bots_usa_las_versiones():
    txt = _leer(PANEL, "app", "bots", "page.js")
    assert "estadoVersionBot" in txt and "botsAtrasados" in txt
    assert "Atrasado" in txt


def test_sql_columna_ejecucion():
    for nombre in ("bots_ejecucion.sql", "bots_hq.sql"):
        assert "add column if not exists ejecucion jsonb" in _leer(DASH, "supabase", nombre)


def test_logica_en_node(tmp_path):
    node = shutil.which("node")
    if not node:
        return
    # copia como .mjs para que Node la lea como módulo sin depender de su versión
    copia = tmp_path / "versiones_bots.mjs"
    shutil.copy(os.path.join(PANEL, "lib", "versiones_bots.js"), copia)
    r = subprocess.run([node, os.path.join(DASH, "tests", "pruebas_js", "prueba_versiones_bots.mjs"), str(copia)],
                       capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stdout + r.stderr
    assert "OK" in r.stdout
