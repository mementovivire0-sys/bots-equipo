# -*- coding: utf-8 -*-
"""
Tests del Espejo en vivo (extensión «HQ Espejo» + /analitica/espejo + espejo_hq.sql). Aviso A004.

Cuidan lo que no se puede romper:
  - la extensión solo entra en Flashscore y WhoScored (y habla solo con Supabase): nada de historial,
    pestañas, cookies ni «todas las webs» (privacidad, igual que A002),
  - la extensión no hace peticiones propias a esas webs: solo lee la página que abrió el humano,
  - la base: RLS activo, escritura solo por espejo_subir() con llave (hash), funciones blindadas,
  - el panel lee con sesión y no lleva la clave service_role,
  - las funciones puras (comun.js) pasan sus pruebas en Node (si hay Node en la máquina).
"""
import json
import os
import re
import shutil
import subprocess

DASH = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = os.path.join(DASH, "extension_espejo")
PANEL = os.path.join(DASH, "panel")


def _leer(*partes):
    with open(os.path.join(*partes), encoding="utf-8") as f:
        return f.read()


def test_existen_los_archivos():
    for n in ("manifest.json", "comun.js", "lector_flashscore.js", "lector_whoscored.js", "fondo.js", "ventana.html",
              "ventana.js", "ventana.css", "LEEME.md", "iconos/hq16.png", "iconos/hq48.png", "iconos/hq128.png"):
        assert os.path.isfile(os.path.join(EXT, n)), "Falta extension_espejo/%s" % n
    for r in ("app/analitica/espejo/page.js", "components/EspejoPartido.jsx", "lib/espejo_hq.js"):
        assert os.path.isfile(os.path.join(PANEL, r)), "Falta panel/%s" % r
    assert os.path.isfile(os.path.join(DASH, "supabase", "espejo_hq.sql"))


def test_permisos_minimos_de_la_extension():
    m = json.loads(_leer(EXT, "manifest.json"))
    assert m["manifest_version"] == 3
    assert set(m.get("permissions", [])) <= {"storage", "alarms"}, "Permisos de más: %s" % m.get("permissions")
    assert m.get("host_permissions") == ["https://*.supabase.co/*"]
    for cs in m["content_scripts"]:
        for patron in cs["matches"]:
            assert re.match(r"^https://(www\.)?(flashscore\.[a-z.]+|whoscored\.com)/\*$", patron), \
                "La extensión solo puede entrar en Flashscore/WhoScored: %s" % patron
        assert cs["js"][0] == "comun.js"
    texto = json.dumps(m)
    for prohibido in ("<all_urls>", "history", "cookies", "webRequest", "\"tabs\"", "debugger", "scripting"):
        assert prohibido not in texto, "Permiso prohibido en la extensión: %s" % prohibido


def test_lectores_no_piden_nada_por_su_cuenta():
    for n in ("comun.js", "lector_flashscore.js", "lector_whoscored.js", "buscador_flashscore.js"):
        js = _leer(EXT, n)
        assert not re.search(r"\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|new Image\(", js), \
            "%s no debe hacer peticiones: solo lee la página abierta" % n
    # Solo fondo.js y ventana.js hablan con Supabase (y con nada más).
    for n in ("fondo.js", "ventana.js"):
        js = _leer(EXT, n)
        for url in re.findall(r"fetch\(`([^`]+)`", js):
            assert url.startswith("${conexion.u}/rest/v1/rpc/espejo_") or url.startswith("${c.u}/rest/v1/rpc/espejo_"), url
    # Nada de resolver verificaciones / captchas.
    for n in os.listdir(EXT):
        if n.endswith(".js"):
            assert not re.search(r"captcha|turnstile|cf_clearance|challenge", _leer(EXT, n), re.I), n


def test_sql_seguro():
    sql = _leer(DASH, "supabase", "espejo_hq.sql")
    assert sql.count("enable row level security") == 2
    assert "for insert" not in sql and "for update" not in sql and "for all" not in sql, \
        "Nadie escribe directo: solo con espejo_subir()"
    for f in ("espejo_crear_llave", "espejo_subir", "espejo_probar"):
        bloque = sql[sql.index("function public.%s" % f):]
        bloque = bloque[: bloque.index("$$;")]
        assert "security definer" in bloque and "set search_path = ''" in bloque, f
    assert "llave_hash" in sql and "sha256(" in sql, "La llave se guarda solo como hash"
    assert "revoke all on function public.espejo_crear_llave(text) from public, anon" in sql
    assert "e.datos || excluded.datos" in sql, "Los datos se fusionan (no se pierden secciones)"
    assert "supabase_realtime" in sql


def test_sql_pedidos_seguro():
    """Pedidos del Analista (v0.18.0): la extensión solo toma y cierra con su llave; nadie escribe directo."""
    sql = _leer(DASH, "supabase", "espejo_pedidos.sql")
    assert "enable row level security" in sql
    assert re.findall(r"create policy[^;]*", sql) and all(" for select " in x for x in re.findall(r"create policy[^;]*", sql))
    for f in ("espejo_tomar_pedido", "espejo_cerrar_pedido"):
        bloque = sql[sql.index("function public.%s" % f):]
        bloque = bloque[: bloque.index("$$;")]
        assert "security definer" in bloque and "set search_path = ''" in bloque, f
        assert "llave_hash" in bloque and "Llave no válida" in bloque, "%s exige llave" % f
    assert "for update skip locked" in sql, "Un pedido no lo toman dos pestañas a la vez"
    assert "^flashscore:" in sql, "Solo se acepta un id de partido de Flashscore"


def test_buscador_solo_en_su_pestana():
    js = _leer(EXT, "buscador_flashscore.js")
    assert 'tipo: "mi_pedido"' in js, "Solo actúa si fondo.js le dio un pedido a esa pestaña"
    fondo = _leer(EXT, "fondo.js")
    assert "p.tabId === tabId" in fondo and "active: false" in fondo, "Pestaña de fondo y solo la suya"


def test_panel_con_sesion_y_sin_service_role():
    for r in ("app/analitica/espejo/page.js", "components/EspejoPartido.jsx", "lib/espejo_hq.js"):
        txt = _leer(PANEL, r)
        assert "service_role" not in txt.replace("clave *service_role*", "").replace("<i>service_role</i>", ""), r
        assert not re.search(r"fetch\([^)]*(flashscore|whoscored)", txt, re.I), "HQ no entra en esas webs: %s" % r
    lib = _leer(PANEL, "lib/espejo_hq.js")
    assert 'from("espejo_partidos")' in lib and "espejo_crear_llave" in lib and "HQESPEJO1." in lib
    nav = json.loads(_leer(PANEL, "lib", "navegacion.json"))
    assert any(i["href"] == "/analitica/espejo" for i in nav["principal"] + nav.get("canales", []))


def test_formato_del_codigo_igual_en_hq_y_extension():
    assert "HQESPEJO1." in _leer(EXT, "ventana.js")
    assert "HQESPEJO1." in _leer(PANEL, "lib", "espejo_hq.js")


def test_funciones_puras_en_node():
    node = shutil.which("node")
    if not node:
        import pytest
        pytest.skip("Node no está instalado aquí")
    r = subprocess.run([node, os.path.join(EXT, "pruebas", "prueba_node.js")], capture_output=True, text=True, encoding="utf-8")
    assert r.returncode == 0, r.stdout + r.stderr
