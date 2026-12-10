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
    detectar_deporte_url,
    dividir_combinada,
    elegir_opcion_mercado,
    interpretar_seleccion,
    normalizar,
    parsear_cuota_decimal,
    puntaje_partido,
)

log = logging.getLogger("asistente_boleto")

URL_BASE_ALTENAR = "https://kingdeportes.com/altenar"
URL_DEPORTES = "https://kingdeportes.com/altenar#/sport/66"
URL_OVERVIEW = "https://kingdeportes.com/altenar#/overview"

SEL_EVENTO = 'div[class*="EventBoxContainer"]'
SEL_EQUIPO = 'div[class*="CompetitorName"]'
SEL_MARKET_BOX = 'div[class*="EventDetailsMarketBoxContainer"]'
SEL_MARKET_HEADER = '[class*="EventDetailsMarketHeader"], [class*="MarketHeader"]'
SEL_ODD_BUTTON = 'div[class*="EventDetailsMarketBoxContainer"] button[class*="OddBoxButton"]:not([class*="BoostedOddBoxButton"])'
SEL_BETSLIP_HEADER = 'div[class*="BetSlipHeaderContainer"]'
SEL_BETSLIP_BOX = 'div[class*="BetSlipContainer"]'
SEL_STAKE_INPUT = 'div[class*="BetSlipContainer"] input[class*="StakeInput"]'
SEL_PLACE_BET = 'div[class*="BetSlipButtonsContainer"] button[class*="PlaceBetButton"]'

