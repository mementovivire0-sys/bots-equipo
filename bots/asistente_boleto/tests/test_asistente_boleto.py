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
    for nombre in (
        "asistente.py",
        "cloudbet_api.py",
        "cloudbet.py",
        "emparejador.py",
        "kingdeportes.py",
        "puente_supabase.py",
    ):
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


def test_recuperacion_pestana_y_navegador_cerrado(monkeypatch):
    # A005: reproduce "Page.bring_to_front: Target page, context or browser has been closed"
    from kingdeportes import AsistenteKingDeportes, URL_DEPORTES, _es_error_navegador_cerrado

    assert _es_error_navegador_cerrado(RuntimeError("Page.bring_to_front: Target page, context or browser has been closed"))
    assert not _es_error_navegador_cerrado(RuntimeError("Timeout esperando buscador"))

    class PaginaMuerta:
        url = URL_DEPORTES

        def is_closed(self):
            return False  # Simula estado desactualizado de Playwright tras cerrar ventana en Mac

        def evaluate(self, _js):
            raise RuntimeError("Target page, context or browser has been closed")

        def bring_to_front(self):
            raise RuntimeError("Page.bring_to_front: Target page, context or browser has been closed")

    class PaginaViva:
        def __init__(self):
            self.url = "about:blank"
            self.visito = []
            self.al_frente = False

        def is_closed(self):
            return False

        def evaluate(self, _js):
            return True

        def goto(self, url, **_kwargs):
            self.url = url
            self.visito.append(url)

        def bring_to_front(self):
            self.al_frente = True

    class ContextoVivo:
        def __init__(self):
            self.pages = []
            self.nueva = PaginaViva()

        def new_page(self):
            self.pages.append(self.nueva)
            return self.nueva

    asistente = AsistenteKingDeportes()
    asistente._page = PaginaMuerta()
    asistente._ctx = ContextoVivo()

    monkeypatch.setattr("kingdeportes._pausa", lambda *_a, **_kw: None)
    page = asistente.abrir_kingdeportes()
    assert isinstance(page, PaginaViva)
    assert page.al_frente is True
    assert URL_DEPORTES in page.visito

    # Caso 2: falla justo dentro de bring_to_front en el primer intento -> reinicia y reabre en el segundo
    class PaginaFallaEnBring:
        url = URL_DEPORTES

        def is_closed(self):
            return False

        def evaluate(self, _js):
            return True

        def bring_to_front(self):
            raise RuntimeError("Page.bring_to_front: Target page, context or browser has been closed")

    llamadas = {"n": 0}
    pagina_ok = PaginaViva()
    pagina_ok.url = URL_DEPORTES

    def fake_asegurar():
        llamadas["n"] += 1
        return PaginaFallaEnBring() if llamadas["n"] == 1 else pagina_ok

    asistente2 = AsistenteKingDeportes()
    monkeypatch.setattr(asistente2, "asegurar_navegador", fake_asegurar)
    res = asistente2.abrir_kingdeportes()
    assert res is pagina_ok
    assert llamadas["n"] == 2
    assert pagina_ok.al_frente is True


def test_guardar_y_restaurar_sesion_y_liberar_atascadas(tmp_path):
    # A006: cookies de sesión (-1) se guardan como persistentes y se restauran al reiniciar
    from kingdeportes import AsistenteKingDeportes

    class CtxFake:
        def __init__(self):
            self.cookies_guardadas = [
                {"name": "sid", "value": "abc", "domain": ".kingdeportes.com", "path": "/", "expires": -1},
                {"name": "otro", "value": "xyz", "domain": ".google.com", "path": "/", "expires": -1},
            ]
            self.restauradas = []

        def cookies(self):
            return self.cookies_guardadas

        def add_cookies(self, lista):
            self.restauradas.extend(lista)

    perfil = tmp_path / "datos" / "perfil_chrome"
    asistente = AsistenteKingDeportes(perfil_dir=str(perfil))
    ctx = CtxFake()
    asistente._ctx = ctx

    assert asistente.guardar_sesion() is True
    assert os.path.isfile(asistente.sesion_archivo)

    ctx2 = CtxFake()
    asistente._ctx = ctx2
    assert asistente.restaurar_sesion() is True
    assert len(ctx2.restauradas) == 1
    assert ctx2.restauradas[0]["name"] == "sid"
    assert ctx2.restauradas[0]["expires"] > 0

    # Sin claves de Supabase, liberar_ordenes_atascadas devuelve 0 sin fallar
    p = PuenteSupabase({})
    assert p.liberar_ordenes_atascadas(max_seg=0) == 0


def test_multideporte_nba_tenis_lineas_exactas_y_guiones():
    from emparejador import detectar_deporte_url, normalizar, parsear_cuota_decimal

    # Guiones entre letras normalizan igual ("FC Ararat-Armenia" == "FC Ararat Armenia")
    assert normalizar("FC Ararat-Armenia") == "fc ararat armenia"
    assert puntaje_partido("FC Ararat-Armenia vs NEC Nijmegen", ["FC Ararat Armenia", "NEC Nijmegen"]) == 1.0

    # Conversión de cuotas americanas y decimales
    assert parsear_cuota_decimal("+500") == 6.0
    assert parsear_cuota_decimal("-225") == 1.44
    assert parsear_cuota_decimal("2.10") == 2.1

    # Detección de rutas Altenar por deporte
    assert "#/sport/67" in detectar_deporte_url("Baloncesto", "Gana Knicks", "Hornets vs Knicks")
    assert "#/sport/68" in detectar_deporte_url("Tenis", "Alcaraz -1.5 sets", "Alcaraz vs Sinner")
    assert "#/sport/76" in detectar_deporte_url("MLB", "Yankees ML", "Yankees vs Red Sox")
    assert "#/sport/75" in detectar_deporte_url("NFL", "Chiefs -3.5", "Chiefs vs Bills")
    assert "#/coupon/66/1" in detectar_deporte_url("Fútbol", "Gana Arsenal", "Arsenal vs Chelsea")

    # NBA: Winner (incl. overtime), no confundir con mercado compuesto "& both teams"
    obj_nba = interpretar_seleccion("Gana New York Knicks", "Charlotte Hornets vs New York Knicks")
    ops_nba = [
        {"indice": 0, "mercado": "Winner (incl. overtime) & both teams to score 100 points", "etiqueta": "New York Knicks", "cuota": "2.40", "pos_en_mercado": 1, "total_en_mercado": 2},
        {"indice": 1, "mercado": "Winner (incl. overtime)", "etiqueta": "Charlotte Hornets", "cuota": "2.60", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 2, "mercado": "Winner (incl. overtime)", "etiqueta": "New York Knicks", "cuota": "1.52", "pos_en_mercado": 1, "total_en_mercado": 2},
    ]
    assert elegir_opcion_mercado(obj_nba, ops_nba)["indice"] == 2

    # Línea exacta en Total: "Over 1.5" no debe elegir "Over 1" ni "Over 2.5"
    obj_tot = interpretar_seleccion("Más de 1.5 goles", "Celje vs Olympiacos")
    ops_tot = [
        {"indice": 0, "mercado": "Total", "etiqueta": "Over 1", "cuota": "1.03", "pos_en_mercado": 0, "total_en_mercado": 10},
        {"indice": 1, "mercado": "Total", "etiqueta": "Over 1.5", "cuota": "1.28", "pos_en_mercado": 1, "total_en_mercado": 10},
        {"indice": 2, "mercado": "Total", "etiqueta": "Over 2.5", "cuota": "1.67", "pos_en_mercado": 2, "total_en_mercado": 10},
        {"indice": 3, "mercado": "Total", "etiqueta": "Under 1.5", "cuota": "3.40", "pos_en_mercado": 3, "total_en_mercado": 10},
    ]
    assert elegir_opcion_mercado(obj_tot, ops_tot)["indice"] == 1

    # Handicap con línea exacta (+0.5 vs +1.5) cuando OddLabel y OddSpecialValue vienen unidos
    obj_ah = interpretar_seleccion("Jagiellonia +0.5", "Jagiellonia Bialystok vs Crystal Palace")
    ops_ah = [
        {"indice": 0, "mercado": "Handicap", "etiqueta": "Jagiellonia Bialystok +1.5", "cuota": "1.30", "pos_en_mercado": 0, "total_en_mercado": 4},
        {"indice": 1, "mercado": "Handicap", "etiqueta": "Jagiellonia Bialystok +0.5", "cuota": "1.92", "pos_en_mercado": 1, "total_en_mercado": 4},
        {"indice": 2, "mercado": "Handicap", "etiqueta": "Crystal Palace -0.5", "cuota": "1.88", "pos_en_mercado": 2, "total_en_mercado": 4},
    ]
    assert elegir_opcion_mercado(obj_ah, ops_ah)["indice"] == 1


