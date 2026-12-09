import datetime as dt
import json
import os
import re
import sys

AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, AQUI)

import comprobar  # noqa: E402

RESP = """Aquí tienes:
===BLOQUE 1===
"¡Excelente! ✅ Todo listo. ⚽️ Real Madrid vs. Sevilla 📈 Jugada: Más de 2.5 goles"
===BLOQUE 2===
otro
===BLOQUE 3===
1️⃣ paso
===DATOS===
{"local":"Real Madrid","visitante":"Sevilla","liga":"LaLiga","mercado":"Más de 2.5","tipo":"over","linea":2.5,"fecha":"2026-12-08","dudas":""}
"""


def test_partir_solo_bloque1_y_datos():
    r = comprobar.partir(RESP)
    assert "Real Madrid" in r["bloque1"] and "paso" not in r["bloque1"]
    assert r["datos"]["tipo"] == "over" and r["datos"]["linea"] == 2.5
    assert set(r) == {"bloque1", "datos"}


def test_lecturas_coinciden_o_no():
    a = comprobar.partir(RESP)
    b = comprobar.partir(RESP.replace("Real Madrid", "Real Madrid CF"))
    c = comprobar.partir(RESP.replace('"linea":2.5', '"linea":3.5'))
    assert comprobar.elegir_lectura([a, b])[0] is a
    elegida, motivo = comprobar.elegir_lectura([a, c])
    assert elegida is None and "no coinciden" in motivo
    assert comprobar.elegir_lectura([a])[0] is None


def _falso(eq, inicio="2026-12-08T20:00Z"):
    return lambda L, V, ds: {"fuente": "ESPN", "p": 1, "eq": eq, "inicio": inicio, "espn_id": "1"}


def test_revisar_verificada_y_dudosa():
    a = comprobar.partir(RESP)
    hoy = dt.date(2026, 12, 8)
    ok = comprobar.revisar(a, hoy, _falso(("Real Madrid", "Sevilla FC")))
    assert ok["estado"] == "verificada" and ok["dudas"] == [] and ok["mensaje"]
    no = comprobar.revisar(a, hoy, lambda L, V, ds: None)
    assert no["estado"] == "dudosa" and "ESPN" in no["dudas"][0]
    otro = comprobar.revisar(a, hoy, _falso(("Real Betis", "Sevilla FC")))
    assert otro["estado"] == "dudosa"
    cuota2 = comprobar.revisar(comprobar.partir(RESP.replace('"linea":2.5', '"linea":185')), hoy, _falso(("Real Madrid", "Sevilla")))
    assert cuota2["estado"] == "dudosa"


def test_fecha_inventada_usa_hoy():
    assert comprobar.dias_de("2023-01-01", dt.date(2026, 12, 8))[0] == dt.date(2026, 12, 8)
    assert comprobar.dias_de("2026-12-09", dt.date(2026, 12, 8))[0] == dt.date(2026, 12, 9)


def test_decidir():
    d = comprobar.decidir
    assert d("over", 2.5, 2, 1) == "ganada" and d("over", 2.5, 1, 1) == "perdida"
    assert d("under", 2, 1, 1) == "nula" and d("under", 2.5, 1, 1) == "ganada"
    assert d("ganador_local", None, 2, 0) == "ganada" and d("empate", None, 1, 2) == "perdida"
    assert d("ambos_marcan", None, 1, 1) == "ganada" and d("ambos_no", None, 1, 0) == "ganada"
    assert d("doble_visitante", None, 1, 1) == "ganada" and d("otro", None, 1, 1) is None


def test_puertos_de_asignador_prohibidos():
    src = open(os.path.join(AQUI, "navegador.py"), encoding="utf-8").read()
    assert "PUERTOS_PROHIBIDOS = {9301, 9302, 9333}" in src
    cfg = json.load(open(os.path.join(AQUI, "config.example.json"), encoding="utf-8"))
    assert cfg["puerto_chrome"] not in (9301, 9302, 9333)
    assert "remote-allow-origins=*" not in src


def test_no_importa_asignador_ni_apis_de_pago():
    for f in ("lector.py", "navegador.py", "comprobar.py", "subir.py"):
        src = open(os.path.join(AQUI, f), encoding="utf-8").read()
        assert not re.search(r"^\s*(import|from)\s+(jugada_dia|main|openai|anthropic)\b", src, re.M), f
        assert "perfil_whatsapp" not in src, f


def test_sin_claves_en_el_repo():
    cfg = json.load(open(os.path.join(AQUI, "config.example.json"), encoding="utf-8"))
    assert cfg["supabase_clave_servicio"] == "" and cfg["supabase_url"] == ""