JS_LEER_OPCIONES_MERCADO = """
() => {
  const out = [];
  const boxes = Array.from(document.querySelectorAll('div[class*="EventDetailsMarketBoxContainer"]'));
  let uid = 0;

  for (const box of boxes) {
    const nameEl = box.querySelector('[class*="EventDetailsMarketName"]');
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


def _extraer_eventos_json(nodo, vistos: dict, fallback_sport: int | None = None, en_events: bool = False):
    """Recorre respuestas JSON de Altenar y extrae eventos con id/nombre/sportId/catId/champId."""
    if isinstance(nodo, list):
        for item in nodo:
            _extraer_eventos_json(item, vistos, fallback_sport, en_events=en_events)
        return
    if not isinstance(nodo, dict):
        return

    ev_id = nodo.get("id") or nodo.get("eventId")
    nombre = nodo.get("name") or nodo.get("eventName")
    sport_id = nodo.get("sportId") or fallback_sport
    cat_id = nodo.get("categoryId") or nodo.get("catId")
    champ_id = nodo.get("champId") or nodo.get("championshipId")

    if not nombre and isinstance(nodo.get("competitors"), list) and len(nodo["competitors"]) >= 2:
        nombres_eq = [str(c.get("name") or "").strip() for c in nodo["competitors"] if isinstance(c, dict)]
        nombres_eq = [n for n in nombres_eq if n]
        if len(nombres_eq) >= 2:
            nombre = f"{nombres_eq[0]} vs {nombres_eq[1]}"

    nombre_low = str(nombre or "").lower()
    parece_partido = bool(
        ev_id
        and nombre
        and sport_id
        and (
            en_events
            or isinstance(nodo.get("competitors"), list)
            or isinstance(nodo.get("competitorIds"), list)
            or " vs " in nombre_low
            or " vs. " in nombre_low
            or " - " in nombre_low
        )
    )
    if parece_partido:
        vistos[str(ev_id)] = {
            "id": str(ev_id),
            "nombre": str(nombre),
            "sportId": int(sport_id) if str(sport_id).isdigit() else sport_id,
            "catId": cat_id,
            "champId": champ_id,
        }

    for k, v in nodo.items():
        if isinstance(v, (dict, list)):
            es_lista_ev = str(k).lower() in ("events", "items")
            _extraer_eventos_json(v, vistos, sport_id if es_lista_ev else fallback_sport, en_events=es_lista_ev)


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

    def guardar_sesion(self) -> bool:
        """Guarda cookies de KingDeportes/Altenar (convirtiendo cookies de sesión a persistentes de 7 días)."""
        if not self._ctx:
            return False
        try:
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
            os.makedirs(os.path.dirname(self.sesion_archivo), exist_ok=True)
            with open(self.sesion_archivo, "w", encoding="utf-8") as f:
                json.dump({"cookies": filtradas, "guardado_en": int(time.time())}, f)
            return True
        except Exception:
            return False

    def restaurar_sesion(self) -> bool:
        """Restaura cookies guardadas de KingDeportes si existen en datos/sesion_kingdeportes.json."""
        if not self._ctx or not os.path.isfile(self.sesion_archivo):
            return False
        try:
            with open(self.sesion_archivo, encoding="utf-8") as f:
                data = json.load(f)
            cookies = data.get("cookies") or []
            ahora = time.time()
            vigentes = [c for c in cookies if not c.get("expires") or c["expires"] == -1 or c["expires"] > ahora]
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
                elif not self._formato_decimal_ok and "#/overview" in url_actual:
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
        """Si hay selecciones viejas en el boleto, intenta pulsar Clear all / Limpiar o quitarlas."""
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
            for texto in ("Clear all", "Clear", "Limpiar", "Borrar"):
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

    def _esperar_ficha_partido(self, page) -> bool:
        """Confirma que realmente cargó la página de mercados de un partido (#/event/...)."""
        try:
            page.wait_for_function("() => window.location.hash.includes('/event/')", timeout=8000)
        except Exception:
            if "/event/" not in (page.url or ""):
                return False
        try:
            page.locator(SEL_ODD_BUTTON).first.wait_for(state="visible", timeout=10000)
            _pausa(0.7, 1.1)
            return True
        except Exception:
            return False

    def _abrir_desde_indice_json(self, page, evento: str) -> bool:
        """Busca en el índice JSON interceptado de Altenar y navega directo a #/.../event/<id>."""
        mejor = None
        mejor_score = 0.0
        for ev in list(self._indice_eventos.values()):
            sc = puntaje_partido(evento, [ev.get("nombre", "")])
            if sc > mejor_score:
                mejor_score = sc
                mejor = ev
        if not mejor or mejor_score < 0.58:
            return False

        ev_id = mejor["id"]
        sport_id = mejor.get("sportId") or 66
        cat_id = mejor.get("catId")
        champ_id = mejor.get("champId")
        if cat_id and champ_id:
            hash_url = f"#/sport/{sport_id}/category/{cat_id}/championship/{champ_id}/event/{ev_id}"
        else:
            hash_url = f"#/sport/{sport_id}/event/{ev_id}"
        log.info("Partido hallado en índice Altenar (%s, %.0f%%). Abriendo directo...", mejor.get("nombre"), mejor_score * 100)
        page.goto(f"{URL_BASE_ALTENAR}{hash_url}", wait_until="domcontentloaded", timeout=30000)
        return self._esperar_ficha_partido(page)

    def _escanear_eventos_en_vista(self, page, evento: str) -> bool:
        """Escanea los EventBoxContainer visibles (con scroll y 'View all events') y abre el partido."""
        for paso_scroll in range(4):
            # 1. Revisar índice JSON por si la navegación a esta vista descargó el partido
            if self._abrir_desde_indice_json(page, evento):
                return True

            # 2. Revisar botones/enlaces visibles en pantalla
            filas = page.locator(SEL_EVENTO)
            total = min(filas.count(), 120)
            mejor_idx = -1
            mejor_score = 0.0
            for i in range(total):
                try:
                    equipos = filas.nth(i).locator(SEL_EQUIPO).all_inner_texts()
                    if not equipos:
                        texto = filas.nth(i).inner_text(timeout=400)
                        equipos = [texto]
                    sc = puntaje_partido(evento, equipos)
                    if sc > mejor_score:
                        mejor_score = sc
                        mejor_idx = i
                except Exception:
                    continue

            if mejor_idx >= 0 and mejor_score >= 0.50:
                log.info("Partido encontrado en vista (coincidencia %.0f%%). Abriendo ficha...", mejor_score * 100)
                fila = filas.nth(mejor_idx)
                self._iluminar_elemento(fila)
                try:
                    fila.locator(SEL_EQUIPO).first.click(timeout=5000)
                except Exception:
                    fila.click(timeout=5000)
                if self._esperar_ficha_partido(page):
                    return True

            # Si hay botón "View all events" / "Ver todos", pulsarlo en el primer intento
            if paso_scroll == 0:
                for txt_ver in ("View all events", "Ver todos", "Show more", "Mostrar más"):
                    try:
                        btn_all = page.locator("button", has_text=txt_ver).first
                        if btn_all.is_visible(timeout=500):
                            btn_all.click(force=True)
                            _pausa(1.0, 1.5)
                            break
                    except Exception:
                        pass

            try:
                page.evaluate("() => window.scrollBy(0, 900)")
                _pausa(0.7, 1.1)
            except Exception:
                break
        return False

    def _buscar_y_abrir_partido(self, page, evento: str, deporte: str = "") -> bool:
        """
        Encuentra y abre la ficha del partido en KingDeportes (Altenar).
        Nota verificada: en este skin, SearchInput solo busca ligas/campeonatos, no equipos.
        Por eso usamos: (1) índice JSON en vivo, (2) cupones/vistas del deporte (#/coupon/66/1, #/sport/67, #/live),
        y (3) pestañas Today/Tomorrow/Now&Next dentro del deporte.
        """
        # Capa 1: revisar índice JSON ya cargado o lista actualmente visible
        if self._abrir_desde_indice_json(page, evento):
            return True

        # Asegurar formato decimal antes de salir si aún no estaba aplicado
        if not self._formato_decimal_ok:
            try:
                if "#/overview" not in (page.url or ""):
                    page.goto(URL_OVERVIEW, wait_until="domcontentloaded", timeout=30000)
                    _pausa(1.8, 2.5)
                self._asegurar_cuotas_decimales(page)
            except Exception:
                pass

        rutas = detectar_deporte_url(deporte, "", evento)
        for ruta_hash in rutas:
            url_obj = f"{URL_BASE_ALTENAR}{ruta_hash}"
            log.info("Explorando %s para encontrar '%s'...", ruta_hash, evento)
            try:
                page.goto(url_obj, wait_until="domcontentloaded", timeout=30000)
                _pausa(2.0, 2.8)
            except Exception:
                continue

            if self._escanear_eventos_en_vista(page, evento):
                return True

            # Si estamos en #/sport/<id>, probar atajos "Today matches" / "Now&Next" / "Tomorrow matches"
            if "#/sport/" in ruta_hash:
                for atajo in ("Today matches", "Partidos de hoy", "Now&Next", "Tomorrow matches", "Partidos de mañana"):
                    try:
                        el = page.locator("main").get_by_text(atajo, exact=False).first
                        if el.is_visible(timeout=700):
                            el.click(force=True)
                            _pausa(1.6, 2.4)
                            if self._escanear_eventos_en_vista(page, evento):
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
            const nameEl = box.querySelector('[class*="EventDetailsMarketName"]');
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
        """Pulsa una pestaña de categoría en la ficha del partido (Corners, Bookings, All, Main, etc.)."""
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

    def _seleccionar_en_partido_abierto(self, page, evento: str, seleccion: str) -> dict | None:
        """Busca y pulsa la cuota en el partido ya abierto; expande líneas o cambia de pestaña si hace falta."""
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
            log.warning(
                "No encontré '%s' (tipo=%s). Mercados visibles: %s",
                seleccion, objetivo.get("tipo"), mercados_vistos,
            )
            return None

        log.info(
            "Cuota encontrada: [%s] %s @ %s",
            elegida.get("mercado"), elegida.get("etiqueta"), elegida.get("cuota"),
        )
        btn = page.locator(f'button[data-hq-odd-id="{elegida["uid"]}"]').first
        if not btn.count():
            btn = page.locator(SEL_ODD_BUTTON).nth(elegida["indice"])
        self._iluminar_elemento(btn)
        btn.click(timeout=8000)
        _pausa(0.9, 1.4)
        return elegida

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
            ev_p = pata["evento"]
            sel_p = pata["seleccion"]
            etiqueta_pata = f" ({idx}/{len(patas)})" if len(patas) > 1 else ""
            reportar("2/4", f"Buscando partido{etiqueta_pata}", ev_p, page_ref=page)

            if not self._buscar_y_abrir_partido(page, ev_p, deporte=deporte):
                fallidas.append(f"no encontré el partido '{ev_p}'")
                continue

            reportar("3/4", f"Buscando cuota{etiqueta_pata}", sel_p, page_ref=page)
            elegida = self._seleccionar_en_partido_abierto(page, ev_p, sel_p)
            if not elegida:
                fallidas.append(f"no encontré '{sel_p}' en '{ev_p}'")
                continue
            agregadas.append(elegida)

        if not agregadas:
            msg_err = f"No pude preparar la jugada ({'; '.join(fallidas)}). Selecciónala en tu Chrome."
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

        # En combinadas de 2+ patas, asegurar pestaña Multiple si existe
        if len(agregadas) >= 2:
            for tab_txt in ("Multiple", "Múltiple", "Combinada"):
                try:
                    t = page.locator('button[class*="BetSlipTab"]', has_text=tab_txt).first
                    if t.is_visible(timeout=600):
                        t.click(force=True)
                        _pausa(0.3, 0.5)
                        break
                except Exception:
                    pass

        # Rellenar el monto en el boleto
        stake_input = page.locator(SEL_STAKE_INPUT).first
        stake_input.wait_for(state="visible", timeout=10000)
        self._iluminar_elemento(stake_input)
        stake_input.click()
        _pausa(0.2, 0.35)
        stake_input.fill("")
        monto_txt = str(int(monto)) if float(monto).is_integer() else f"{float(monto):.2f}"
        stake_input.type(monto_txt, delay=random.randint(55, 95))
        _pausa(0.5, 0.8)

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

        cuota_raw = agregadas[0].get("cuota") if len(agregadas) == 1 else f"{len(agregadas)} selecciones"
        cuota_dec = parsear_cuota_decimal(cuota_raw) if len(agregadas) == 1 else None
        cuota_retorno = f"{cuota_dec:.2f}" if cuota_dec is not None else cuota_raw

        alerta_bajada = ""
        tono_hud = "listo"
        if cuota_esperada is not None and cuota_dec is not None:
            esp = float(cuota_esperada)
            if esp > 1.0 and cuota_dec < esp - 0.02:
                alerta_bajada = f" ⚠️ Ojo: la cuota bajó de @{esp:.2f} a @{cuota_dec:.2f}."
                tono_hud = "aviso"

        necesita_login = any(k in texto_boton.lower() for k in ("sign in", "iniciar", "login", "entrar"))
        resumen_sel = ", ".join(a["etiqueta"] for a in agregadas)
        aviso_parcial = f" (Faltó agregar: {'; '.join(fallidas)})." if fallidas else ""

        if necesita_login:
            msg = (
                f"Boleto preparado ({resumen_sel} · ${monto_txt}).{alerta_bajada}{aviso_parcial} "
                "Inicia sesión en tu ventana de KingDeportes y pulsa Realizar apuesta."
            )
            self._mostrar_hud(page, "4/4", "Inicia sesión para apostar", f"{resumen_sel} · ${monto_txt}", tono="aviso")
        else:
            msg = (
                f"Boleto listo en tu Chrome ({resumen_sel}"
                f"{f' @ {cuota_retorno}' if cuota_retorno else ''} · ${monto_txt}).{alerta_bajada}{aviso_parcial} "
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
