# -*- coding: utf-8 -*-
"""
Controlador Playwright para KingDeportes (Altenar).
Modo asistente de boleto (Opción A):
  1. Abre KingDeportes en una ventana real de Chrome (perfil persistente + respaldo de cookies).
  2. Cambia automáticamente el formato a cuotas Decimales (2.00) cuando está disponible.
  3. Trae la ventana al frente y muestra un HUD flotante + iluminación verde en cada paso.
  4. Encuentra el partido por índice JSON de Altenar o navegando los cupones por deporte / En Vivo.
  5. Abre el mercado (expandiendo todas las líneas en Total/Handicap y pestañas como Corners/Bookings).
  6. Rellena el monto en el boleto (simple o combinada), avisa si la cuota bajó y resalta el botón final.
  7. SE DETIENE AQUÍ: nunca pulsa "Realizar apuesta" ni intenta saltar verificaciones/CAPTCHAs (A001/A002).
"""
from __future__ import annotations

import json
import logging
import os
import random
import subprocess
import sys
import time

from emparejador import (
    _compatibilidad_mercado,
    deporte_tab_live,
    detectar_deporte_url,
    dividir_combinada,
    elegir_boton_rapido_lista,
    elegir_opcion_mercado,
    interpretar_seleccion,
    normalizar,
    parsear_cuota_decimal,
    puntaje_partido,
)

log = logging.getLogger("asistente_boleto")

URL_BASE_ALTENAR = "https://kingdeportes.com/altenar"
URL_DEPORTES = "https://kingdeportes.com/altenar#/overview"
URL_OVERVIEW = "https://kingdeportes.com/altenar#/overview"

SEL_EVENTO = 'div[class*="EventBoxContainer"]'
SEL_EQUIPO = '[class*="CompetitorName"]'
SEL_MARKET_BOX = 'div[class*="EventDetailsMarketBoxContainer"]'
SEL_MARKET_HEADER = '[class*="EventDetailsMarketHeader"], [class*="MarketHeader"]'
SEL_ODD_BUTTON = 'div[class*="EventDetailsMarketBoxContainer"] button[class*="OddBoxButton"]:not([class*="BoostedOddBoxButton"])'
SEL_BETSLIP_HEADER = 'div[class*="BetSlipHeaderContainer"]'
SEL_BETSLIP_BOX = 'div[class*="BetSlipContainer"]'
SEL_BETSLIP_SELECTION = 'div[class*="BetSlipSelectionBoxContainer"]'
SEL_STAKE_INPUT = 'div[class*="BetSlipContainer"] input[class*="StakeInput"]'
SEL_PLACE_BET = 'div[class*="BetSlipButtonsContainer"] button[class*="PlaceBetButton"]'


def _es_hash_ficha_partido(hash_txt: str, ev_id: str = "") -> bool:
    """Acepta rutas de ficha pre-partido (/event/<id>) y En Vivo (/liveEvent/<id>)."""
    h = str(hash_txt or "").lower()
    if "/event/" not in h and "/liveevent/" not in h:
        return False
    if ev_id:
        ev_low = str(ev_id).strip().lower()
        return f"/event/{ev_low}" in h or f"/liveevent/{ev_low}" in h
    return True


JS_LEER_CABECERA_PARTIDO = """
() => {
  const hash = window.location.hash || '';
  const limp = s => String(s || '').replace(/\\s+/g, ' ').trim();
  const nombres = [];
  const vistosN = new Set();
  for (const el of document.querySelectorAll('[class*="ScoreboardCompetitorName"], div[class*="Scoreboard"] [class*="CompetitorName"]')) {
    const t = limp(el.innerText);
    if (t && !vistosN.has(t.toLowerCase())) {
      vistosN.add(t.toLowerCase());
      nombres.push(t);
    }
  }
  const crumbs = Array.from(document.querySelectorAll('div[class*="BreadcrumbsContainer"] [class*="Breadcrumb"]'))
    .map(el => limp(el.innerText))
    .filter(Boolean);
  const breadcrumb = crumbs.length ? crumbs[crumbs.length - 1] : '';
  const botones = document.querySelectorAll(
    'div[class*="EventDetailsMarketBoxContainer"] button[class*="OddBoxButton"]:not([class*="BoostedOddBoxButton"])'
  ).length;
  return { hash, nombres, breadcrumb, botones };
}
"""

JS_CONTAR_SELECCIONES_BOLETO = """
() => {
  const sels = document.querySelectorAll('div[class*="BetSlipSelectionBoxContainer"]');
  if (sels.length > 0) return sels.length;
  const hdr = document.querySelector('div[class*="BetSlipHeaderContainer"]');
  if (!hdr) return 0;
  const spans = Array.from(hdr.querySelectorAll('*'))
    .map(el => String(el.childElementCount === 0 ? (el.innerText || '') : '').replace(/\\s+/g, ' ').trim())
    .filter(Boolean);
  for (const s of spans) {
    if (/^\\d+$/.test(s)) {
      const n = parseInt(s, 10);
      if (n >= 1 && n <= 20) return n;
    }
  }
  const txt = String(hdr.innerText || '').replace(/\\s+/g, ' ').trim().toLowerCase();
  const mCuota = txt.match(/(?:cuota total|total odds)[^0-9]*(\\d+(?:[.,]\\d+)?)/i);
  if (mCuota && parseFloat(mCuota[1].replace(',', '.')) > 1.0) return 1;
  return 0;
}
"""

JS_LEER_TARJETAS_EVENTOS = """
() => {
  const limp = s => String(s || '').replace(/\\s+/g, ' ').trim();
  const cards = Array.from(document.querySelectorAll('div[class*="EventBoxContainer"]'));
  const globalSel = document.querySelector('[class*="HeaderMarketSelectedName"]');
  const globalColsWrap = document.querySelector('[class*="HeaderMarketNames"]');

  return cards.map((card, i) => {
    card.setAttribute('data-hq-ev-id', String(i));
    const eqs = [];
    const vistos = new Set();
    for (const el of card.querySelectorAll('[class*="CompetitorName"]')) {
      const t = limp(el.innerText);
      if (t && !vistos.has(t.toLowerCase())) {
        vistos.add(t.toLowerCase());
        eqs.push(t);
      }
    }
    const equipos = eqs.length ? eqs : (limp(card.innerText) ? [limp(card.innerText)] : []);

    let scope = card.parentElement;
    let selEl = null;
    let colsWrap = null;
    for (let d = 0; d < 5 && scope && scope !== document.body; d++) {
      if (!selEl) selEl = scope.querySelector('[class*="HeaderMarketSelectedName"]');
      if (!colsWrap) colsWrap = scope.querySelector('[class*="HeaderMarketNames"]');
      if (selEl && colsWrap) break;
      scope = scope.parentElement;
    }
    const mercadoHeader = limp((selEl || globalSel) ? (selEl || globalSel).innerText : '');
    const cw = colsWrap || globalColsWrap;
    const colsHeader = cw
      ? Array.from(cw.querySelectorAll('[class*="HeaderMarketName"]')).slice(0, 3).map(e => limp(e.innerText)).filter(Boolean)
      : [];

    const mBox = card.querySelector('div[class*="MarketContainer"]') || card;
    const oddBtns = Array.from(
      mBox.querySelectorAll('button[class*="OddBoxButton"]:not([class*="BoostedOddBoxButton"])')
    ).slice(0, 3);
    const botones = oddBtns.map((btn, k) => {
      const attr = `${i}-${k}`;
      btn.setAttribute('data-hq-card-odd', attr);
      const valEl = btn.querySelector('[class*="OddValue"]');
      const texto = limp(valEl ? valEl.innerText : btn.innerText);
      const disabled = Boolean(btn.disabled || btn.getAttribute('aria-disabled') === 'true');
      return { idx_btn: k, attr, texto, disabled };
    });

    return {
      idx: i,
      equipos,
      mercado_header: mercadoHeader,
      cols_header: colsHeader,
      botones,
    };
  });
}
"""

