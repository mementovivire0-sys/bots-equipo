# -*- coding: utf-8 -*-
"""
Tests de la Jugada del día (dashboard/panel/app/analitica/jugada-del-dia). Solo pytest: el CI no instala Node.

Cuidan las reglas que no se pueden romper (vienen de ASIGNADORbot, candados C253 y C259–C269):
  - todo sale de la API pública y gratis de ESPN (sin claves ni servicios de pago),
  - no se raspa Flashscore / WhoScored (solo una búsqueda de Google en el navegador),
  - lo que se navega en el mini navegador NO sale del navegador (privacidad),
  - sin proxies contra X-Frame-Options/CSP; iframe 16:9, YouTube → /embed/,
  - la ficha tiene siempre las 4 pestañas y va DEBAJO del mini navegador.
"""
import os
import re

PANEL = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "panel")


def _leer(ruta):
    with open(os.path.join(PANEL, ruta), encoding="utf-8") as f:
        return f.read()


PAGINA = "app/analitica/jugada-del-dia/page.js"
API = "app/api/partido/route.js"
ESPN = "lib/partido_espn.js"
MERCADOS = "lib/mercados.js"
TARJETA = "components/PartidoVivo.jsx"
NAV = "components/MiniNavegador.jsx"
FICHA = "components/FichaPartido.jsx"
TODOS = [PAGINA, API, ESPN, MERCADOS, TARJETA, NAV, FICHA]


def test_existen_los_archivos():
    faltan = [r for r in TODOS if not os.path.isfile(os.path.join(PANEL, r))]
    assert not faltan, "Faltan archivos de la Jugada del día: %s" % faltan


def test_solo_espn_publico_y_sin_claves():
    espn = _leer(ESPN)
    assert "https://site.api.espn.com/apis/site/v2/sports/soccer/all/" in espn
    hosts = set(re.findall(r"https?://([a-z0-9.-]+)", espn))
    assert hosts == {"site.api.espn.com"}, "El servidor solo debe leer ESPN, lee: %s" % hosts
    for r in TODOS:
        txt = _leer(r)
        assert not re.search(r"api[_-]?key|apikey|Authorization|process\.env", txt, re.I), "%s no debe usar claves" % r


def test_no_se_raspa_flashscore_ni_whoscored():
    for r in TODOS:
        txt = _leer(r)
        for web in ("flashscore", "whoscored"):
            for m in re.finditer(web, txt, re.I):
                linea = txt[txt.rfind("\n", 0, m.start()) + 1: txt.find("\n", m.start())]
                assert "fetch(" not in linea and "https://www." + web not in linea.lower(), \
                    "%s: %s solo puede salir como búsqueda de Google, no se entra en su web: %s" % (r, web, linea.strip())
    tarjeta = _leer(TARJETA)
    assert "https://www.google.com/search?q=" in tarjeta and "site:${sitio}" in tarjeta


def test_privacidad_lo_navegado_no_sale_del_navegador():
    nav = _leer(NAV)
    assert "fetch(" not in nav and "XMLHttpRequest" not in nav and "sendBeacon" not in nav, \
        "El mini navegador no puede mandar nada a ningún servidor"
    assert not re.search(r"import[^;]*supabase", nav, re.I) and "console.log" not in nav
    for r in (API, ESPN, TARJETA, PAGINA):
        assert "miniNavHQ" not in _leer(r), "%s no debe tocar lo navegado (miniNavHQ)" % r
    # la tarjeta solo manda equipos, fecha y mercado al servidor
    assert re.search(r"new URLSearchParams\(\{ local: partido\.local, visitante: partido\.visitante, fecha: partido\.fecha, tipo: [^,]+, linea: [^}]+\}\)", _leer(TARJETA))


def test_mini_navegador_sin_proxies_16_9_y_youtube_embed():
    nav = _leer(NAV)
    assert "https://www.youtube.com/embed/" in nav and "?autoplay=1" in nav
    assert "https://www.google.com/webhp?igu=1" in nav
    for boton in ("←", "→", "⟳", "🏠", "📌", "Ir", "Abrir aparte", "Pantalla completa", "Sin protección", "Protegido"):
        assert boton in nav, "Falta el botón %s del mini navegador" % boton
    assert "libre !== false" in nav, "Por defecto va SIN protección (decisión de Rafa)"
    assert not re.search(r"proxy|corsproxy|allorigins", nav, re.I)
    css = _leer("app/globals.css")
    assert re.search(r"\.mnW \{[^}]*aspect-ratio: 16 / 9", css), "El iframe debe ir en 16:9"


def test_ficha_4_pestanas_y_debajo_del_mini_navegador():
    ficha = _leer(FICHA)
    for t in ('"Resumen"', '"Estadísticas"', '"Alineaciones"', '"Previa"'):
        assert t in ficha
    assert "useState(true)" in ficha, "La ficha va abierta"
    tarjeta = _leer(TARJETA)
    assert tarjeta.index("<MiniNavegador") < tarjeta.index("<FichaPartido"), "La ficha va DEBAJO del mini navegador"
    assert tarjeta.index("🔎 Flashscore") < tarjeta.index("<MiniNavegador")
    assert "30000" in tarjeta and "1000)" in tarjeta, "Refresco cada 30 s y cuenta atrás cada 1 s"


def test_mercados_que_se_siguen_solos():
    merc = _leer(MERCADOS)
    for tipo in ("ganador_local", "empate", "ganador_visitante", "doble_local", "doble_visitante", "over", "under", "ambos_marcan", "ambos_no"):
        assert '"%s"' % tipo in merc or "%s:" % tipo in merc


def test_mini_navegador_general_siempre_visible():
    # Rafa, 8 dic: «haz que el mini navegador igual aparezca» aunque no haya partidos.
    pagina = _leer(PAGINA)
    assert '<MiniNavegador id="general"' in pagina and "abiertoPorDefecto" in pagina
    assert pagina.index('<MiniNavegador id="general"') < pagina.index("Sin partidos todavía")


def test_jugadas_del_lector_e_historial():
    def _leer(r):
        return open(os.path.join(PANEL, r), encoding="utf-8").read()

    # v0.8.0: las jugadas del lector de WhatsApp salen solas y hay Historial con % por mercado.
    pag = _leer("app/analitica/jugada-del-dia/page.js")
    assert "leerJugadas" in pag and "JugadaHQ" in pag
    hist = _leer("app/analitica/historial/page.js")
    for x in ("por mercado", "Por liga", "Por mes", "Dudosas", "Es correcta"):
        assert x in hist, x
    lib = _leer("lib/jugadas_hq.js")
    assert "ganadas / (ganadas + perdidas)" in lib and 'j.estado !== "verificada"' in lib   # dudosas no cuentan
    assert "service_role" not in lib and "createSignedUrl" in lib                         # captura privada
    sql = _leer("../supabase/jugadas_hq.sql")
    assert "enable row level security" in sql and "'capturas-jugadas', false" in sql
    assert "for insert" not in sql                                                         # solo el lector (service_role) inserta
