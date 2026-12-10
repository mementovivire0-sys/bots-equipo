# -*- coding: utf-8 -*-
"""v1.7.0 — el Analista y el actualizador automático (herramientas/actualizador.py).

- tocar_latido_local(): "ya arranqué bien". Si no late, el actualizador vuelve a la versión anterior.
- leer_ejecucion(): qué commit corre y si se actualiza solo; viaja en el latido a HQ (bots_estado.ejecucion).
- Si Supabase aún no tiene la columna `ejecucion`, el latido NO se pierde: se reenvía sin ella.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from puente_hq import PuenteHQ, leer_ejecucion, tocar_latido_local  # noqa: E402

CARPETA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_a_mano_dice_manual_y_no_late(monkeypatch):
    monkeypatch.delenv("HQ_EJECUCION_ARCHIVO", raising=False)
    monkeypatch.delenv("HQ_LATIDO_ARCHIVO", raising=False)
    assert leer_ejecucion() == {"modo": "manual"}
    assert tocar_latido_local() is False


def test_con_el_actualizador(monkeypatch, tmp_path):
    info = tmp_path / "analista_apuestas.json"
    info.write_text(json.dumps({"modo": "automatico", "version": "1.7.0", "commit": "abc1234"}), encoding="utf-8")
    monkeypatch.setenv("HQ_EJECUCION_ARCHIVO", str(info))
    assert leer_ejecucion()["commit"] == "abc1234"
    info.write_text("{roto", encoding="utf-8")
    assert leer_ejecucion() == {"modo": "automatico", "estado": "desconocido"}
    latido = tmp_path / "analista_apuestas.latido"
    monkeypatch.setenv("HQ_LATIDO_ARCHIVO", str(latido))
    assert tocar_latido_local() is True and latido.exists()
    monkeypatch.setenv("HQ_LATIDO_ARCHIVO", str(tmp_path / "no" / "existe" / "x.latido"))
    assert tocar_latido_local() is False                    # no rompe el bot


class PuenteFalso(PuenteHQ):
    def __init__(self, tiene_columna):
        super().__init__({"supabase_url": "https://x.supabase.co", "supabase_service_key": "clave-de-prueba"}, "1.7.0")
        self.tiene_columna = tiene_columna
        self.enviados = []

    def _pedir(self, metodo, ruta, cuerpo=None, extra=None):
        self.ultimo_error_http = None
        self.enviados.append(dict(cuerpo[0]))
        if "ejecucion" in cuerpo[0] and not self.tiene_columna:
            self.ultimo_error_http = (400, "Could not find the 'ejecucion' column of 'bots_estado' in the schema cache")
        return None


def test_latido_lleva_la_ejecucion(monkeypatch):
    monkeypatch.delenv("HQ_EJECUCION_ARCHIVO", raising=False)
    p = PuenteFalso(tiene_columna=True)
    assert p.latir() is True
    assert len(p.enviados) == 1 and p.enviados[0]["ejecucion"] == {"modo": "manual"}
    assert p.enviados[0]["version"] == "1.7.0"


def test_sin_la_columna_el_latido_no_se_pierde(monkeypatch):
    monkeypatch.delenv("HQ_EJECUCION_ARCHIVO", raising=False)
    p = PuenteFalso(tiene_columna=False)
    p.latir()
    assert len(p.enviados) == 2                              # 1.º con ejecucion (falla), 2.º sin ella
    assert "ejecucion" not in p.enviados[1] and p.enviados[1]["ultimo_latido"]
    p.latir()                                                # ya no reintenta la columna en esta hora
    assert len(p.enviados) == 3 and "ejecucion" not in p.enviados[2]


def test_bot_late_para_el_actualizador():
    txt = open(os.path.join(CARPETA, "bot.py"), encoding="utf-8").read()
    assert "asyncio.create_task(latido_local())" in txt
    assert "tocar_latido_local()" in txt
    reg = json.load(open(os.path.join(CARPETA, "..", "..", "herramientas", "bots_ejecucion.json"), encoding="utf-8"))
    conf = reg["bots"]["analista_apuestas"]
    assert conf["programa"] == "bot.py" and conf["latido"] is True and "config.json" in conf["sincronizar"]