JS_LEER_OPCIONES_MERCADO = """
() => {
  const out = [];
  const boxes = Array.from(document.querySelectorAll('div[class*="EventDetailsMarketBoxContainer"]'));
  let uid = 0;

  for (const box of boxes) {
    const nameEl =
      box.querySelector('[class^="EventDetailsMarketName-"], [class*=" EventDetailsMarketName-"]') ||
      box.querySelector('[class*="EventDetailsMarketName"]');
    const headerEl = box.querySelector('[class*="EventDetailsMarketHeader"], [class*="MarketHeader"]');
    const rawMercado = nameEl ? nameEl.innerText : (headerEl ? headerEl.innerText : '');
    const mercado = String(rawMercado || '').replace(/\\s+/g, ' ').trim();

    const btns = Array.from(
      box.querySelectorAll('button[class*="OddBoxButton"]:not([class*="BoostedOddBoxButton"])')
    );

    btns.forEach((btn, pos) => {
      if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
      const curUid = uid++;
      btn.setAttribute('data-hq-odd-id', String(curUid));

      const labelContentEl = btn.querySelector('[class*="OddLabelContent"]');
      const labelEl = btn.querySelector('[class*="OddLabel"]');
      const specialEl = btn.querySelector('[class*="OddSpecialValue"]');
      const valueEl = btn.querySelector('[class*="OddValue"]');

      let etiqueta = '';
      if (labelEl && specialEl) {
        etiqueta = `${labelEl.innerText || ''} ${specialEl.innerText || ''}`;
      } else if (labelContentEl) {
        etiqueta = labelContentEl.innerText || '';
      } else if (labelEl) {
        etiqueta = labelEl.innerText || '';
      } else {
        etiqueta = btn.innerText || '';
      }
      etiqueta = String(etiqueta).replace(/\\s+/g, ' ').trim();
      const cuota = String(valueEl ? valueEl.innerText : '').replace(/\\s+/g, ' ').trim();

      if (etiqueta) {
        out.push({
          uid: curUid,
          indice: curUid,
          mercado,
          etiqueta,
          cuota,
          pos_en_mercado: pos,
          total_en_mercado: btns.length,
        });
      }
    });
  }
  return out;
}
"""


def _pausa(min_s: float = 0.4, max_s: float = 0.9):
    time.sleep(random.uniform(min_s, max_s))


def _es_error_navegador_cerrado(exc: Exception) -> bool:
    """Detecta errores de Playwright cuando el usuario cerró la pestaña o la ventana de Chrome."""
    txt = str(exc).lower()
    return any(
        frase in txt
        for frase in (
            "target page, context or browser has been closed",
            "target closed",
            "browser has been closed",
            "context has been closed",
            "connection closed",
        )
    )


def traer_ventana_al_frente_mac():
    """En macOS trae la ventana de Chromium/Chrome de Playwright al frente para que no quede tapada."""
    if sys.platform != "darwin":
        return False
    script = (
        'tell application "System Events"\n'
        '  repeat with nombre in {"Google Chrome for Testing", "Chromium", "Google Chrome"}\n'
        '    if exists process nombre then\n'
        '      set frontmost of process nombre to true\n'
        '      exit repeat\n'
        '    end if\n'
        '  end repeat\n'
        'end tell'
    )
    try:
        subprocess.run(["osascript", "-e", script], timeout=2, check=False, capture_output=True)
        return True
    except Exception:
        return False


def _extraer_eventos_json(
    nodo,
    vistos: dict,
    fallback_sport: int | None = None,
    en_events: bool = False,
    comp_map: dict | None = None,
    champ_map: dict | None = None,
    en_live: bool = False,
):
    """Recorre respuestas JSON de Altenar (incl. store normalizado con competitorIds/champs) y extrae eventos."""
    if comp_map is None:
        comp_map = {}
    if champ_map is None:
        champ_map = {}

    if isinstance(nodo, list):
        for item in nodo:
            _extraer_eventos_json(
                item,
                vistos,
                fallback_sport,
                en_events=en_events,
                comp_map=comp_map,
                champ_map=champ_map,
                en_live=en_live,
            )
        return
    if not isinstance(nodo, dict):
        return

    # Pre-indexar tablas normalizadas de Altenar si están presentes en este nivel
    comps_lista = nodo.get("competitors")
    if isinstance(comps_lista, list):
        for c in comps_lista:
            if isinstance(c, dict) and c.get("id") is not None and c.get("name"):
                comp_map[str(c["id"])] = str(c["name"]).strip()

    champs_lista = nodo.get("champs") or nodo.get("championships")
    if isinstance(champs_lista, list):
        for ch in champs_lista:
            if isinstance(ch, dict) and ch.get("id") is not None:
                champ_map[str(ch["id"])] = {
                    "catId": ch.get("categoryId") or ch.get("catId"),
                    "sportId": ch.get("sportId"),
                }

    ev_id = nodo.get("id") or nodo.get("eventId")
    nombre = nodo.get("name") or nodo.get("eventName")
    sport_id = nodo.get("sportId") or fallback_sport
    cat_id = nodo.get("categoryId") or nodo.get("catId")
    champ_id = nodo.get("champId") or nodo.get("championshipId")

    if champ_id is not None and str(champ_id) in champ_map:
        info_ch = champ_map[str(champ_id)]
        cat_id = cat_id or info_ch.get("catId")
        sport_id = sport_id or info_ch.get("sportId")

    equipos: list[str] = []
    if isinstance(comps_lista, list) and (len(comps_lista) <= 2 or en_events):
        equipos = [str(c.get("name") or "").strip() for c in comps_lista if isinstance(c, dict) and str(c.get("name") or "").strip()]
    elif isinstance(nodo.get("competitorIds"), list):
        equipos = [comp_map[str(cid)] for cid in nodo["competitorIds"] if str(cid) in comp_map]

    if not nombre and len(equipos) == 2:
        nombre = f"{equipos[0]} vs {equipos[1]}"

    es_mercado_u_odd = ("oddIds" in nodo) or ("price" in nodo) or ("marketId" in nodo and "competitorIds" not in nodo)
    nombre_low = str(nombre or "").lower()
    parece_partido = bool(
        not es_mercado_u_odd
        and "events" not in nodo
        and ev_id
        and nombre
        and sport_id
        and (
            en_events
            or (isinstance(nodo.get("competitors"), list) and len(nodo.get("competitors")) <= 2)
            or isinstance(nodo.get("competitorIds"), list)
            or " vs " in nombre_low
            or " vs. " in nombre_low
            or " - " in nombre_low
        )
    )
    if parece_partido:
        es_vivo = bool(en_live or nodo.get("isLive") or nodo.get("liveTime"))
        registro = {
            "id": str(ev_id),
            "nombre": str(nombre),
            "sportId": int(sport_id) if str(sport_id).isdigit() else sport_id,
            "catId": cat_id,
            "champId": champ_id,
        }
        if es_vivo:
            registro["en_vivo"] = True
        if len(equipos) >= 2:
            registro["equipos"] = equipos[:2]
        vistos[str(ev_id)] = registro

    for k, v in nodo.items():
        if not isinstance(v, (dict, list)):
            continue
        k_low = str(k).lower()
        if k_low in ("odds", "markets", "headers", "offers", "competitors", "champs", "championships", "categories"):
            continue
        es_lista_ev = k_low in ("events", "topevents", "liveevents")
        es_lista_live = (k_low == "liveevents") or (en_live and k_low == "events")
        _extraer_eventos_json(
            v,
            vistos,
            sport_id if es_lista_ev else fallback_sport,
            en_events=es_lista_ev,
            comp_map=comp_map,
            champ_map=champ_map,
            en_live=es_lista_live,
        )


