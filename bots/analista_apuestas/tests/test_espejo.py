# -*- coding: utf-8 -*-
"""Datos de Flashscore vía HQ Espejo (espejo.py, v1.6.0)."""
import asyncio

import espejo
from espejo import EspejoFlashscore, es_futbol, parecido_equipo, parecido_partido, resumir


def test_parecido_entiende_iniciales_y_relleno():
    assert parecido_equipo("Union Saint-Gilloise", "Royale Union SG") >= 0.9
    assert parecido_equipo("Lyon", "Olympique Lyonnais") >= 0.5
    assert parecido_equipo("Lyon", "Lille") == 0   # no inventa
    assert parecido_equipo("Paris Saint Germain", "PSG") >= 0.9
    assert parecido_equipo("Atlético de Madrid", "Atl. Madrid") >= 0.5
    assert parecido_equipo("", "Lyon") == 0


def test_parecido_partido_acepta_al_reves_con_castigo():
    directo = parecido_partido("Lyon", "Union Saint-Gilloise", "Lyon", "Royale Union SG")
    reves = parecido_partido("Union Saint-Gilloise", "Lyon", "Lyon", "Royale Union SG")
    assert directo == 1.0 and 0.85 <= reves < 1.0
    assert parecido_partido("Arsenal", "Real Madrid", "Lyon", "Royale Union SG") < 0.5


def test_es_futbol():
    assert es_futbol({"deporte": "Fútbol"})
    assert es_futbol({"sport_key": "soccer_epl"})
    assert not es_futbol({"deporte": "Baloncesto", "sport_key": "basketball_nba"})
    assert not es_futbol({"deporte": "American Football"})


FILA = {
    "id": "flashscore:GOXtZyI5", "local": "Lyon", "visitante": "Royale Union SG", "liga": "Europa League",
    "inicio": "2026-12-10T15:00:00+00:00", "fase": "por_empezar", "goles_local": None, "minuto": "",
    "actualizado": "2026-12-10T01:00:00+00:00",
    "datos": {
        "previa": {
            "texto": "Lyon may have a greater pedigree…",
            "no_juegan": [{"lado": "local", "jugador": "Bidstrup M.", "motivo": "Foot Injury"},
                          {"lado": "visitante", "jugador": "Openda L.", "motivo": "Leg Injury"}],
            "forma": [{"pos": 14, "equipo": "Lyon", "forma": "WLDWL"}, {"pos": 6, "equipo": "Royale Union SG", "forma": "WWDWW"}],
            "tabla": [{"pos": 6, "equipo": "Royale Union SG", "pts": 11}],
        },
        "h2h": [{"titulo": "Last matches: Lyon", "partidos": [{"fecha": "06.12.26", "local": "Lyon", "visitante": "Troyes", "resultado": "2-1", "forma": "W", "torneo": "Ligue 1"}]}],
        "estadisticas_resumen": [{"grupo": "Top stats", "filas": [{"nombre": "Expected goals (xG)", "local": "1.2", "visitante": "0.8"}]}],
        "incidentes": [{"min": "12'", "lado": "local", "tipo": "gol", "jugador": "X"}],
    },
}


def test_resumir_prepartido():
    r = resumir(FILA)
    assert r["partido"] == "Lyon vs Royale Union SG"
    assert r["bajas_confirmadas"] == {"local": ["Bidstrup M. (Foot Injury)"], "visitante": ["Openda L. (Leg Injury)"]}
    assert r["forma_ultimos_5"][1]["forma"] == "WWDWW"
    assert r["h2h"][0]["partidos"][0] == {"fecha": "06.12.26", "local": "Lyon", "visitante": "Troyes", "resultado": "2-1", "forma": "W"}
    assert "estadisticas_partido" not in r and "incidentes_clave" not in r   # antes del partido no aplica


def test_resumir_en_vivo_y_tope():
    vivo = dict(FILA, fase="en_vivo", goles_local=1, goles_visitante=0, minuto="34'")
    r = resumir(vivo)
    assert r["marcador"] == "1-0" and r["minuto"] == "34'"
    assert r["estadisticas_partido"][0]["dato"] == "Expected goals (xG)"
    assert r["incidentes_clave"][0]["tipo"] == "gol"
    grande = dict(FILA, datos=dict(FILA["datos"], h2h=[{"titulo": "x" * 4000, "partidos": []}] * 3))
    assert "h2h" not in resumir(grande, max_chars=3000)
    assert resumir(None) is None


class PuenteFalso:
    activo = True

    def __init__(self, estados):
        self.estados = list(estados)
        self.posts = []

    def _pedir(self, metodo, ruta, cuerpo=None, extra=None):
        if metodo == "POST":
            self.posts.append(cuerpo)
            return [{"id": 7}]
        if ruta.startswith("/rest/v1/espejo_pedidos"):
            return [self.estados.pop(0) if self.estados else {"estado": "buscando"}]
        if "select=id,local" in ruta:
            return []          # nada fresco en caché
        if "id=eq.flashscore" in ruta:
            return [FILA]
        return None


def _sin_esperas(monkeypatch):
    async def nada(_):
        return None
    monkeypatch.setattr(espejo.asyncio, "sleep", nada)


def test_contexto_pide_y_usa_lo_que_trae_la_extension(monkeypatch):
    _sin_esperas(monkeypatch)
    p = PuenteFalso([{"estado": "buscando"}, {"estado": "listo", "partido": "flashscore:GOXtZyI5"}])
    e = EspejoFlashscore(p, {"espejo_espera_seg": 30})
    r = asyncio.run(e.contexto({"deporte": "Fútbol", "local": "Lyon", "visitante": "Union Saint-Gilloise"}, 1797000000))
    assert r["partido"] == "Lyon vs Royale Union SG"
    assert p.posts[0]["local"] == "Lyon" and p.posts[0]["inicio"].startswith("2026-")


def test_contexto_no_rompe_si_no_lo_encuentra_o_no_es_futbol(monkeypatch):
    _sin_esperas(monkeypatch)
    p = PuenteFalso([{"estado": "no_encontrado", "nota": "no está"}])
    e = EspejoFlashscore(p, {})
    assert asyncio.run(e.contexto({"deporte": "Fútbol", "local": "A", "visitante": "B"})) is None
    assert asyncio.run(e.contexto({"deporte": "Tenis", "local": "A", "visitante": "B"})) is None
    assert EspejoFlashscore(p, {"usar_flashscore": False}).activo is False