def test_reglas_altenar_y_aviso_bajada_cuota(monkeypatch):
    from kingdeportes import AsistenteKingDeportes, JS_LEER_OPCIONES_MERCADO, _extraer_eventos_json

    assert "BoostedOddBoxButton" in JS_LEER_OPCIONES_MERCADO
    assert "OddSpecialValue" in JS_LEER_OPCIONES_MERCADO
    assert "EventDetailsMarketName" in JS_LEER_OPCIONES_MERCADO

    # Indexación JSON de eventos Altenar
    indice = {}
    _extraer_eventos_json(
        {
            "events": [
                {
                    "id": 18349844,
                    "name": "FC Ararat Armenia vs. NEC Nijmegen",
                    "sportId": 66,
                    "catId": 1133,
                    "champId": 16809,
                }
            ]
        },
        indice,
    )
    assert "18349844" in indice and indice["18349844"]["sportId"] == 66

    # Simulación de aviso si la cuota en KingDeportes bajó respecto a cuota_esperada
    class DummyLoc:
        def __init__(self, txt=""):
            self._txt = txt
            self.first = self

        def wait_for(self, **_kw):
            pass

        def is_visible(self, **_kw):
            return False

        def scroll_into_view_if_needed(self, **_kw):
            pass

        def evaluate(self, *_a):
            pass

        def click(self, **_kw):
            pass

        def fill(self, *_a, **_kw):
            pass

        def type(self, *_a, **_kw):
            pass

        def inner_text(self, **_kw):
            return self._txt

    class DummyPage:
        url = "https://kingdeportes.com/altenar#/sport/66/event/1"

        def locator(self, _sel):
            return DummyLoc("Realizar apuesta")

        def evaluate(self, *_a):
            return None

        def bring_to_front(self):
            pass

    a = AsistenteKingDeportes()
    monkeypatch.setattr("kingdeportes.traer_ventana_al_frente_mac", lambda: False)
    monkeypatch.setattr("kingdeportes._pausa", lambda *_a, **_kw: None)
    monkeypatch.setattr(a, "abrir_kingdeportes", lambda: DummyPage())
    monkeypatch.setattr(a, "_limpiar_boleto_previo", lambda _p: None)
    monkeypatch.setattr(a, "_buscar_y_abrir_partido", lambda _p, _ev, deporte="": True)
    monkeypatch.setattr(
        a,
        "_seleccionar_en_partido_abierto",
        lambda _p, _ev, _sel: {"mercado": "1x2", "etiqueta": "FC Ararat Armenia", "cuota": "+400", "uid": 0, "indice": 0},
    )
    monkeypatch.setattr(a, "guardar_sesion", lambda: True)

    res = a.preparar_boleto("FC Ararat-Armenia vs NEC Nijmegen", "Gana FC Ararat-Armenia", 10, cuota_esperada=7.00)
    assert res["ok"] is True
    assert res["cuota_encontrada"] == "5.00"
    assert "bajó" in res["mensaje"]
    assert "7.00" in res["mensaje"] and "5.00" in res["mensaje"]


def test_cuatro_partidos_reales_kingdeportes_en_y_es():
    # 1. Lyon vs Union Saint-Gilloise -> KingDeportes: Olympique Lyonnais vs Union Saint-Gilloise
    assert puntaje_partido("Lyon vs Union Saint-Gilloise", ["Olympique Lyonnais", "Union Saint-Gilloise"]) >= 0.95
    obj_usg = interpretar_seleccion("Gana Union Saint-Gilloise", "Lyon vs Union Saint-Gilloise")
    obj_lyon = interpretar_seleccion("Gana Lyon", "Lyon vs Union Saint-Gilloise")
    ops_lyon = [
        {"indice": 0, "mercado": "1x2", "etiqueta": "Olympique Lyonnais", "cuota": "2.33", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 1, "mercado": "1x2", "etiqueta": "Draw", "cuota": "3.50", "pos_en_mercado": 1, "total_en_mercado": 3},
        {"indice": 2, "mercado": "1x2", "etiqueta": "Union Saint-Gilloise", "cuota": "2.90", "pos_en_mercado": 2, "total_en_mercado": 3},
    ]
    assert elegir_opcion_mercado(obj_usg, ops_lyon)["indice"] == 2
    assert elegir_opcion_mercado(obj_lyon, ops_lyon)["indice"] == 0

    # 2. FC Ararat-Armenia vs NEC Nijmegen -> KingDeportes: FC Ararat Armenia vs NEC Nijmegen
    assert puntaje_partido("FC Ararat-Armenia vs NEC Nijmegen", ["FC Ararat Armenia", "NEC Nijmegen"]) == 1.0
    obj_ararat = interpretar_seleccion("Gana FC Ararat-Armenia", "FC Ararat-Armenia vs NEC Nijmegen")
    ops_ararat = [
        {"indice": 0, "mercado": "1x2", "etiqueta": "FC Ararat Armenia", "cuota": "7.00", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 1, "mercado": "1x2", "etiqueta": "Empate", "cuota": "4.60", "pos_en_mercado": 1, "total_en_mercado": 3},
        {"indice": 2, "mercado": "1x2", "etiqueta": "NEC Nijmegen", "cuota": "1.38", "pos_en_mercado": 2, "total_en_mercado": 3},
    ]
    assert elegir_opcion_mercado(obj_ararat, ops_ararat)["indice"] == 0

    # 3. Marseille vs Celta Vigo -> EN: Olympique Marseille vs RC Celta de Vigo | ES: Marseille vs Celta
    assert puntaje_partido("Marseille vs Celta Vigo", ["Olympique Marseille", "RC Celta de Vigo"]) >= 0.95
    assert puntaje_partido("Marseille vs Celta Vigo", ["Marseille", "Celta"]) >= 0.95
    obj_celta = interpretar_seleccion("Gana Celta Vigo", "Marseille vs Celta Vigo")
    ops_celta_es = [
        {"indice": 0, "mercado": "1x2", "etiqueta": "Marseille", "cuota": "1.95", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 1, "mercado": "1x2", "etiqueta": "Empate", "cuota": "3.45", "pos_en_mercado": 1, "total_en_mercado": 3},
        {"indice": 2, "mercado": "1x2", "etiqueta": "Celta", "cuota": "3.80", "pos_en_mercado": 2, "total_en_mercado": 3},
    ]
    assert elegir_opcion_mercado(obj_celta, ops_celta_es)["indice"] == 2
    ops_celta_en = [
        {"indice": 0, "mercado": "1x2", "etiqueta": "Olympique Marseille", "cuota": "1.95", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 1, "mercado": "1x2", "etiqueta": "Draw", "cuota": "3.45", "pos_en_mercado": 1, "total_en_mercado": 3},
        {"indice": 2, "mercado": "1x2", "etiqueta": "RC Celta de Vigo", "cuota": "3.80", "pos_en_mercado": 2, "total_en_mercado": 3},
    ]
    assert elegir_opcion_mercado(obj_celta, ops_celta_en)["indice"] == 2

    # 4. Bayer Leverkusen vs Besiktas JK -> KingDeportes: Bayer Leverkusen vs Besiktas
    assert puntaje_partido("Bayer Leverkusen vs Besiktas JK", ["Bayer Leverkusen", "Besiktas"]) == 1.0
    obj_bayer = interpretar_seleccion("Gana Bayer Leverkusen", "Bayer Leverkusen vs Besiktas JK")
    ops_bayer = [
        {"indice": 0, "mercado": "1x2", "etiqueta": "Bayer Leverkusen", "cuota": "1.45", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 1, "mercado": "1x2", "etiqueta": "Empate", "cuota": "4.50", "pos_en_mercado": 1, "total_en_mercado": 3},
        {"indice": 2, "mercado": "1x2", "etiqueta": "Besiktas", "cuota": "6.20", "pos_en_mercado": 2, "total_en_mercado": 3},
    ]
    assert elegir_opcion_mercado(obj_bayer, ops_bayer)["indice"] == 0