class AsistenteKingDeportes:
    def __init__(self, perfil_dir: str = "", cdp_url: str = ""):
        self.perfil_dir = perfil_dir or os.path.join(os.path.dirname(__file__), "datos", "perfil_chrome")
        self.sesion_archivo = os.path.join(os.path.dirname(self.perfil_dir), "sesion_kingdeportes.json")
        self.cdp_url = (cdp_url or "").strip()
        self._pw = None
        self._ctx = None
        self._browser = None
        self._page = None
        self._page_hooked = None
        self._indice_eventos: dict[str, dict] = {}
        self._formato_decimal_ok = False
        self._reintento_sesion_hecho = False
        self._ultimo_diagnostico: dict = {}
        self._seleccion_rapida_lista: dict | None = None

    def _pagina_viva(self, page) -> bool:
        """Comprueba realmente contra Chrome si la pestaña sigue viva con timeout corto (nunca se cuelga)."""
        if page is None:
            return False
        try:
            if page.is_closed():
                return False
            if hasattr(page, "wait_for_function"):
                page.wait_for_function("() => true", timeout=2500)
            else:
                page.evaluate("() => true")
            return True
        except Exception:
            return False

    def _limpiar_candados_perfil(self):
        """Elimina archivos Singleton* huérfanos si Chrome se cerró de golpe y dejó el perfil bloqueado."""
        for nombre in ("SingletonLock", "SingletonSocket", "SingletonCookie"):
            ruta = os.path.join(self.perfil_dir, nombre)
            try:
                if os.path.lexists(ruta):
                    os.unlink(ruta)
            except OSError:
                pass

    def _reiniciar_navegador(self):
        """Limpia referencias a pestaña/contexto cerrados para poder reabrir Chrome limpio."""
        self.guardar_sesion()
        self._page = None
        self._page_hooked = None
        self._formato_decimal_ok = False
        if self._ctx and not self.cdp_url:
            try:
                self._ctx.close()
            except Exception:
                pass
        self._ctx = None
        if self._browser:
            try:
                self._browser.close()
            except Exception:
                pass
        self._browser = None

    def _indexar_respuesta_altenar(self, response):
        """Intercepta respuestas JSON de Altenar en segundo plano para tener índice instantáneo de partidos."""
        try:
            url = response.url or ""
            if not any(k in url for k in ("biahosted", "altenar")):
                return
            if response.status >= 400:
                return
            ct = (response.headers or {}).get("content-type", "").lower()
            if "json" not in ct and "/api/" not in url:
                return
            data = response.json()
            _extraer_eventos_json(data, self._indice_eventos)
        except Exception:
            pass

    def _conectar_eventos_pagina(self, page):
        if page is None or self._page_hooked is page:
            return
        try:
            page.on("response", self._indexar_respuesta_altenar)
            self._page_hooked = page
        except Exception:
            pass

    def _sesion_parece_autenticada(self, page=None) -> bool | None:
        """Detecta si la pestaña de KingDeportes tiene sesión abierta (True), cerrada (False) o desconocida (None)."""
        p = page if page is not None else self._page
        if p is None:
            return None
        url = (getattr(p, "url", "") or "").lower()
        if "/login" in url or "/register" in url:
            return False
        if "kingdeportes.com" not in url:
            return None
        script = """
        () => {
          const href = (window.location.href || '').toLowerCase();
          if (href.includes('/login') || href.includes('/register')) return false;
          const header = document.querySelector('header');
          if (!header) return null;
          const links = Array.from(header.querySelectorAll('a[href*="/login"], a[href*="/register"]'));
          for (const a of links) {
            const st = window.getComputedStyle(a);
            if (st && st.display !== 'none' && st.visibility !== 'hidden' && a.offsetParent !== null) {
              return false;
            }
          }
          const btnPlace = document.querySelector('button[class*="PlaceBetButton"]');
          if (btnPlace) {
            const t = (btnPlace.innerText || '').toLowerCase();
            if (t.includes('sign in') || t.includes('inicia') || t.includes('acceder')) {
              return false;
            }
          }
          return true;
        }
        """
        try:
            res = p.evaluate(script)
            return res if isinstance(res, bool) else None
        except Exception:
            return None

    def _archivo_sesion_autenticado(self) -> bool:
        if not os.path.isfile(self.sesion_archivo):
            return False
        try:
            with open(self.sesion_archivo, encoding="utf-8") as f:
                data = json.load(f)
            return bool(data.get("autenticado"))
        except Exception:
            return False

    def guardar_sesion(self) -> bool:
        """Guarda cookies de KingDeportes/Altenar sin sobrescribir respaldo autenticado con sesión cerrada."""
        if not self._ctx:
            return False
        try:
            estado_auth = self._sesion_parece_autenticada(self._page)
            tenia_auth = self._archivo_sesion_autenticado()
            if estado_auth is False and tenia_auth:
                log.info("Sesión cerrada actualmente en KingDeportes; se conserva el respaldo autenticado previo.")
                return False

            cookies = self._ctx.cookies()
            expira_7d = int(time.time()) + 7 * 86400
            filtradas = []
            for c in cookies or []:
                dom = (c.get("domain") or "").lower()
                if "kingdeportes" in dom or "altenar" in dom:
                    copia = dict(c)
                    if copia.get("expires", -1) in (-1, 0, None):
                        copia["expires"] = expira_7d
                    filtradas.append(copia)
            if not filtradas:
                return False
            autenticado = True if estado_auth is True else (tenia_auth if estado_auth is None else False)
            os.makedirs(os.path.dirname(self.sesion_archivo), exist_ok=True)
            with open(self.sesion_archivo, "w", encoding="utf-8") as f:
                json.dump(
                    {"cookies": filtradas, "autenticado": autenticado, "guardado_en": int(time.time())},
                    f,
                )
            return True
        except Exception:
            return False

    def restaurar_sesion(self, forzar: bool = False) -> bool:
        """Restaura cookies guardadas de KingDeportes sin pisar cookies persistentes más nuevas salvo forzar=True."""
        if not self._ctx or not os.path.isfile(self.sesion_archivo):
            return False
        try:
            with open(self.sesion_archivo, encoding="utf-8") as f:
                data = json.load(f)
            cookies = data.get("cookies") or []
            ahora = time.time()
            vigentes = [c for c in cookies if not c.get("expires") or c["expires"] == -1 or c["expires"] > ahora]
            if not vigentes:
                return False

            if not forzar:
                try:
                    actuales = self._ctx.cookies() or []
                    vivas = {
                        (c.get("name"), (c.get("domain") or "").lower())
                        for c in actuales
                        if "kingdeportes" in (c.get("domain") or "").lower()
                        and (c.get("expires") or -1) > ahora
                    }
                    vigentes = [
                        c for c in vigentes
                        if (c.get("name"), (c.get("domain") or "").lower()) not in vivas
                    ]
                except Exception:
                    pass

            if vigentes:
                self._ctx.add_cookies(vigentes)
                log.info("Sesión de KingDeportes restaurada (%d cookies).", len(vigentes))
                return True
        except Exception as e:
            log.debug("No se pudo restaurar sesión guardada: %s", e)
        return False

    def mantener_sesion_viva(self):
        """Ping ligero en segundo plano para evitar cierre por inactividad y refrescar cookies guardadas."""
        if not self._pagina_viva(self._page):
            return
        try:
            if "kingdeportes.com" in (self._page.url or ""):
                self._page.evaluate(
                    "() => fetch(window.location.href, { method: 'GET', credentials: 'include' }).catch(() => null)"
                )
                self.guardar_sesion()
        except Exception:
            pass

    def _configurar_timeouts(self):
        if not self._ctx:
            return
        try:
            self._ctx.set_default_timeout(15000)
            self._ctx.set_default_navigation_timeout(35000)
        except Exception:
            pass

    def asegurar_navegador(self):
        """Abre Chrome persistente (o se conecta a un Chrome existente por CDP), reabriendo si se cerró."""
        if self._pagina_viva(self._page):
            self._conectar_eventos_pagina(self._page)
            return self._page

        if self._ctx is not None:
            try:
                for p in list(self._ctx.pages):
                    if self._pagina_viva(p):
                        self._page = p
                        self._conectar_eventos_pagina(self._page)
                        return self._page
                nueva = self._ctx.new_page()
                if self._pagina_viva(nueva):
                    self._page = nueva
                    self._conectar_eventos_pagina(self._page)
                    return self._page
            except Exception:
                log.info("La ventana/contexto anterior de Chrome se cerró; reabriendo Chrome...")
                self._reiniciar_navegador()

        from playwright.sync_api import sync_playwright

        if not self._pw:
            self._pw = sync_playwright().start()

        if self.cdp_url:
            self._browser = self._pw.chromium.connect_over_cdp(self.cdp_url)
            self._ctx = self._browser.contexts[0] if self._browser.contexts else self._browser.new_context()
            self._page = self._ctx.pages[0] if self._ctx.pages else self._ctx.new_page()
        else:
            os.makedirs(self.perfil_dir, exist_ok=True)
            try:
                self._ctx = self._pw.chromium.launch_persistent_context(
                    user_data_dir=self.perfil_dir,
                    headless=False,
                    viewport={"width": 1360, "height": 860},
                    args=["--disable-blink-features=AutomationControlled"],
                )
            except Exception as e:
                if "singleton" in str(e).lower() or "lock" in str(e).lower() or "in use" in str(e).lower():
                    log.warning("Perfil de Chrome tenía candado huérfano; limpiando y reintentando...")
                    self._limpiar_candados_perfil()
                    self._ctx = self._pw.chromium.launch_persistent_context(
                        user_data_dir=self.perfil_dir,
                        headless=False,
                        viewport={"width": 1360, "height": 860},
                        args=["--disable-blink-features=AutomationControlled"],
                    )
                else:
                    raise
            self._page = self._ctx.pages[0] if self._ctx.pages else self._ctx.new_page()
            self.restaurar_sesion()

        self._configurar_timeouts()
        self._conectar_eventos_pagina(self._page)
        return self._page

    def _mostrar_hud(self, page, paso: str, titulo: str, detalle: str = "", tono: str = "activo"):
        """Muestra/actualiza un visor flotante visual dentro de KingDeportes para seguir en vivo al bot."""
        colores = {
            "activo": "#10b981",
            "listo": "#10b981",
            "aviso": "#f59e0b",
            "error": "#ef4444",
        }
        color = colores.get(tono, "#10b981")
        script = """
        ([paso, titulo, detalle, color]) => {
          if (!document.body) return;
          let hud = document.getElementById('hq-asistente-hud');
          if (!hud) {
            hud = document.createElement('div');
            hud.id = 'hq-asistente-hud';
            hud.style.cssText = [
              'position:fixed',
              'top:12px',
              'left:50%',
              'transform:translateX(-50%)',
              'z-index:2147483647',
              'pointer-events:none',
              'background:rgba(11,11,11,0.92)',
              'backdrop-filter:blur(8px)',
              'color:#ffffff',
              'border:1px solid rgba(255,255,255,0.16)',
              'border-radius:999px',
              'padding:8px 16px',
              'box-shadow:0 12px 32px rgba(0,0,0,0.35)',
              'display:flex',
              'align-items:center',
              'gap:10px',
              'font-family:-apple-system,BlinkMacSystemFont,Inter,sans-serif',
              'font-size:13px',
              'max-width:90vw',
              'transition:all 0.2s ease'
            ].join(';');
            document.body.appendChild(hud);
          }
          hud.innerHTML = '';
          const dot = document.createElement('span');
          dot.style.cssText = `width:9px;height:9px;border-radius:999px;background:${color};box-shadow:0 0 10px ${color};flex-shrink:0;`;
          const badge = document.createElement('span');
          badge.textContent = `HQ · ${paso}`;
          badge.style.cssText = 'font-size:11px;font-weight:700;letter-spacing:0.04em;color:#a7f3d0;text-transform:uppercase;flex-shrink:0;';
          const txt = document.createElement('span');
          txt.textContent = detalle ? `${titulo} — ${detalle}` : titulo;
          txt.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500;';
          hud.append(dot, badge, txt);
        }
        """
        try:
            page.evaluate(script, [paso, titulo, detalle, color])
        except Exception:
            pass

    def _iluminar_elemento(self, locator):
        """Resalta con halo esmeralda el elemento sobre el que va a actuar el bot."""
        try:
            locator.scroll_into_view_if_needed(timeout=4000)
            locator.evaluate(
                "el => { el.style.outline = '3px solid #10b981'; el.style.outlineOffset = '2px'; el.style.boxShadow = '0 0 18px rgba(16,185,129,0.5)'; }"
            )
            _pausa(0.25, 0.4)
        except Exception:
            pass

    def _asegurar_cuotas_decimales(self, page):
        """Cambia KingDeportes al formato Decimal (2.00) cuando está en #/overview."""
        if self._formato_decimal_ok:
            return True
        try:
            caja = page.locator('div[class*="OddsFormatBoxContainer"]').first
            if not caja.is_visible(timeout=2500):
                return False
            texto = (caja.inner_text(timeout=1500) or "").lower()
            if "decimal" in texto:
                self._formato_decimal_ok = True
                return True
            log.info("Cambiando formato de cuotas a Decimal (2.00) en KingDeportes...")
            caja.locator('div[class*="OddsFormatBoxOptionContainer"]').first.click(force=True, timeout=4000)
            _pausa(0.3, 0.5)
            opcion_dec = page.locator('div[class*="OddsFormatBoxOptionContainer"]').filter(has_text="Decimal").first
            if opcion_dec.is_visible(timeout=2000):
                opcion_dec.click(force=True, timeout=4000)
                _pausa(0.6, 1.0)
                self._formato_decimal_ok = True
                return True
        except Exception as e:
            log.debug("No se pudo cambiar a Decimal ahora: %s", e)
        return False

    def abrir_kingdeportes(self):
        for intento in range(2):
            page = self.asegurar_navegador()
            try:
                url_actual = page.url or ""
                if "kingdeportes.com/altenar" not in url_actual:
                    log.info("Abriendo KingDeportes...")
                    page.goto(URL_DEPORTES, wait_until="domcontentloaded", timeout=35000)
                    _pausa(1.8, 2.8)
                    url_actual = page.url or ""

                if (
                    not self._reintento_sesion_hecho
                    and self._sesion_parece_autenticada(page) is False
                    and self._archivo_sesion_autenticado()
                ):
                    self._reintento_sesion_hecho = True
                    log.info("Sesión cerrada en pantalla pero hay respaldo autenticado; restaurando cookies...")
                    if self.restaurar_sesion(forzar=True):
                        page.goto(URL_DEPORTES, wait_until="domcontentloaded", timeout=35000)
                        _pausa(1.8, 2.5)
                        url_actual = page.url or ""

                if not self._formato_decimal_ok and "#/overview" in url_actual:
                    self._asegurar_cuotas_decimales(page)

                traer_ventana_al_frente_mac()
                try:
                    page.bring_to_front()
                except Exception as e_bring:
                    if _es_error_navegador_cerrado(e_bring):
                        raise
                self.guardar_sesion()
                return page
            except Exception as e:
                if intento == 0 and _es_error_navegador_cerrado(e):
                    log.warning("Chrome o la pestaña estaban cerrados (%s). Reabriendo automáticamente...", e)
                    self._reiniciar_navegador()
                    continue
                raise

    def _limpiar_boleto_previo(self, page):
        """Si hay selecciones viejas en el boleto, intenta pulsar Limpiar todo / Clear all o quitarlas."""
        try:
            if page.locator(SEL_BETSLIP_HEADER).first.is_visible(timeout=800):
                if not page.locator(SEL_BETSLIP_BOX).first.is_visible(timeout=500):
                    page.locator(SEL_BETSLIP_HEADER).first.click(force=True)
                    _pausa(0.35, 0.6)
            btn_clear_cls = page.locator('button[class*="ClearAllButton"]').first
            if btn_clear_cls.is_visible(timeout=400):
                btn_clear_cls.click(force=True)
                _pausa(0.35, 0.6)
                return
            for texto in ("Limpiar todo", "Clear all", "Limpiar", "Clear", "Borrar"):
                btn_clear = page.locator(SEL_BETSLIP_BOX).locator("button", has_text=texto).first
                if btn_clear.is_visible(timeout=350):
                    btn_clear.click(force=True)
                    _pausa(0.35, 0.6)
                    return
            # Respaldo: botones individuales de quitar selección
            quitar = page.locator('button[class*="RemoveSelectionButton"]')
            for _ in range(min(quitar.count(), 6)):
                quitar.first.click(force=True)
                _pausa(0.2, 0.35)
        except Exception:
            pass

    def _esperar_ficha_partido(self, page, evento: str = "", ev_id: str = "") -> bool:
        """
        Confirma que realmente cargó la ficha del partido objetivo (#/event/<id> o #/liveEvent/<id>)
        verificando marcador/breadcrumbs para jamás leer el DOM del partido anterior ni #/overview.
        """
        try:
            sonda = page.evaluate(JS_LEER_CABECERA_PARTIDO)
        except Exception:
            sonda = None

        if isinstance(sonda, dict) and "hash" in sonda:
            inicio = time.monotonic()
            paso = 0
            while time.monotonic() - inicio < 10.0 and paso < 55:
                paso += 1
                try:
                    info = page.evaluate(JS_LEER_CABECERA_PARTIDO)
                except Exception:
                    info = None
                if not isinstance(info, dict):
                    break
                hash_actual = info.get("hash") or ""
                botones = int(info.get("botones") or 0)
                nombres = info.get("nombres") or []
                crumb = info.get("breadcrumb") or ""
                trans = time.monotonic() - inicio

                # Si Altenar redirigió a #/overview (ej. ruta inválida), cortar pronto
                if (trans >= 1.8 or paso >= 8) and not _es_hash_ficha_partido(hash_actual):
                    return False

                if _es_hash_ficha_partido(hash_actual, ev_id=ev_id) and botones > 0:
                    if evento and (nombres or crumb):
                        sc_n = (
                            puntaje_partido(evento, nombres[:2])
                            if len(nombres) >= 2
                            else (puntaje_partido(evento, nombres) if nombres else 0.0)
                        )
                        sc_c = puntaje_partido(evento, [crumb]) if crumb else 0.0
                        if max(sc_n, sc_c) < 0.45:
                            _pausa(0.22, 0.28)
                            continue
                    _pausa(0.45, 0.75)
                    return True
                _pausa(0.22, 0.28)
            return False

        # Respaldo para dobles de test que no implementan JS_LEER_CABECERA_PARTIDO
        try:
            page.wait_for_function(
                "() => { const h = (window.location.hash || '').toLowerCase(); return h.includes('/event/') || h.includes('/liveevent/'); }",
                timeout=8000,
            )
        except Exception:
            if not _es_hash_ficha_partido(page.url or ""):
                return False
        try:
            page.locator(SEL_ODD_BUTTON).first.wait_for(state="visible", timeout=10000)
            _pausa(0.7, 1.1)
            return True
        except Exception:
            return False

    def _abrir_desde_indice_json(self, page, evento: str, ev_ids_intentados: set[str] | None = None) -> bool:
        """Busca en el índice JSON interceptado de Altenar y navega a #/liveEvent/<id> o #/event/<id> sin repetir IDs."""
        intentados = ev_ids_intentados if ev_ids_intentados is not None else set()
        mejor = None
        mejor_score = 0.0
        for ev in list(self._indice_eventos.values()):
            eid = str(ev.get("id") or "")
            if not eid or eid in intentados:
                continue
            cand = [ev.get("nombre", "")]
            sc = puntaje_partido(evento, cand)
            if ev.get("equipos"):
                sc = max(sc, puntaje_partido(evento, ev["equipos"]))
            if sc > mejor_score:
                mejor_score = sc
                mejor = ev
        if not mejor or mejor_score < 0.58:
            return False

        ev_id = str(mejor["id"])
        intentados.add(ev_id)
        sport_id = mejor.get("sportId") or 66
        cat_id = mejor.get("catId")
        champ_id = mejor.get("champId")

        if mejor.get("en_vivo"):
            rutas_cand = [f"#/liveEvent/{ev_id}", f"#/event/{ev_id}"]
            if cat_id and champ_id:
                rutas_cand.append(f"#/sport/{sport_id}/category/{cat_id}/championship/{champ_id}/liveEvent/{ev_id}")
        else:
            rutas_cand = [f"#/event/{ev_id}", f"#/liveEvent/{ev_id}"]
            if cat_id and champ_id:
                rutas_cand.append(f"#/sport/{sport_id}/category/{cat_id}/championship/{champ_id}/event/{ev_id}")

        for hash_url in rutas_cand:
            log.info(
                "Partido hallado en índice Altenar (%s, %.0f%%). Abriendo %s...",
                mejor.get("nombre"), mejor_score * 100, hash_url,
            )
            page.goto(f"{URL_BASE_ALTENAR}{hash_url}", wait_until="domcontentloaded", timeout=30000)
            if self._esperar_ficha_partido(page, evento=evento, ev_id=ev_id):
                return True
        return False

    def _asegurar_deporte_en_live(self, page, deporte: str, evento: str) -> bool:
        """En #/live pulsa la pestaña del deporte (Fútbol, Baloncesto, Tenis, etc.)."""
        objetivos = deporte_tab_live(deporte, "", evento)
        script = """
        (objetivos) => {
          const norm = s => (s || '').normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/\\s+/g, ' ').trim();
          const tabs = Array.from(document.querySelectorAll('button[class*="LiveSportTab"]'));
          for (const obj of objetivos) {
            for (const el of tabs) {
              const txt = norm(el.innerText);
              const limpio = txt.replace(/[0-9()]+/g, ' ').replace(/\\s+/g, ' ').trim();
              if (limpio === obj || txt === obj) {
                el.click();
                return txt;
              }
            }
          }
          return null;
        }
        """
        try:
            elegida = page.evaluate(script, objetivos)
            if elegida:
                log.info("Pestaña en #/live activada: '%s'", elegida)
                _pausa(1.0, 1.5)
                return True
        except Exception:
            pass
        return False

    def _seleccion_rapida_en_tarjeta(self, page, evento: str, objetivo: dict, tarjeta: dict) -> dict | None:
        """Para apuestas 1x2 en #/live o #/coupon/66/1, pulsa la cuota directo en la fila sin abrir la ficha."""
        pick = elegir_boton_rapido_lista(objetivo, tarjeta)
        if not pick:
            return None
        attr = pick["attr"]
        try:
            btn = page.locator(f'button[data-hq-card-odd="{attr}"]').first
            if not btn.count():
                return None
            antes = self._contar_selecciones_boleto(page)
            self._iluminar_elemento(btn)
            btn.click(timeout=5000)
            _pausa(0.6, 0.9)

            despues = self._contar_selecciones_boleto(page)
            if antes >= 0 and despues <= antes:
                page.evaluate(
                    "(attrVal) => { const b = document.querySelector(`button[data-hq-card-odd=\"${attrVal}\"]`); if (b) b.click(); }",
                    attr,
                )
                _pausa(0.6, 0.9)
                despues = self._contar_selecciones_boleto(page)

            if antes >= 0 and despues <= antes:
                return None

            # Si el cupón está expandido, validar que corresponde al partido y capturar cuota exacta
            try:
                sels_dom = page.locator(SEL_BETSLIP_SELECTION)
                total_dom = sels_dom.count()
                if total_dom > 0:
                    coincidio = None
                    for k in range(min(total_dom, 10)):
                        card_slip = sels_dom.nth(k)
                        ev_slip = card_slip.locator('div[class*="EventName"]').first.inner_text(timeout=400)
                        if ev_slip and puntaje_partido(evento, [ev_slip]) >= 0.45:
                            coincidio = card_slip
                    if coincidio is None:
                        log.warning("La selección rápida no correspondió a '%s' en CUPÓN.", evento)
                        if total_dom == 1:
                            self._limpiar_boleto_previo(page)
                        return None
                    odd_slip = coincidio.locator('div[class*="OddValue"]').first.inner_text(timeout=400)
                    if parsear_cuota_decimal(odd_slip) is not None:
                        pick["cuota"] = odd_slip.strip()
            except Exception:
                pass
            return pick
        except Exception:
            return None

    def _pulsar_ver_todos(self, page) -> bool:
        for txt_ver in ("View all events", "Ver todos los eventos", "Ver todos", "Show more", "Mostrar más"):
            try:
                btn_all = page.locator("button", has_text=txt_ver).first
                if btn_all.is_visible(timeout=500):
                    btn_all.click(force=True)
                    _pausa(1.1, 1.4)
                    return True
            except Exception:
                continue
        return False

    def _abrir_tarjeta_en_dom(self, page, evento: str, objetivo: dict | None = None) -> bool:
        """Escanea EventBoxContainer visibles; intenta 1 clic rápido en 1x2 o abre la ficha del partido."""
        try:
            tarjetas = page.evaluate(JS_LEER_TARJETAS_EVENTOS) or []
        except Exception:
            tarjetas = []

        mejor_tarjeta = None
        mejor_score = 0.0
        for t in tarjetas:
            sc = puntaje_partido(evento, t.get("equipos") or [])
            if sc > mejor_score:
                mejor_score = sc
                mejor_tarjeta = t

        if not mejor_tarjeta or mejor_score < 0.50:
            return False

        mejor_idx = int(mejor_tarjeta.get("idx", -1))
        if objetivo and objetivo.get("tipo") == "1x2" and objetivo.get("periodo", "full") == "full":
            pick = self._seleccion_rapida_en_tarjeta(page, evento, objetivo, mejor_tarjeta)
            if pick:
                self._seleccion_rapida_lista = pick
                log.info("Selección rápida 1x2 en lista: %s @ %s", pick.get("etiqueta"), pick.get("cuota"))
                return True

        log.info("Partido encontrado en vista (coincidencia %.0f%%). Abriendo ficha...", mejor_score * 100)
        fila = page.locator(f'div[data-hq-ev-id="{mejor_idx}"]').first
        if not fila.count():
            fila = page.locator(SEL_EVENTO).nth(mejor_idx)
        self._iluminar_elemento(fila)
        try:
            eq_loc = fila.locator(SEL_EQUIPO).first
            if eq_loc.count():
                eq_loc.click(timeout=5000)
            else:
                fila.click(timeout=5000)
        except Exception:
            try:
                fila.click(timeout=5000)
            except Exception:
                pass

        if self._esperar_ficha_partido(page, evento=evento):
            return True

        # Respaldo si el widget flotante de chat o cabecera tapó el clic normal
        try:
            page.evaluate(
                """(idx) => {
                  const card = document.querySelector(`div[data-hq-ev-id="${idx}"]`);
                  if (!card) return;
                  const target = card.querySelector('[class*="CompetitorName"]') || card;
                  target.click();
                }""",
                mejor_idx,
            )
            if self._esperar_ficha_partido(page, evento=evento):
                return True
        except Exception:
            pass
        return False

    def _escanear_eventos_en_vista(
        self,
        page,
        evento: str,
        objetivo: dict | None = None,
        ev_ids_intentados: set[str] | None = None,
    ) -> bool:
        """Escanea índice JSON y tarjetas EventBoxContainer visibles (expandiendo 'View all events' y haciendo scroll)."""
        ver_todos_pulsado = False
        for paso_scroll in range(4):
            if self._abrir_desde_indice_json(page, evento, ev_ids_intentados=ev_ids_intentados):
                return True

            if self._abrir_tarjeta_en_dom(page, evento, objetivo=objetivo):
                return True

            if paso_scroll == 0 and not ver_todos_pulsado:
                ver_todos_pulsado = True
                if self._pulsar_ver_todos(page):
                    if self._abrir_desde_indice_json(page, evento, ev_ids_intentados=ev_ids_intentados):
                        return True
                    if self._abrir_tarjeta_en_dom(page, evento, objetivo=objetivo):
                        return True

            try:
                page.evaluate("() => window.scrollBy(0, 900)")
                _pausa(0.7, 1.1)
            except Exception:
                break
        return False

    def _buscar_y_abrir_partido(self, page, evento: str, deporte: str = "", seleccion: str = "") -> bool:
        """
        Encuentra el partido en KingDeportes (Altenar): si ya está abierto lo reutiliza; si es 1x2 en
        #/live o #/coupon/66/1 puede seleccionarlo directo en la fila, o abrir /liveEvent/ y /event/.
        """
        self._seleccion_rapida_lista = None
        ev_ids_intentados: set[str] = set()
        objetivo = interpretar_seleccion(seleccion, evento) if seleccion else None

        # 0. ¿Ya estamos sobre la ficha correcta de este partido?
        try:
            cab = page.evaluate(JS_LEER_CABECERA_PARTIDO)
            if isinstance(cab, dict) and _es_hash_ficha_partido(cab.get("hash") or "") and int(cab.get("botones") or 0) > 0:
                nombres = cab.get("nombres") or []
                crumb = cab.get("breadcrumb") or ""
                sc_n = puntaje_partido(evento, nombres[:2]) if len(nombres) >= 2 else (puntaje_partido(evento, nombres) if nombres else 0.0)
                sc_c = puntaje_partido(evento, [crumb]) if crumb else 0.0
                if max(sc_n, sc_c) >= 0.55:
                    log.info("El partido '%s' ya estaba abierto en KingDeportes.", evento)
                    return True
        except Exception:
            pass

        if self._abrir_desde_indice_json(page, evento, ev_ids_intentados=ev_ids_intentados):
            return True

        if not self._formato_decimal_ok:
            try:
                if "#/overview" not in (page.url or ""):
                    page.goto(URL_OVERVIEW, wait_until="domcontentloaded", timeout=30000)
                    _pausa(1.8, 2.5)
                self._asegurar_cuotas_decimales(page)
            except Exception:
                pass

        rutas = detectar_deporte_url(deporte, seleccion, evento)
        for ruta_hash in rutas:
            url_obj = f"{URL_BASE_ALTENAR}{ruta_hash}"
            log.info("Explorando %s para encontrar '%s'...", ruta_hash, evento)
            try:
                page.goto(url_obj, wait_until="domcontentloaded", timeout=30000)
                _pausa(1.8, 2.5)
            except Exception:
                continue

            if ruta_hash == "#/live":
                self._asegurar_deporte_en_live(page, deporte, evento)

            if self._escanear_eventos_en_vista(page, evento, objetivo=objetivo, ev_ids_intentados=ev_ids_intentados):
                return True

            # Si estamos en #/sport/<id>, probar atajos Today/Now&Next/Tomorrow
            if "#/sport/" in ruta_hash:
                for atajo in ("Today matches", "Partidos de hoy", "Now&Next", "Tomorrow matches", "Partidos de mañana"):
                    try:
                        el = page.locator("main").get_by_text(atajo, exact=False).first
                        if el.is_visible(timeout=700):
                            el.click(force=True)
                            _pausa(1.6, 2.2)
                            if self._escanear_eventos_en_vista(page, evento, objetivo=objetivo, ev_ids_intentados=ev_ids_intentados):
                                return True
                    except Exception:
                        continue

        return False

    def _leer_opciones_mercado(self, page) -> list[dict]:
        """Extrae opciones válidas dentro de EventDetailsMarketBoxContainer (excluyendo BoostedOdds)."""
        return page.evaluate(JS_LEER_OPCIONES_MERCADO) or []

    def _expandir_mercados_compatibles(self, page, objetivo: dict) -> bool:
        """
        Expande mercados plegados (0 botones) y cambia Total/Handicap de slider a todas las líneas
        pulsando el 2.º icono de EventDetailsMarketHeaderTabsContainer.
        """
        tipo = objetivo.get("tipo", "")
        expandir_lineas = tipo in ("total", "handicap")
        script = """
        ([expandirLineas, palabrasClave]) => {
          const norm = s => (s || '').normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().trim();
          const boxes = Array.from(document.querySelectorAll('div[class*="EventDetailsMarketBoxContainer"]'));
          let tocados = 0;

          for (const box of boxes) {
            const nameEl =
              box.querySelector('[class^="EventDetailsMarketName-"], [class*=" EventDetailsMarketName-"]') ||
              box.querySelector('[class*="EventDetailsMarketName"]');
            const headerEl = box.querySelector('[class*="EventDetailsMarketHeader"], [class*="MarketHeader"]');
            const titulo = norm(nameEl ? nameEl.innerText : (headerEl ? headerEl.innerText : ''));
            if (!titulo) continue;
            const relevante = palabrasClave.length === 0 || palabrasClave.some(k => titulo.includes(k));
            if (!relevante) continue;

            const btns = box.querySelectorAll('button[class*="OddBoxButton"]:not([class*="BoostedOddBoxButton"])');
            if (btns.length === 0 && headerEl) {
              headerEl.click();
              tocados++;
            }

            if (expandirLineas) {
              const headerTabs = box.querySelectorAll('[class*="EventDetailsMarketHeaderTabsContainer"] [class*="EventDetailsMarketHeaderTab-"]');
              if (headerTabs.length >= 2) {
                headerTabs[1].click();
                tocados++;
              }
            }
          }
          return tocados;
        }
        """
        palabras = []
        if tipo == "total":
            sub = objetivo.get("subtipo")
            if sub == "corners":
                palabras = ["corner", "esquina"]
            elif sub == "cards":
                palabras = ["card", "booking", "tarjeta"]
            elif sub == "shots":
                palabras = ["shot", "remate", "tiro"]
            else:
                palabras = ["total", "goal", "gol", "point", "punto", "run", "carrera", "game", "juego", "over"]
        elif tipo == "handicap":
            palabras = ["handicap", "spread", "run line"]
        else:
            palabras = [normalizar(m)[:10] for m in (objetivo.get("mercados") or []) if m]

        try:
            tocados = page.evaluate(script, [expandir_lineas, palabras])
            if tocados:
                log.info("Expandidos %d mercado(s)/líneas en Altenar.", tocados)
                _pausa(0.8, 1.3)
                return True
        except Exception:
            pass
        return False

    def _cambiar_pestana_mercado(self, page, nombres_pestana: list[str]) -> bool:
        """Pulsa una pestaña de categoría en la ficha del partido (Corners, Tiros esquina, 1ª mitad, Todas, etc.)."""
        objetivos = [normalizar(x) for x in nombres_pestana if x]
        if not objetivos:
            return False
        script = """
        (objetivos) => {
          const norm = s => (s || '').normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().trim();
          const tabs = Array.from(document.querySelectorAll(
            'button[class*="EventDetailsTabContainer"], [class*="EventDetailsTabsContainer"] button, [class*="EventDetailsTabContainer"]'
          ));
          for (const obj of objetivos) {
            for (const el of tabs) {
              const t = norm(el.innerText);
              if (!t || t.length > 32) continue;
              if (t === obj || t.includes(obj)) {
                el.click();
                return t;
              }
            }
          }
          return null;
        }
        """
        try:
            elegida = page.evaluate(script, objetivos)
            if elegida:
                log.info("Cambiada pestaña de mercados a '%s'", elegida)
                _pausa(1.0, 1.5)
                return True
        except Exception:
            pass
        return False

    def _contar_selecciones_boleto(self, page) -> int:
        try:
            n = page.evaluate(JS_CONTAR_SELECCIONES_BOLETO)
            if not isinstance(n, bool) and isinstance(n, (int, float)):
                return int(n)
        except Exception:
            pass
        try:
            return int(page.locator(SEL_BETSLIP_SELECTION).count())
        except Exception:
            return -1

    def _seleccionar_en_partido_abierto(self, page, evento: str, seleccion: str) -> dict | None:
        """Busca y pulsa la cuota en el partido ya abierto; verifica que entró al cupón y guarda diagnóstico si falla."""
        if self._seleccion_rapida_lista is not None:
            pick = self._seleccion_rapida_lista
            self._seleccion_rapida_lista = None
            log.info(
                "Usando selección rápida ya añadida al cupón: [%s] %s @ %s",
                pick.get("mercado"), pick.get("etiqueta"), pick.get("cuota"),
            )
            return pick

        objetivo = interpretar_seleccion(seleccion, evento)
        opciones = self._leer_opciones_mercado(page)
        elegida = elegir_opcion_mercado(objetivo, opciones)

        if not elegida:
            if self._expandir_mercados_compatibles(page, objetivo):
                opciones = self._leer_opciones_mercado(page)
                elegida = elegir_opcion_mercado(objetivo, opciones)

        if not elegida and objetivo.get("pestanas"):
            for pestana in objetivo["pestanas"]:
                if self._cambiar_pestana_mercado(page, [pestana]):
                    opciones = self._leer_opciones_mercado(page)
                    elegida = elegir_opcion_mercado(objetivo, opciones)
                    if not elegida and self._expandir_mercados_compatibles(page, objetivo):
                        opciones = self._leer_opciones_mercado(page)
                        elegida = elegir_opcion_mercado(objetivo, opciones)
                    if elegida:
                        break

        if not elegida:
            mercados_vistos = list(dict.fromkeys(o["mercado"] for o in opciones if o.get("mercado")))[:12]
            partido_abierto = ""
            try:
                cab = page.evaluate(JS_LEER_CABECERA_PARTIDO)
                if isinstance(cab, dict):
                    partido_abierto = " vs ".join((cab.get("nombres") or [])[:2]) or cab.get("breadcrumb") or ""
            except Exception:
                pass
            self._ultimo_diagnostico = {
                "partido_abierto": partido_abierto,
                "mercados": mercados_vistos,
            }
            log.warning(
                "No encontré '%s' (tipo=%s, partido_abierto='%s'). Mercados visibles: %s",
                seleccion, objetivo.get("tipo"), partido_abierto, mercados_vistos,
            )
            return None

        log.info(
            "Cuota encontrada: [%s] %s @ %s",
            elegida.get("mercado"), elegida.get("etiqueta"), elegida.get("cuota"),
        )
        antes = self._contar_selecciones_boleto(page)
        btn = page.locator(f'button[data-hq-odd-id="{elegida["uid"]}"]').first
        if not btn.count():
            btn = page.locator(SEL_ODD_BUTTON).nth(elegida["indice"])
        self._iluminar_elemento(btn)
        btn.click(timeout=8000)
        _pausa(0.6, 0.9)

        if antes >= 0:
            despues = self._contar_selecciones_boleto(page)
            if despues <= antes:
                try:
                    page.evaluate(
                        "(uid) => { const b = document.querySelector(`button[data-hq-odd-id=\"${uid}\"]`); if (b) b.click(); }",
                        elegida["uid"],
                    )
                    _pausa(0.6, 0.9)
                except Exception:
                    pass
        return elegida

    def _leer_cuota_boleto(self, page, num_patas: int, agregadas: list[dict]) -> str | None:
        """Lee la cuota en vivo del boleto como respaldo y calcula cuota total en combinadas."""
        if num_patas == 1:
            try:
                val_txt = page.locator(f'{SEL_BETSLIP_SELECTION} div[class*="OddValue"]').first.inner_text(timeout=800)
                dec = parsear_cuota_decimal(val_txt)
                if dec is not None:
                    return f"{dec:.2f}"
            except Exception:
                pass
            return None

        cuotas = [parsear_cuota_decimal(a.get("cuota")) for a in agregadas]
        if cuotas and all(c is not None and c > 1.0 for c in cuotas):
            prod = 1.0
            for c in cuotas:
                prod *= float(c)
            return f"{prod:.2f}"
        return None

    def preparar_boleto(
        self,
        evento: str,
        seleccion: str,
        monto: float,
        deporte: str = "",
        cuota_esperada: float | None = None,
        progreso_cb=None,
    ) -> dict:
        """
        Prepara el boleto completo en KingDeportes (simple o combinada) y se detiene antes de confirmar.
        Devuelve {"ok": bool, "cuota_encontrada": str|None, "mensaje": str}.
        """
        self._ultimo_diagnostico = {}
        self._seleccion_rapida_lista = None

        def reportar(paso: str, titulo: str, detalle: str = "", tono: str = "activo", page_ref=None):
            if page_ref is not None:
                self._mostrar_hud(page_ref, paso, titulo, detalle, tono=tono)
            if callable(progreso_cb):
                try:
                    progreso_cb(f"[{paso}] {titulo}{f' · {detalle}' if detalle else ''}")
                except Exception:
                    pass

        reportar("1/4", "Abriendo KingDeportes", "Activando ventana y sesión")
        page = self.abrir_kingdeportes()
        self._mostrar_hud(page, "1/4", "KingDeportes listo", "Limpiando boleto anterior")
        self._limpiar_boleto_previo(page)

        patas = dividir_combinada(evento, seleccion)
        agregadas = []
        fallidas = []

        for idx, pata in enumerate(patas, start=1):
            self._seleccion_rapida_lista = None
            ev_p = pata["evento"]
            sel_p = pata["seleccion"]
            etiqueta_pata = f" ({idx}/{len(patas)})" if len(patas) > 1 else ""
            reportar("2/4", f"Buscando partido{etiqueta_pata}", ev_p, page_ref=page)

            try:
                abierto = self._buscar_y_abrir_partido(page, ev_p, deporte=deporte, seleccion=sel_p)
            except TypeError:
                abierto = self._buscar_y_abrir_partido(page, ev_p, deporte=deporte)

            if not abierto:
                fallidas.append(f"no encontré el partido '{ev_p}'")
                continue

            reportar("3/4", f"Buscando cuota{etiqueta_pata}", sel_p, page_ref=page)
            elegida = self._seleccionar_en_partido_abierto(page, ev_p, sel_p)
            if not elegida:
                fallidas.append(f"no encontré '{sel_p}' en '{ev_p}'")
                continue
            agregadas.append(elegida)

        if not agregadas:
            diag = ""
            if self._ultimo_diagnostico:
                partes_d = []
                if self._ultimo_diagnostico.get("partido_abierto"):
                    partes_d.append(f"partido abierto: {self._ultimo_diagnostico['partido_abierto']}")
                if self._ultimo_diagnostico.get("mercados"):
                    partes_d.append(f"mercados vistos: {', '.join(self._ultimo_diagnostico['mercados'][:6])}")
                if partes_d:
                    diag = f" [{' | '.join(partes_d)}]"
            msg_err = f"No pude preparar la jugada ({'; '.join(fallidas)}){diag}. Selecciónala en tu Chrome."
            self._mostrar_hud(page, "Error", "No se pudo encontrar la jugada", "; ".join(fallidas), tono="error")
            return {
                "ok": False,
                "cuota_encontrada": None,
                "mensaje": msg_err,
            }

        reportar("4/4", "Rellenando monto en el boleto", f"${monto}", page_ref=page)

        # Expandir betslip si está plegado
        try:
            if not page.locator(SEL_BETSLIP_BOX).first.is_visible(timeout=1500):
                if page.locator(SEL_BETSLIP_HEADER).first.is_visible(timeout=1500):
                    page.locator(SEL_BETSLIP_HEADER).first.click(force=True)
                    _pausa(0.4, 0.8)
        except Exception:
            pass

        # Asegurar pestaña Individual/Single o Múltiple/Multiple según el número de selecciones
        tabs_objetivo = ("Individual", "Single", "Simple") if len(agregadas) == 1 else ("Múltiple", "Multiple", "Combinada")
        for tab_txt in tabs_objetivo:
            try:
                t = page.locator('button[class*="BetSlipTab"]', has_text=tab_txt).first
                if t.is_visible(timeout=600):
                    t.click(force=True)
                    _pausa(0.3, 0.5)
                    break
            except Exception:
                pass

        # Rellenar el monto en el boleto y comprobar que quedó escrito
        stake_input = page.locator(SEL_STAKE_INPUT).first
        stake_input.wait_for(state="visible", timeout=10000)
        self._iluminar_elemento(stake_input)
        stake_input.click()
        _pausa(0.2, 0.35)
        stake_input.fill("")
        monto_txt = str(int(monto)) if float(monto).is_integer() else f"{float(monto):.2f}"
        stake_input.type(monto_txt, delay=random.randint(55, 95))
        _pausa(0.5, 0.8)
        try:
            if hasattr(stake_input, "input_value"):
                val_actual = (stake_input.input_value(timeout=800) or "").strip().replace(",", ".")
                try:
                    coincide = bool(val_actual) and abs(float(val_actual) - float(monto)) < 1e-4
                except ValueError:
                    coincide = False
                if not coincide:
                    stake_input.fill(monto_txt)
                    stake_input.dispatch_event("input")
                    _pausa(0.3, 0.5)
        except Exception:
            pass

        # Detectar aviso de apuesta mínima ($0.50 en KingDeportes)
        aviso_minimo = ""
        try:
            txt_betslip = (page.locator(SEL_BETSLIP_BOX).first.inner_text(timeout=800) or "").lower()
            if (
                "apuesta mínima" in txt_betslip
                or "apuesta minima" in txt_betslip
                or "min total stake" in txt_betslip
                or (float(monto) < 0.50 and "0.50" in txt_betslip)
            ):
                aviso_minimo = " ⚠️ Nota: KingDeportes pide apuesta mínima de $0.50."
        except Exception:
            pass

        # Revisar estado del botón final (SIN HACER CLIC NUNCA — A001) y resaltarlo visualmente
        texto_boton = ""
        try:
            btn_final = page.locator(SEL_PLACE_BET).first
            if btn_final.is_visible(timeout=1500):
                texto_boton = (btn_final.inner_text() or "").strip()
                btn_final.evaluate(
                    "el => { el.style.outline = '3px solid #10b981'; el.style.outlineOffset = '3px'; el.style.boxShadow = '0 0 24px rgba(16,185,129,0.6)'; }"
                )
        except Exception:
            pass

        traer_ventana_al_frente_mac()
        try:
            page.bring_to_front()
        except Exception:
            pass
        self.guardar_sesion()

        cuota_boleto = self._leer_cuota_boleto(page, len(agregadas), agregadas)
        cuota_raw = cuota_boleto or (agregadas[0].get("cuota") if len(agregadas) == 1 else f"{len(agregadas)} selecciones")
        cuota_dec = parsear_cuota_decimal(cuota_raw)
        cuota_retorno = f"{cuota_dec:.2f}" if cuota_dec is not None else cuota_raw

        alerta_bajada = ""
        tono_hud = "listo"
        if cuota_esperada is not None and cuota_dec is not None and len(agregadas) == 1:
            esp = float(cuota_esperada)
            if esp > 1.0 and cuota_dec < esp - 0.02:
                alerta_bajada = f" ⚠️ Ojo: la cuota bajó de @{esp:.2f} a @{cuota_dec:.2f}."
                tono_hud = "aviso"

        necesita_login = any(k in texto_boton.lower() for k in ("sign in", "inicia", "iniciar", "login", "entrar", "acceder"))
        resumen_sel = ", ".join(a["etiqueta"] for a in agregadas)
        aviso_parcial = f" (Faltó agregar: {'; '.join(fallidas)})." if fallidas else ""

        if necesita_login:
            msg = (
                f"Boleto preparado ({resumen_sel} · ${monto_txt}).{alerta_bajada}{aviso_minimo}{aviso_parcial} "
                "Inicia sesión en tu ventana de KingDeportes y pulsa Realizar apuesta."
            )
            self._mostrar_hud(page, "4/4", "Inicia sesión para apostar", f"{resumen_sel} · ${monto_txt}", tono="aviso")
        else:
            msg = (
                f"Boleto listo en tu Chrome ({resumen_sel}"
                f"{f' @ {cuota_retorno}' if cuota_retorno else ''} · ${monto_txt}).{alerta_bajada}{aviso_minimo}{aviso_parcial} "
                "Revisa y pulsa Realizar apuesta para confirmar."
            )
            self._mostrar_hud(
                page,
                "4/4",
                "¡Boleto listo!" + (" Cuota bajó" if alerta_bajada else ""),
                f"{resumen_sel}{f' @ {cuota_retorno}' if cuota_retorno else ''} · ${monto_txt}",
                tono=tono_hud,
            )

        return {"ok": True, "cuota_encontrada": cuota_retorno, "mensaje": msg}

    def cerrar(self):
        try:
            if self._ctx and not self.cdp_url:
                self._ctx.close()
        except Exception:
            pass
        try:
            if self._pw:
                self._pw.stop()
        except Exception:
            pass
