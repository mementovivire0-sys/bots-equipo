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