def test_derbis_y_prevencion_falsos_positivos_subcadenas():
    from emparejador import similitud_equipo

    # Derbis de misma ciudad no colisionan entre sí
    assert similitud_equipo("Manchester City", "Manchester United") < 0.2
    assert similitud_equipo("Manchester United", "Manchester City") < 0.2
    assert similitud_equipo("Real Madrid", "Atletico Madrid") < 0.2
    assert puntaje_partido("Manchester United vs Liverpool", ["Manchester City", "Liverpool"]) < 0.45

    obj_city = interpretar_seleccion("Gana Manchester City", "Manchester United vs Manchester City")
    assert obj_city["lado"] == "visita"
    ops_derbi = [
        {"indice": 0, "mercado": "1x2", "etiqueta": "Manchester United", "cuota": "2.90", "pos_en_mercado": 0, "total_en_mercado": 3},
        {"indice": 1, "mercado": "1x2", "etiqueta": "Draw", "cuota": "3.40", "pos_en_mercado": 1, "total_en_mercado": 3},
        {"indice": 2, "mercado": "1x2", "etiqueta": "Manchester City", "cuota": "2.25", "pos_en_mercado": 2, "total_en_mercado": 3},
    ]
    assert elegir_opcion_mercado(obj_city, ops_derbi)["indice"] == 2

    # Palabras cortas nunca deben coincidir por subcadena dentro de otra palabra
    assert similitud_equipo("Inter", "Winterthur") == 0.0
    assert similitud_equipo("Roma", "Romania") == 0.0
    assert similitud_equipo("Como", "Locomotiv") == 0.0


def test_kingdeportes_espanol_y_rechazo_primera_mitad():
    # Totales reales en español: "Total de goles" y "Total Tiros De Esquina"
    obj_gol = interpretar_seleccion("Más de 2.5 goles", "Olympique Lyonnais vs Union Saint-Gilloise")
    assert "Todas" in obj_gol["pestanas"]
    ops_es = [
        {"indice": 0, "mercado": "1ª mitad - Total de goles", "etiqueta": "Más de 2.5", "cuota": "4.50", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 1, "mercado": "Total de goles", "etiqueta": "Más de 2.5", "cuota": "1.83", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 2, "mercado": "Total de goles", "etiqueta": "Menos de 2.5", "cuota": "1.94", "pos_en_mercado": 1, "total_en_mercado": 2},
    ]
    assert elegir_opcion_mercado(obj_gol, ops_es)["indice"] == 1

    # Si no está el mercado completo y solo existe "1ª mitad - Total de goles", NO debe elegir la 1ª mitad
    assert elegir_opcion_mercado(obj_gol, [ops_es[0]]) is None

    # Y si la apuesta SÍ pide "1ª mitad" / "1er tiempo", entonces elige "1ª mitad - Total de goles"
    obj_1h = interpretar_seleccion("1ª mitad Más de 2.5 goles", "Olympique Lyonnais vs Union Saint-Gilloise")
    assert obj_1h["periodo"] == "1h"
    assert elegir_opcion_mercado(obj_1h, ops_es)["indice"] == 0

    # Córners reales en español: "Total Tiros De Esquina"
    obj_corn = interpretar_seleccion("Más de 8.5 corners", "Lyon vs Union Saint-Gilloise")
    assert "Tiros esquina" in obj_corn["pestanas"]
    ops_corn = [
        {"indice": 0, "mercado": "Total Tiros De Esquina", "etiqueta": "Más de 8.5", "cuota": "1.78", "pos_en_mercado": 0, "total_en_mercado": 2},
        {"indice": 1, "mercado": "Total Tiros De Esquina", "etiqueta": "Menos de 8.5", "cuota": "1.98", "pos_en_mercado": 1, "total_en_mercado": 2},
    ]
    assert elegir_opcion_mercado(obj_corn, ops_corn)["indice"] == 0


def test_store_normalizado_altenar_router_directo_y_validacion_marcador(monkeypatch):
    from kingdeportes import AsistenteKingDeportes, _extraer_eventos_json

    # Store normalizado: events + competitorIds + champs, e ignora "items" / "odds"
    store = {
        "competitors": [
            {"id": 43670, "name": "Olympique Lyonnais"},
            {"id": 47293, "name": "Union Saint-Gilloise"},
        ],
        "champs": [
            {"id": 16809, "categoryId": 1133, "sportId": 66, "name": "UEFA Europa League"}
        ],
        "events": [
            {
                "id": 18349835,
                "sportId": 66,
                "champId": 16809,
                "competitorIds": [43670, 47293],
            }
        ],
        "items": [
            {"id": 999999, "name": "Olympique Lyonnais vs Union Saint-Gilloise", "sportId": 66, "oddIds": [1, 2]}
        ],
    }
    indice = {}
    _extraer_eventos_json(store, indice)
    assert "18349835" in indice
    assert "999999" not in indice
    assert indice["18349835"]["catId"] == 1133
    assert indice["18349835"]["champId"] == 16809
    assert indice["18349835"]["equipos"] == ["Olympique Lyonnais", "Union Saint-Gilloise"]

    # _esperar_ficha_partido rechaza redirect a #/overview y DOM viejo de otro partido
    monkeypatch.setattr("kingdeportes._pausa", lambda *_a, **_kw: None)

    class PaginaCabecera:
        def __init__(self, secuencia):
            self.secuencia = list(secuencia)
            self.visito = []
            self.url = "https://kingdeportes.com/altenar#/event/18607179"

        def goto(self, url, **_kw):
            self.url = url
            self.visito.append(url)

        def evaluate(self, _js, *_args):
            if len(self.secuencia) > 1:
                return self.secuencia.pop(0)
            return self.secuencia[0]

    a = AsistenteKingDeportes()
    a._indice_eventos = indice

    # Caso A: #/overview redirect rechazado rápidamente
    pag_overview = PaginaCabecera([{"hash": "#/overview", "nombres": [], "breadcrumb": "", "botones": 0}])
    assert a._esperar_ficha_partido(pag_overview, evento="Lyon vs Union Saint-Gilloise", ev_id="18349835") is False

    # Caso B: 1.ª lectura aún muestra partido viejo ("Carabobo vs Tachira"), 2.ª carga Lyon vs USG -> acepta solo al coincidir
    pag_transicion = PaginaCabecera([
        {"hash": "#/event/18349835", "nombres": ["Carabobo FC", "Deportivo Tachira"], "breadcrumb": "", "botones": 12},
        {"hash": "#/event/18349835", "nombres": ["Carabobo FC", "Deportivo Tachira"], "breadcrumb": "", "botones": 12},
        {"hash": "#/event/18349835", "nombres": ["Olympique Lyonnais", "Union Saint-Gilloise"], "breadcrumb": "Olympique Lyonnais vs Union Saint-Gilloise", "botones": 15},
    ])
    assert a._abrir_desde_indice_json(pag_transicion, "Lyon vs Union Saint-Gilloise") is True
    assert pag_transicion.visito[0].endswith("#/event/18349835")
    assert all("#/sport/66/event/" not in u for u in pag_transicion.visito)


