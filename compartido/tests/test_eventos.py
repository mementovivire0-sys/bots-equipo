"""Si estos tests fallan, el dashboard deja de entender a los bots."""
import json
import os

import pytest

from compartido.eventos import TIPOS, crear_evento, leer, publicar, validar

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EJEMPLOS = {
    "estado": {"vivo": True},
    "error": {"mensaje": "sin crédito de IA"},
    "pick": {"evento": "A vs B", "mercado": "h2h", "cuota": 2.1, "veredicto": "BUENA"},
    "resultado": {"pick_id": "x", "ganado": False},
    "operacion": {"simbolo": "XAUUSD", "lado": "compra", "lote": 0.01},
    "resumen": {"texto": "hoy 3/5"},
}


def test_hay_ejemplo_para_cada_tipo():
    assert set(EJEMPLOS) == set(TIPOS)


@pytest.mark.parametrize("tipo", sorted(EJEMPLOS))
def test_cada_tipo_valido(tipo):
    ev = crear_evento("analista_apuestas", "1.0.0", tipo, EJEMPLOS[tipo])
    assert validar(ev)


def test_schema_y_python_dicen_lo_mismo():
    schema = json.load(open(os.path.join(RAIZ, "contratos", "evento.schema.json"), encoding="utf-8"))
    assert set(schema["properties"]["tipo"]["enum"]) == set(TIPOS)
    assert set(schema["required"]) == set(crear_evento("otro", "0.1.0", "estado", {"vivo": True}))


@pytest.mark.parametrize("cambio", [
    {"bot": "desconocido"}, {"tipo": "raro"}, {"version_bot": "v1"}, {"ts": "ayer"},
    {"ts": "2026-12-07T10:00:00"}, {"datos": {"vivo": "si"}}, {"extra": 1},
])
def test_eventos_invalidos(cambio):
    ev = crear_evento("copytrading", "0.1.0", "estado", {"vivo": True})
    ev.update(cambio)
    with pytest.raises(ValueError):
        validar(ev)


def test_publicar_y_leer(tmp_path):
    a = crear_evento("copytrading", "0.1.0", "operacion", EJEMPLOS["operacion"])
    b = crear_evento("analista_apuestas", "1.0.0", "pick", EJEMPLOS["pick"])
    assert publicar(a, tmp_path) and publicar(b, tmp_path)
    (tmp_path / "copytrading.jsonl").open("a").write("basura\n")
    todos = leer(tmp_path)
    assert {e["id"] for e in todos} == {a["id"], b["id"]}
    assert [e["ts"] for e in todos] == sorted(e["ts"] for e in todos)
    assert len(leer(tmp_path, bot="copytrading")) == 1


def test_publicar_nunca_rompe_al_bot(tmp_path):
    assert publicar({"malo": 1}, tmp_path) is False