def test_proteccion_sesion_no_sobrescribe_autenticada(tmp_path):
    from kingdeportes import AsistenteKingDeportes

    class CtxSes:
        def __init__(self, cookies):
            self._cookies = cookies

        def cookies(self):
            return self._cookies

    class PagAuth:
        url = "https://kingdeportes.com/altenar#/overview"

        def __init__(self, logueada):
            self.logueada = logueada

        def evaluate(self, _js, *_a):
            return self.logueada

    perfil = tmp_path / "datos" / "perfil_chrome"
    asistente = AsistenteKingDeportes(perfil_dir=str(perfil))
    asistente._ctx = CtxSes([{"name": "kingdeportes_session", "value": "real-auth", "domain": ".kingdeportes.com", "path": "/", "expires": -1}])
    asistente._page = PagAuth(True)
    assert asistente.guardar_sesion() is True

    # Ahora simular pestaña deslogueada: NO debe sobrescribir la sesión autenticada previa
    asistente._ctx = CtxSes([{"name": "kingdeportes_session", "value": "guest", "domain": ".kingdeportes.com", "path": "/", "expires": -1}])
    asistente._page = PagAuth(False)
    assert asistente.guardar_sesion() is False

    import json
    with open(asistente.sesion_archivo, encoding="utf-8") as f:
        guardado = json.load(f)
    assert guardado["autenticado"] is True
    assert guardado["cookies"][0]["value"] == "real-auth"


def test_live_event_hash_y_sin_bucle_reintentos(monkeypatch):
    from kingdeportes import AsistenteKingDeportes, _es_hash_ficha_partido, _extraer_eventos_json

    # Acepta rutas pre-partido (/event/) y En Vivo (/liveEvent/) y rechaza #/overview
    assert _es_hash_ficha_partido("#/event/18349835", ev_id="18349835") is True
    assert _es_hash_ficha_partido("#/liveEvent/18349844", ev_id="18349844") is True
    assert _es_hash_ficha_partido(
        "#/sport/66/category/1133/championship/16809/liveEvent/18349844",
        ev_id="18349844",
    ) is True
    assert _es_hash_ficha_partido("#/overview") is False
    assert _es_hash_ficha_partido("#/live") is False

    # JSON en vivo marca en_vivo=True y abre #/liveEvent/18349844 aceptando Ararat-Armenia vs Nijmegen
    monkeypatch.setattr("kingdeportes._pausa", lambda *_a, **_kw: None)
    indice = {}
    _extraer_eventos_json(
        {
            "liveEvents": [
                {
                    "id": 18349844,
                    "name": "Ararat-Armenia vs Nijmegen",
                    "sportId": 66,
                    "catId": 1133,
                    "champId": 16809,
                }
            ]
        },
        indice,
    )
    assert indice["18349844"]["en_vivo"] is True

    class PagLive:
        url = "https://kingdeportes.com/altenar#/live"

        def __init__(self, valido=True):
            self.visito = []
            self.valido = valido

        def goto(self, url, **_kw):
            self.url = url
            self.visito.append(url)

        def evaluate(self, _js, *_a):
            if not self.valido:
                return {"hash": "#/overview", "nombres": [], "breadcrumb": "", "botones": 0}
            return {
                "hash": "#/liveEvent/18349844",
                "nombres": ["Ararat-Armenia", "Nijmegen"],
                "breadcrumb": "Ararat-Armenia vs Nijmegen",
                "botones": 24,
            }

    a = AsistenteKingDeportes()
    a._indice_eventos = indice

    pag_ok = PagLive(valido=True)
    intentados = set()
    assert a._abrir_desde_indice_json(pag_ok, "FC Ararat-Armenia vs NEC Nijmegen", ev_ids_intentados=intentados) is True
    assert pag_ok.visito[0].endswith("#/liveEvent/18349844")
    assert "18349844" in intentados

    # No debe repetir un mismo ev_id si ya se intentó en la misma orden
    pag_fail = PagLive(valido=False)
    intentados2 = set()
    assert a._abrir_desde_indice_json(pag_fail, "FC Ararat-Armenia vs NEC Nijmegen", ev_ids_intentados=intentados2) is False
    total_visitas = len(pag_fail.visito)
    assert total_visitas >= 1
    assert a._abrir_desde_indice_json(pag_fail, "FC Ararat-Armenia vs NEC Nijmegen", ev_ids_intentados=intentados2) is False
    assert len(pag_fail.visito) == total_visitas


def test_seleccion_rapida_1x2_en_lista_vivo_y_prepartido():
    from emparejador import elegir_boton_rapido_lista

    # 1. En #/live: Ararat-Armenia vs Nijmegen -> Gana FC Ararat-Armenia -> botón 0 (5.66)
    obj_ararat = interpretar_seleccion("Gana FC Ararat-Armenia", "FC Ararat-Armenia vs NEC Nijmegen")
    tarjeta_live = {
        "idx": 3,
        "equipos": ["Ararat-Armenia", "Nijmegen"],
        "mercado_header": "1x2",
        "cols_header": ["1", "empate", "2"],
        "botones": [
            {"idx_btn": 0, "attr": "3-0", "texto": "5.66", "disabled": False},
            {"idx_btn": 1, "attr": "3-1", "texto": "1.84", "disabled": False},
            {"idx_btn": 2, "attr": "3-2", "texto": "2.94", "disabled": False},
        ],
    }
    pick_ararat = elegir_boton_rapido_lista(obj_ararat, tarjeta_live)
    assert pick_ararat is not None and pick_ararat["idx_btn"] == 0 and pick_ararat["cuota"] == "5.66"

    # 2. En #/coupon/66/1: Olympique Lyonnais vs Union Saint-Gilloise -> Gana Union Saint-Gilloise -> botón 2 (2.80)
    obj_usg = interpretar_seleccion("Gana Union Saint-Gilloise", "Lyon vs Union Saint-Gilloise")
    tarjeta_pre = {
        "idx": 0,
        "equipos": ["Olympique Lyonnais", "Union Saint-Gilloise"],
        "mercado_header": "1x2",
        "cols_header": ["1", "empate", "2"],
        "botones": [
            {"idx_btn": 0, "attr": "0-0", "texto": "2.33", "disabled": False},
            {"idx_btn": 1, "attr": "0-1", "texto": "3.50", "disabled": False},
            {"idx_btn": 2, "attr": "0-2", "texto": "2.80", "disabled": False},
        ],
    }
    pick_usg = elegir_boton_rapido_lista(obj_usg, tarjeta_pre)
    assert pick_usg is not None and pick_usg["idx_btn"] == 2 and pick_usg["cuota"] == "2.80"

    # 3. Empate -> botón 1
    obj_empate = interpretar_seleccion("Empate", "Lyon vs Union Saint-Gilloise")
    pick_emp = elegir_boton_rapido_lista(obj_empate, tarjeta_pre)
    assert pick_emp is not None and pick_emp["idx_btn"] == 1

    # 4. Otros mercados (Total) o tabla filtrada a Total o botón deshabilitado -> None (abre ficha)
    obj_over = interpretar_seleccion("Más de 2.5 goles", "Lyon vs Union Saint-Gilloise")
    assert elegir_boton_rapido_lista(obj_over, tarjeta_pre) is None

    tarjeta_total = dict(tarjeta_pre, mercado_header="Total", cols_header=["Más de", "Menos de"])
    assert elegir_boton_rapido_lista(obj_usg, tarjeta_total) is None

    tarjeta_bloqueada = dict(
        tarjeta_live,
        botones=[
            {"idx_btn": 0, "attr": "3-0", "texto": "", "disabled": True},
            {"idx_btn": 1, "attr": "3-1", "texto": "1.84", "disabled": False},
            {"idx_btn": 2, "attr": "3-2", "texto": "2.94", "disabled": False},
        ],
    )
    assert elegir_boton_rapido_lista(obj_ararat, tarjeta_bloqueada) is None


def test_deporte_tab_live_y_cupon_plegado_anti_toggle(monkeypatch):
    from emparejador import deporte_tab_live
    from kingdeportes import AsistenteKingDeportes, JS_CONTAR_SELECCIONES_BOLETO

    assert "futbol" in deporte_tab_live("Futbol", "Gana Ararat-Armenia", "Ararat vs NEC")
    assert "baloncesto" in deporte_tab_live("Baloncesto", "Gana Knicks", "Hornets vs Knicks")
    assert "tenis" in deporte_tab_live("Tenis", "Alcaraz", "Alcaraz vs Sinner")
    assert "futbol americano" in deporte_tab_live("NFL", "Chiefs", "Chiefs vs Bills")
    assert "beisbol" in deporte_tab_live("MLB", "Yankees", "Yankees vs Red Sox")

    assert "BetSlipHeaderContainer" in JS_CONTAR_SELECCIONES_BOLETO

    # Anti-toggle: si antes=0 y tras el 1er clic CUPÓN plegado pasa a 1, NO hace clic JS por 2ª vez
    monkeypatch.setattr("kingdeportes._pausa", lambda *_a, **_kw: None)

    clics = {"normal": 0, "js": 0}

    class BotonContado:
        first = None

        def __init__(self):
            self.first = self

        def count(self):
            return 1

        def scroll_into_view_if_needed(self, **_kw):
            pass

        def evaluate(self, *_a):
            pass

        def click(self, **_kw):
            clics["normal"] += 1

    class PagCuponPlegado:
        url = "https://kingdeportes.com/altenar#/liveEvent/18349844"

        def __init__(self):
            self.btn = BotonContado()

        def locator(self, _sel):
            return self.btn

        def evaluate(self, js, *_a):
            if "OddBoxButton" in js and "EventDetailsMarketBoxContainer" in js:
                return [
                    {
                        "uid": 0,
                        "indice": 0,
                        "mercado": "1x2",
                        "etiqueta": "Ararat-Armenia",
                        "cuota": "5.66",
                        "pos_en_mercado": 0,
                        "total_en_mercado": 3,
                    }
                ]
            if "BetSlipSelectionBoxContainer" in js:
                # 0 antes del clic, 1 después del 1er clic (CUPÓN plegado)
                return 0 if clics["normal"] == 0 else 1
            if "data-hq-odd-id" in js:
                clics["js"] += 1
            return None

    asistente = AsistenteKingDeportes()
    elegida = asistente._seleccionar_en_partido_abierto(
        PagCuponPlegado(),
        "FC Ararat-Armenia vs NEC Nijmegen",
        "Gana FC Ararat-Armenia",
    )
    assert elegida is not None and elegida["etiqueta"] == "Ararat-Armenia"
    assert clics["normal"] == 1
    assert clics["js"] == 0






def test_cloudbet_urls_y_mapeo_deporte():
    from cloudbet_api import construir_url_evento_cloudbet
    from emparejador import mapear_deporte_cloudbet

    assert mapear_deporte_cloudbet("Fútbol")[0] == "soccer"
    assert mapear_deporte_cloudbet("Baloncesto")[0] == "basketball"
    assert mapear_deporte_cloudbet("Tenis")[0] == "tennis"
    assert mapear_deporte_cloudbet("NFL")[0] == "american-football"

    url_es = construir_url_evento_cloudbet("soccer", "england-premier-league", 28246148, idioma="es")
    assert url_es == "https://www.cloudbet.com/es/sports/soccer/england-premier-league/28246148"
    url_en = construir_url_evento_cloudbet("basketball", "usa-nba", 99123, idioma="en")
    assert url_en == "https://www.cloudbet.com/en/sports/basketball/usa-nba/99123"


def test_cliente_cloudbet_api_saldo_busqueda_y_cotizacion(monkeypatch):
    import json
    from cloudbet_api import ClienteCloudbetAPI
    from emparejador import interpretar_seleccion

    llamadas = []

    class RespMock:
        def __init__(self, status_code, payload):
            self.status_code = status_code
            self._payload = payload
            self.text = json.dumps(payload)

        def json(self):
            return self._payload

    def fake_get(url, headers=None, params=None, timeout=None):
        llamadas.append((url, params))
        if url.endswith("/pub/v1/account/currencies"):
            return RespMock(200, {"currencies": ["USDC"]})
        if url.endswith("/pub/v1/account/currencies/USDC/balance"):
            return RespMock(200, {"amount": "7.25"})
        if url.endswith("/pub/v2/odds/events"):
            return RespMock(200, {"events": []})
        if url.endswith("/pub/v2/odds/sports/soccer"):
            return RespMock(
                200,
                {
                    "categories": [
                        {
                            "competitions": [
                                {"key": "soccer-england-premier-league", "eventCount": 3},
                                {"key": "soccer-friendly-cup", "eventCount": 1},
                            ]
                        }
                    ]
                },
            )
        if url.endswith("/pub/v2/odds/competitions/soccer-england-premier-league"):
            return RespMock(
                200,
                {
                    "events": [
                        {
                            "id": 28246148,
                            "name": "Brentford v Newcastle United",
                            "home": {"name": "Brentford"},
                            "away": {"name": "Newcastle United"},
                            "status": "TRADING",
                        }
                    ]
                },
            )
        return RespMock(200, {"events": []})

    monkeypatch.setattr("cloudbet_api.httpx.get", fake_get)

    cli = ClienteCloudbetAPI(api_key="test-key-solo-unit", idioma="es")
    saldo = cli.obtener_saldo(forzar=True)
    assert saldo["ok"] is True
    assert saldo["moneda"] == "USDC"
    assert saldo["saldo"] == 7.25

    ev = cli.buscar_evento("Brentford vs Newcastle", deporte="Fútbol")
    assert ev is not None
    assert ev["id"] == "28246148"
    assert ev["url_web"] == "https://www.cloudbet.com/es/sports/soccer/england-premier-league/28246148"

    # Filtrado estricto: soccer.goal_nr NO debe coincidir con "Gana Brentford"
    ev_solo_goal_nr = {
        "id": 28246148,
        "home": {"name": "Brentford"},
        "away": {"name": "Newcastle United"},
        "markets": {
            "soccer.goal_nr": {
                "submarkets": {
                    "period=ft": {
                        "selections": [
                            {"outcome": "home", "price": 1.9, "status": "SELECTION_ENABLED"}
                        ]
                    }
                }
            }
        },
    }
    obj_local = interpretar_seleccion("Gana Brentford", "Brentford vs Newcastle")
    cot_ignorado = cli.cotizar_seleccion_api(ev_solo_goal_nr, obj_local)
    assert cot_ignorado["disponible_api"] is False

    # Mercado match_odds deshabilitado
    ev_desh = {
        "id": 28246148,
        "home": {"name": "Brentford"},
        "away": {"name": "Newcastle United"},
        "markets": {
            "soccer.match_odds": {
                "submarkets": {
                    "period=ft": {
                        "selections": [
                            {"outcome": "home", "price": 2.15, "status": "SELECTION_DISABLED"}
                        ]
                    }
                }
            }
        },
    }
    cot_desh = cli.cotizar_seleccion_api(ev_desh, obj_local)
    assert cot_desh["disponible_api"] is False
    assert cot_desh["motivo"] == "mercados_principales_deshabilitados_en_api"

    # Mercado match_odds habilitado
    ev_ok = {
        "id": 28246148,
        "home": {"name": "Brentford"},
        "away": {"name": "Newcastle United"},
        "markets": {
            "soccer.match_odds": {
                "submarkets": {
                    "period=ft": {
                        "selections": [
                            {"outcome": "home", "price": 2.15, "status": "SELECTION_ENABLED", "minStake": 1, "maxStake": 500},
                            {"outcome": "draw", "price": 3.4, "status": "SELECTION_ENABLED"},
                            {"outcome": "away", "price": 3.2, "status": "SELECTION_ENABLED"},
                        ]
                    }
                }
            }
        },
    }
    cot_ok = cli.cotizar_seleccion_api(ev_ok, obj_local)
    assert cot_ok["disponible_api"] is True
    assert cot_ok["price"] == 2.15


def test_cloudbet_emparejador_mercados_y_tabs():
    from cloudbet import _tabs_para_objetivo
    from emparejador import elegir_opcion_mercado, interpretar_seleccion

    obj_ft = interpretar_seleccion("Gana Real Madrid", "Real Madrid vs Barcelona")
    assert _tabs_para_objetivo(obj_ft)[0] == "tabSelector-main"
    elegida_es = elegir_opcion_mercado(
        obj_ft,
        [
            {"mercado": "Resultado a tiempo completo", "etiqueta": "Real Madrid", "cuota": 2.1, "pos_en_mercado": 0, "total_en_mercado": 3},
            {"mercado": "Resultado a tiempo completo", "etiqueta": "Empate", "cuota": 3.5, "pos_en_mercado": 1, "total_en_mercado": 3},
            {"mercado": "Resultado a tiempo completo", "etiqueta": "Barcelona", "cuota": 3.3, "pos_en_mercado": 2, "total_en_mercado": 3},
        ],
    )
    assert elegida_es is not None and elegida_es["etiqueta"] == "Real Madrid"

    elegida_en = elegir_opcion_mercado(
        obj_ft,
        [
            {"mercado": "Full Time Result", "etiqueta": "Real Madrid", "cuota": 2.1, "pos_en_mercado": 0, "total_en_mercado": 3},
            {"mercado": "Full Time Result", "etiqueta": "Draw", "cuota": 3.5, "pos_en_mercado": 1, "total_en_mercado": 3},
        ],
    )
    assert elegida_en is not None and elegida_en["etiqueta"] == "Real Madrid"

    obj_1h = interpretar_seleccion("Gana Real Madrid 1ª mitad", "Real Madrid vs Barcelona")
    assert "tabSelector-half" in _tabs_para_objetivo(obj_1h)
    elegida_1h = elegir_opcion_mercado(
        obj_1h,
        [
            {"mercado": "Resultado a tiempo completo", "etiqueta": "Real Madrid", "cuota": 2.1, "pos_en_mercado": 0, "total_en_mercado": 3},
            {"mercado": "Resultado al descanso", "etiqueta": "Real Madrid", "cuota": 2.65, "pos_en_mercado": 0, "total_en_mercado": 3},
        ],
    )
    assert elegida_1h is not None and elegida_1h["mercado"] == "Resultado al descanso"

    obj_corners = interpretar_seleccion("Más de 9.5 corners", "Real Madrid vs Barcelona")
    assert _tabs_para_objetivo(obj_corners)[0] == "tabSelector-corners"
    elegida_corners = elegir_opcion_mercado(
        obj_corners,
        [
            {"mercado": "Total de goles", "etiqueta": "Más de 2.5", "cuota": 1.8},
            {"mercado": "Total de córneres", "etiqueta": "Más de 9.5", "cuota": 1.92},
        ],
    )
    assert elegida_corners is not None and elegida_corners["mercado"] == "Total de córneres"

    assert _tabs_para_objetivo(interpretar_seleccion("Más de 4.5 tarjetas", "A vs B"))[0] == "tabSelector-cards"
    assert _tabs_para_objetivo(interpretar_seleccion("Real Madrid -0.5 handicap", "Real Madrid vs Barcelona"))[0] == "tabSelector-asianLines"


def test_a001_a010_seguridad_cloudbet_nunca_apuesta():
    import ast
    import re

    for nombre in ("cloudbet_api.py", "cloudbet.py"):
        ruta = os.path.join(CARPETA, nombre)
        codigo = open(ruta, encoding="utf-8").read()
        tree = ast.parse(codigo)

        # Jamas debe llamar a httpx.post / requests.post / .post(...) ni construir endpoints de /bets/place
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                assert node.func.attr != "post", f"{nombre} no puede hacer llamadas POST"
            if isinstance(node, ast.Constant) and isinstance(node.value, str):
                # Permitido solo en docstrings de archivo si empieza con IMPORTANTE, pero prohibido en URLs activas
                if "bets/place" in node.value and "NO realiza" not in node.value and "NUNCA" not in node.value and "PROHIBIDO" not in node.value:
                    raise AssertionError(f"Endpoint prohibido encontrado en {nombre}: {node.value}")

    # En _iluminar_boton_final de cloudbet.py jamas se invoca .click()
    codigo_cb = open(os.path.join(CARPETA, "cloudbet.py"), encoding="utf-8").read()
    m = re.search(r"def _iluminar_boton_final\(self\)[^:]*:.*?(?=\n    def |\Z)", codigo_cb, re.S)
    assert m is not None
    cuerpo_resaltado = m.group(0)
    assert ".click(" not in cuerpo_resaltado


def test_enrutamiento_asistente_y_puente_cloudbet(monkeypatch):
    from asistente import procesar_orden
    from puente_supabase import PuenteSupabase

    llamadas_kd = []
    llamadas_cb = []
    actualizaciones = []

    class DobleKD:
        def preparar_boleto(self, evento, seleccion, monto, deporte="", cuota_esperada=None, progreso_cb=None):
            llamadas_kd.append((evento, seleccion, monto))
            return {"ok": True, "mensaje": "KD listo", "cuota_encontrada": 1.88}

    class DobleCB:
        def preparar_boleto(self, evento, seleccion, monto, deporte="", cuota_esperada=None, progreso_cb=None):
            llamadas_cb.append((evento, seleccion, monto))
            return {"ok": True, "mensaje": "CB listo", "cuota_encontrada": 2.04}

    class DoblePuente:
        def actualizar_orden(self, orden_id, estado, mensaje_estado="", cuota_encontrada=None):
            actualizaciones.append((orden_id, estado, mensaje_estado, cuota_encontrada))

    # 1) Orden para Cloudbet va a asistente_cloudbet y reporta cuota_encontrada
    res_cb = procesar_orden(
        {"id": "ord-cb-1", "casa": "Cloudbet", "evento": "Brentford vs Newcastle", "seleccion": "Más de 2.5 goles", "monto": 5},
        DobleKD(),
        DoblePuente(),
        asistente_cloudbet=DobleCB(),
    )
    assert res_cb["ok"] is True
    assert len(llamadas_cb) == 1 and len(llamadas_kd) == 0
    assert actualizaciones[-1][1] == "listo_para_confirmar"
    assert actualizaciones[-1][3] == 2.04

    # 2) Compatibilidad con 3 argumentos posicionales para KingDeportes
    res_kd = procesar_orden(
        {"id": "ord-kd-1", "casa": "KingDeportes", "evento": "Madrid vs Barça", "seleccion": "Local", "monto": 3},
        DobleKD(),
        DoblePuente(),
    )
    assert res_kd["ok"] is True
    assert len(llamadas_kd) == 1

    # 3) PuenteSupabase: filtro multi-casa y casa unica + grupos_escuchando en latir()
    p_dual = PuenteSupabase({"supabase_url": "https://x.supabase.co", "supabase_service_role_key": "k"})
    assert p_dual._filtro_casa() == "in.(KingDeportes,Cloudbet)"
    p_uno = PuenteSupabase({"supabase_url": "https://x.supabase.co", "supabase_service_role_key": "k"}, casas_soportadas=["Cloudbet"])
    assert p_uno._filtro_casa() == "eq.Cloudbet"

    enviados = []

    class RespOk:
        status_code = 201
        text = "ok"

    monkeypatch.setattr("puente_supabase.httpx.post", lambda url, headers=None, json=None, timeout=None: enviados.append(json) or RespOk())
    assert p_dual.latir("activo", grupos_escuchando=["Cloudbet · Saldo: 7.00 USDC"]) is True
    assert enviados[-1]["grupos_escuchando"] == ["Cloudbet · Saldo: 7.00 USDC"]


def test_asegurar_config_interactiva_claves_nuevas_y_preservacion(tmp_path, monkeypatch):
    import json
    from asistente import asegurar_config_interactiva

    for var in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "USUARIO_ID", "CLOUDBET_API_KEY_RAW", "CLOUDBET_API_KEY"):
        monkeypatch.delenv(var, raising=False)

    ej_path = tmp_path / "config.example.json"
    cfg_path = tmp_path / "config.json"

    ejemplo = {
        "supabase_url": "",
        "supabase_service_role_key": "",
        "bot_id": "asistente_kingdeportes",
        "bot_nombre": "Asistente Boleto · KingDeportes",
        "usuario_id": "",
        "perfil_chrome": "",
        "cdp_url": "",
        "casa_defecto": "Cloudbet",
        "cloudbet_api_key": "",
        "cloudbet_idioma": "es",
    }
    ej_path.write_text(json.dumps(ejemplo, indent=2), encoding="utf-8")

    # 1) Ya existe config.json antiguo (sin claves Cloudbet) -> preserva Supabase y solo pide cloudbet_api_key
    cfg_previo = {
        "supabase_url": "https://demo.supabase.co",
        "supabase_service_role_key": "sr-clave-previa",
        "usuario_id": "user-uuid-123",
    }
    cfg_path.write_text(json.dumps(cfg_previo, indent=2), encoding="utf-8")

    preguntadas = []

    def pedir_fake(clave, _desc, _sec, _obl):
        preguntadas.append(clave)
        if clave == "cloudbet_api_key":
            return "cb-clave-demo-123"
        return "valor-inesperado"

    res1 = asegurar_config_interactiva(str(cfg_path), str(ej_path), pedir_fn=pedir_fake, es_macos=False)
    assert preguntadas == ["cloudbet_api_key"]
    assert res1["supabase_url"] == "https://demo.supabase.co"
    assert res1["supabase_service_role_key"] == "sr-clave-previa"
    assert res1["usuario_id"] == "user-uuid-123"
    assert res1["cloudbet_api_key"] == "cb-clave-demo-123"
    assert res1["casa_defecto"] == "Cloudbet"
    assert res1["cloudbet_idioma"] == "es"

    # 2) Segunda ejecucion: con todo ya configurado NO vuelve a preguntar
    preguntadas.clear()
    res2 = asegurar_config_interactiva(str(cfg_path), str(ej_path), pedir_fn=pedir_fake, es_macos=False)
    assert preguntadas == []
    assert res2["cloudbet_api_key"] == "cb-clave-demo-123"

    # 3) Clave nueva futura agregada a config.example.json -> la pregunta una sola vez
    ejemplo["nueva_api_key"] = ""
    ej_path.write_text(json.dumps(ejemplo, indent=2), encoding="utf-8")
    preguntadas.clear()

    def pedir_futura(clave, _desc, _sec, _obl):
        preguntadas.append(clave)
        return "futura-999"

    res3 = asegurar_config_interactiva(str(cfg_path), str(ej_path), pedir_fn=pedir_futura, es_macos=False)
    assert preguntadas == ["nueva_api_key"]
    assert res3["nueva_api_key"] == "futura-999"

    # 4) Usuario omite cloudbet_api_key -> no falla y ajusta casa_defecto a KingDeportes para no molestar en bucle
    cfg_omision = tmp_path / "config_omision.json"
    cfg_omision.write_text(json.dumps(cfg_previo, indent=2), encoding="utf-8")
    omitidas = []
    res4 = asegurar_config_interactiva(
        str(cfg_omision),
        str(ej_path),
        pedir_fn=lambda clave, *_a: omitidas.append(clave) or None,
        es_macos=False,
    )
    assert "cloudbet_api_key" in omitidas
    assert res4["cloudbet_api_key"] == ""
    assert res4["casa_defecto"] == "KingDeportes"

    # En la siguiente corrida tras omitir ya no pregunta cloudbet_api_key solo
    omitidas.clear()
    asegurar_config_interactiva(
        str(cfg_omision),
        str(ej_path),
        pedir_fn=lambda clave, *_a: omitidas.append(clave) or None,
        es_macos=False,
    )
    assert omitidas == []

    # 5) Modo no interactivo (sin pedir_fn, sin TTY ni macOS) -> no bloquea y retorna dict
    monkeypatch.setattr("asistente._puede_interactuar", lambda *_a, **_kw: False)
    cfg_ci = tmp_path / "config_ci.json"
    cfg_ci.write_text(json.dumps(cfg_previo, indent=2), encoding="utf-8")
    res5 = asegurar_config_interactiva(str(cfg_ci), str(ej_path), pedir_fn=None, es_macos=False)
    assert res5["supabase_url"] == "https://demo.supabase.co"
    assert res5["casa_defecto"] == "Cloudbet"


def test_iniciar_mac_sh_sintaxis_y_autoactualizacion():
    import subprocess

    ruta_sh = os.path.join(CARPETA, "iniciar_mac.sh")
    subprocess.run(["bash", "-n", ruta_sh], check=True)
    txt = open(ruta_sh, encoding="utf-8").read()
    assert "git pull --ff-only" in txt
    assert "asistente.py configurar" in txt
    assert "ASISTENTE_YA_ACTUALIZADO" in txt
    assert "exec .venv/bin/python -u asistente.py" in txt


def test_cloudbet_nunca_usa_channel_chrome_y_reintenta_candado(tmp_path, monkeypatch):
    import sys
    import types
    from cloudbet import AsistenteCloudbet

    codigo_cb = open(os.path.join(CARPETA, "cloudbet.py"), encoding="utf-8").read()
    assert 'channel="chrome"' not in codigo_cb
    assert "channel='chrome'" not in codigo_cb

    perfil = tmp_path / "perfil_chrome_cloudbet"
    perfil.mkdir(parents=True)
    lock_file = perfil / "SingletonLock"
    lock_file.write_text("12345", encoding="utf-8")

    intentos = []
    timeouts = {}

    class FakePage:
        url = "about:blank"

    class FakeContext:
        def __init__(self):
            self.pages = [FakePage()]

        def set_default_timeout(self, ms):
            timeouts["default"] = ms

        def set_default_navigation_timeout(self, ms):
            timeouts["nav"] = ms

        def add_cookies(self, _cookies):
            pass

    class FakeChromium:
        def launch_persistent_context(self, **kwargs):
            intentos.append(kwargs)
            assert "channel" not in kwargs
            if len(intentos) == 1:
                raise RuntimeError("TargetClosedError: Abriendo en una sesión existente del navegador")
            return FakeContext()

    class FakePW:
        def __init__(self):
            self.chromium = FakeChromium()

        def stop(self):
            pass

    class FakeSyncPW:
        def start(self):
            return FakePW()

    fake_sync_mod = types.ModuleType("playwright.sync_api")
    fake_sync_mod.sync_playwright = lambda: FakeSyncPW()
    fake_pkg = types.ModuleType("playwright")
    fake_pkg.sync_api = fake_sync_mod
    monkeypatch.setitem(sys.modules, "playwright", fake_pkg)
    monkeypatch.setitem(sys.modules, "playwright.sync_api", fake_sync_mod)
    monkeypatch.setattr("cloudbet.subprocess.run", lambda *_a, **_kw: None)
    monkeypatch.setattr("cloudbet.time.sleep", lambda *_a, **_kw: None)

    sesion_path = tmp_path / "sesion_cloudbet.json"
    cb = AsistenteCloudbet(perfil_dir=str(perfil), api_key="k-test", sesion_archivo=str(sesion_path))
    cb._iniciar_navegador()

    assert len(intentos) == 2
    assert not lock_file.exists()
    assert cb._page is not None
    assert timeouts == {"default": 15000, "nav": 25000}


def test_cloudbet_proxy_cdp_seguro_lock_y_arranque_resiliente(tmp_path, monkeypatch):
    import json
    import sys
    import types
    from asistente import (
        CLAVES_SIN_PREGUNTA,
        _adquirir_lock_instancia,
        _liberar_lock_instancia,
        asegurar_config_interactiva,
    )
    from cloudbet import AsistenteCloudbet, _parsear_proxy_playwright
    from cloudbet_api import ClienteCloudbetAPI

    # 1) Parser de proxy para Playwright
    assert _parsear_proxy_playwright("") is None
    assert _parsear_proxy_playwright("http://u%201:p%40ss@127.0.0.1:8080") == {
        "server": "http://127.0.0.1:8080",
        "username": "u 1",
        "password": "p@ss",
    }
    assert _parsear_proxy_playwright("socks5://127.0.0.1:1080") == {"server": "socks5://127.0.0.1:1080"}
    assert _parsear_proxy_playwright("10.0.0.2:3128") == {"server": "http://10.0.0.2:3128"}

    # 2) Lock de instancia unica (evita abrir/cerrar ventanas en bucle por dos bots)
    ruta_lock = str(tmp_path / "asistente.lock")
    fh1 = _adquirir_lock_instancia(ruta_lock)
    assert fh1 is not None
    fh2 = _adquirir_lock_instancia(ruta_lock)
    assert fh2 is None
    _liberar_lock_instancia(fh1)
    fh3 = _adquirir_lock_instancia(ruta_lock)
    assert fh3 is not None
    _liberar_lock_instancia(fh3)

    # 3) cloudbet_proxy nunca dispara dialogo en Mac y ClienteCloudbetAPI solo pasa proxy= cuando hay valor
    assert "cloudbet_proxy" in CLAVES_SIN_PREGUNTA
    for var in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "CLOUDBET_API_KEY_RAW", "CLOUDBET_API_KEY", "CLOUDBET_PROXY"):
        monkeypatch.delenv(var, raising=False)
    ej = tmp_path / "ej.json"
    cfg = tmp_path / "cfg.json"
    ej.write_text(json.dumps({"supabase_url": "", "supabase_service_role_key": "", "cloudbet_proxy": "", "cloudbet_api_key": ""}), encoding="utf-8")
    cfg.write_text(json.dumps({"supabase_url": "https://x.supabase.co", "supabase_service_role_key": "sr", "cloudbet_api_key": "cb"}), encoding="utf-8")
    pedidas = []
    res_cfg = asegurar_config_interactiva(str(cfg), str(ej), pedir_fn=lambda k, *_a: pedidas.append(k) or "", es_macos=False)
    assert pedidas == []
    assert "cloudbet_proxy" not in res_cfg or res_cfg.get("cloudbet_proxy") == ""

    llamadas_kw = []

    class RespOk:
        status_code = 200
        text = '{"currencies":["USDC"]}'

        def json(self):
            return {"currencies": ["USDC"]}

    monkeypatch.setattr("cloudbet_api.httpx.get", lambda url, **kw: llamadas_kw.append(kw) or RespOk())
    ClienteCloudbetAPI(api_key="k")._get_json("/pub/v1/account/currencies")
    assert "proxy" not in llamadas_kw[-1]
    ClienteCloudbetAPI(api_key="k", proxy="http://127.0.0.1:8888")._get_json("/pub/v1/account/currencies")
    assert llamadas_kw[-1]["proxy"] == "http://127.0.0.1:8888"

    # 4) CDP selecciona pestaña cloudbet.com existente o abre nueva pestaña sin pisar HeadQuarters
    class PagFake:
        def __init__(self, url):
            self.url = url

        def goto(self, *_a, **_kw):
            raise TimeoutError("Proxy timeout")

        def evaluate(self, *_a, **_kw):
            return None

    class CtxCDP:
        def __init__(self, paginas):
            self.pages = paginas
            self.creadas = []

        def new_page(self):
            p = PagFake("about:blank")
            self.creadas.append(p)
            return p

    class BrowserCDP:
        def __init__(self, ctx):
            self.contexts = [ctx]

        def close(self):
            pass

    ctx_con_cb = CtxCDP([PagFake("https://headquarters-seven-ebon.vercel.app/senales"), PagFake("https://www.cloudbet.com/es/sports")])
    ctx_sin_cb = CtxCDP([PagFake("https://headquarters-seven-ebon.vercel.app/senales")])

    estado_cdp = {"ctx": ctx_con_cb}

    class ChromiumCDP:
        def connect_over_cdp(self, _url):
            return BrowserCDP(estado_cdp["ctx"])

    class PWCDP:
        def __init__(self):
            self.chromium = ChromiumCDP()

        def stop(self):
            pass

    class SyncPWCDP:
        def start(self):
            return PWCDP()

    fake_sync_mod = types.ModuleType("playwright.sync_api")
    fake_sync_mod.sync_playwright = lambda: SyncPWCDP()
    fake_pkg = types.ModuleType("playwright")
    fake_pkg.sync_api = fake_sync_mod
    monkeypatch.setitem(sys.modules, "playwright", fake_pkg)
    monkeypatch.setitem(sys.modules, "playwright.sync_api", fake_sync_mod)
    monkeypatch.setattr("cloudbet._pausa", lambda *_a, **_kw: None)
    monkeypatch.setattr("cloudbet.traer_ventana_al_frente_mac", lambda: False)

    cb1 = AsistenteCloudbet(perfil_dir=str(tmp_path / "p1"), cdp_url="http://127.0.0.1:9222", api_key="k")
    cb1._iniciar_navegador()
    assert cb1._page.url == "https://www.cloudbet.com/es/sports"

    estado_cdp["ctx"] = ctx_sin_cb
    cb2 = AsistenteCloudbet(perfil_dir=str(tmp_path / "p2"), cdp_url="http://127.0.0.1:9222", api_key="k")
    cb2._iniciar_navegador()
    assert len(ctx_sin_cb.creadas) == 1
    assert cb2._page is ctx_sin_cb.creadas[0]

    # 5) abrir_cloudbet NO crashea ni cierra la ventana si page.goto falla por timeout/proxy
    cb2.abrir_cloudbet()
    assert cb2._page is not None
