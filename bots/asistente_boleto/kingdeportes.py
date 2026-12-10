# -*- coding: utf-8 -*-
"""
Controlador Playwright para KingDeportes (Altenar).
Modo asistente de boleto (Opción A):
  1. Abre KingDeportes en una ventana real de Chrome (perfil persistente para conservar tu sesión).
  2. Busca el partido con ritmo humano y entra a su ficha.
  3. Selecciona el mercado/pick indicado (navegando entre pestañas de mercados si hace falta).
  4. Rellena el monto en el boleto y resalta el botón final.
  5. SE DETIENE AQUÍ: nunca pulsa "Realizar apuesta" ni intenta saltar verificaciones/CAPTCHAs.
"""
from __future__ import annotations

import json
import logging
import os
import random
import time

from emparejador import (
    dividir_combinada,
    elegir_opcion_mercado,
    interpretar_seleccion,
    normalizar,
    puntaje_partido,
    terminos_busqueda,
)

log = logging.getLogger("asistente_boleto")

URL_DEPORTES = "https://kingdeportes.com/altenar#/sport/66"
SEL_BUSCADOR = 'input[class*="SearchInput"]'
SEL_EVENTO = 'div[class*="EventBoxContainer"]'
SEL_EQUIPO = 'div[class*="CompetitorName"]'
SEL_MARKET_HEADER = '[class*="EventDetailsMarketHeader"], [class*="MarketHeader"]'
SEL_ODD_BUTTON = 'button[class*="OddBoxButton"]'
SEL_BETSLIP_HEADER = 'div[class*="BetSlipHeaderContainer"]'
SEL_BETSLIP_BOX = 'div[class*="BetSlipContainer"]'
SEL_STAKE_INPUT = 'div[class*="BetSlipContainer"] input[class*="StakeInput"]'
SEL_PLACE_BET = 'div[class*="BetSlipButtonsContainer"] button[class*="PlaceBetButton"]'


def _pausa(min_s: float = 0.45, max_s: float = 1.1):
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


class AsistenteKingDeportes:
    def __init__(self, perfil_dir: str = "", cdp_url: str = ""):
        self.perfil_dir = perfil_dir or os.path.join(os.path.dirname(__file__), "datos", "perfil_chrome")
        self.sesion_archivo = os.path.join(os.path.dirname(self.perfil_dir), "sesion_kingdeportes.json")
        self.cdp_url = (cdp_url or "").strip()
        self._pw = None
        self._ctx = None
        self._browser = None
        self._page = None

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
            return self._page

        # Si el contexto sigue vivo (p.ej. el usuario cerró solo la pestaña en macOS), reutilizar o abrir pestaña nueva
        if self._ctx is not None:
            try:
                for p in list(self._ctx.pages):
                    if self._pagina_viva(p):
                        self._page = p
                        return self._page
                nueva = self._ctx.new_page()
                if self._pagina_viva(nueva):
                    self._page = nueva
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
        return self._page

    def abrir_kingdeportes(self):
        for intento in range(2):
            page = self.asegurar_navegador()
            try:
                if "kingdeportes.com/altenar" not in (page.url or ""):
                    log.info("Abriendo KingDeportes...")
                    page.goto(URL_DEPORTES, wait_until="domcontentloaded", timeout=35000)
                    _pausa(1.8, 2.8)
                page.bring_to_front()
                self.guardar_sesion()
                return page
            except Exception as e:
                if intento == 0 and _es_error_navegador_cerrado(e):
                    log.warning("Chrome o la pestaña estaban cerrados (%s). Reabriendo automáticamente...", e)
                    self._reiniciar_navegador()
                    continue
                raise

    def _limpiar_boleto_previo(self, page):
        """Si hay selecciones viejas en el boleto, intenta pulsar Clear all / Limpiar."""
        try:
            if page.locator(SEL_BETSLIP_HEADER).first.is_visible(timeout=800):
                if not page.locator(SEL_BETSLIP_BOX).first.is_visible(timeout=500):
                    page.locator(SEL_BETSLIP_HEADER).first.click()
                    _pausa(0.4, 0.7)
            for texto in ("Clear", "Limpiar", "Borrar"):
                btn_clear = page.locator(SEL_BETSLIP_BOX).locator("button", has_text=texto).first
                if btn_clear.is_visible(timeout=400):
                    btn_clear.click()
                    _pausa(0.4, 0.7)
                    break
        except Exception:
            pass

    def _buscar_y_abrir_partido(self, page, evento: str) -> bool:
        """Usa el buscador nativo de Altenar para encontrar y abrir la ficha del partido."""
        buscador = page.locator(SEL_BUSCADOR).first
        try:
            buscador.wait_for(state="visible", timeout=12000)
        except Exception:
            log.info("Buscador no visible; recargando KingDeportes Deportes...")
            try:
                page.goto(URL_DEPORTES, wait_until="domcontentloaded", timeout=30000)
                _pausa(1.8, 2.6)
                buscador.wait_for(state="visible", timeout=12000)
            except Exception:
                return False

        for termino in terminos_busqueda(evento):
            log.info("Buscando '%s' en KingDeportes...", termino)
            buscador.click(timeout=8000)
            _pausa(0.25, 0.45)
            buscador.fill("", timeout=8000)
            _pausa(0.2, 0.35)
            buscador.type(termino, delay=random.randint(55, 105))
            _pausa(2.0, 2.8)

            filas = page.locator(SEL_EVENTO)
            total = min(filas.count(), 25)
            mejor_idx = -1
            mejor_score = 0.0

            for i in range(total):
                try:
                    equipos = filas.nth(i).locator(SEL_EQUIPO).all_inner_texts()
                    if not equipos:
                        texto = filas.nth(i).inner_text(timeout=500)
                        equipos = [texto]
                    sc = puntaje_partido(evento, equipos)
                    if sc > mejor_score:
                        mejor_score = sc
                        mejor_idx = i
                except Exception:
                    continue

            if mejor_idx >= 0 and mejor_score >= 0.45:
                log.info("Partido encontrado (coincidencia %.0f%%). Abriendo ficha...", mejor_score * 100)
                fila = filas.nth(mejor_idx)
                try:
                    fila.locator(SEL_EQUIPO).first.click(timeout=5000)
                except Exception:
                    fila.click(timeout=5000)

                # Esperar a que carguen realmente los mercados de la ficha del partido
                try:
                    page.locator(SEL_MARKET_HEADER).first.wait_for(state="visible", timeout=10000)
                except Exception:
                    pass
                _pausa(1.2, 1.8)
                return True

        return False

    def _leer_opciones_mercado(self, page) -> list[dict]:
        """
        Extrae todos los botones de cuota visibles en la ficha del partido con:
        mercado, etiqueta, cuota, indice global, pos_en_mercado y total_en_mercado.
        """
        script = """
        () => {
          const out = [];
          const allButtons = Array.from(document.querySelectorAll('button[class*="OddBoxButton"]'));
          const idxMap = new Map();
          allButtons.forEach((b, i) => idxMap.set(b, i));

          const boxes = Array.from(document.querySelectorAll('[class*="MarketBoxContainer"]'));
          const vistos = new Set();

          for (const box of boxes) {
            const headerEl = box.querySelector('[class*="EventDetailsMarketHeader"], [class*="MarketHeader"]');
            const mercado = (headerEl ? headerEl.innerText : '').replace(/\\s+/g, ' ').trim();
            const btns = Array.from(box.querySelectorAll('button[class*="OddBoxButton"]'));
            btns.forEach((btn, pos) => {
              const idx = idxMap.get(btn);
              if (idx === undefined || vistos.has(idx)) return;
              vistos.add(idx);
              const labelEl = btn.querySelector('[class*="OddLabel"]');
              const valueEl = btn.querySelector('[class*="OddValue"]');
              const etiqueta = (labelEl ? labelEl.innerText : btn.innerText || '').replace(/\\s+/g, ' ').trim();
              const cuota = (valueEl ? valueEl.innerText : '').replace(/\\s+/g, ' ').trim();
              if (etiqueta) {
                out.push({
                  indice: idx,
                  mercado,
                  etiqueta,
                  cuota,
                  pos_en_mercado: pos,
                  total_en_mercado: btns.length,
                });
              }
            });
          }

          // Fallback por si algún botón quedó fuera de MarketBoxContainer
          allButtons.forEach((btn, idx) => {
            if (vistos.has(idx)) return;
            const labelEl = btn.querySelector('[class*="OddLabel"]');
            const valueEl = btn.querySelector('[class*="OddValue"]');
            const etiqueta = (labelEl ? labelEl.innerText : btn.innerText || '').replace(/\\s+/g, ' ').trim();
            const cuota = (valueEl ? valueEl.innerText : '').replace(/\\s+/g, ' ').trim();
            if (etiqueta) {
              out.push({
                indice: idx,
                mercado: '',
                etiqueta,
                cuota,
                pos_en_mercado: null,
                total_en_mercado: null,
              });
            }
          });
          return out;
        }
        """
        return page.evaluate(script) or []

    def _cambiar_pestana_mercado(self, page, nombres_pestana: list[str]) -> bool:
        """Intenta pulsar una pestaña de mercados en la ficha del partido (ej. Corners, Handicaps, Totals, All)."""
        objetivos = [normalizar(x) for x in nombres_pestana if x]
        if not objetivos:
            return False
        script = """
        (objetivos) => {
          const norm = s => (s || '').normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().trim();
          const tabs = Array.from(document.querySelectorAll(
            'main button, main [role="tab"], [class*="MarketGroup"] button, [class*="Tab"] button, [class*="Tab"]'
          ));
          for (const obj of objetivos) {
            for (const el of tabs) {
              const t = norm(el.innerText);
              if (!t || t.length > 28) continue;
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
                _pausa(1.2, 1.8)
                return True
        except Exception:
            pass
        return False

    def _seleccionar_en_partido_abierto(self, page, evento: str, seleccion: str) -> dict | None:
        """Busca y pulsa la cuota en el partido ya abierto; cambia de pestaña de mercado si hace falta."""
        objetivo = interpretar_seleccion(seleccion, evento)
        opciones = self._leer_opciones_mercado(page)
        elegida = elegir_opcion_mercado(objetivo, opciones)

        if not elegida and objetivo.get("pestanas"):
            for pestana in objetivo["pestanas"]:
                if self._cambiar_pestana_mercado(page, [pestana]):
                    opciones = self._leer_opciones_mercado(page)
                    elegida = elegir_opcion_mercado(objetivo, opciones)
                    if elegida:
                        break

        if not elegida:
            mercados_vistos = list(dict.fromkeys(o["mercado"] for o in opciones if o.get("mercado")))[:10]
            log.warning(
                "No encontré '%s' (tipo=%s). Mercados visibles: %s",
                seleccion, objetivo.get("tipo"), mercados_vistos,
            )
            return None

        log.info(
            "Cuota encontrada: [%s] %s @ %s",
            elegida.get("mercado"), elegida.get("etiqueta"), elegida.get("cuota"),
        )
        btn = page.locator(SEL_ODD_BUTTON).nth(elegida["indice"])
        btn.scroll_into_view_if_needed()
        _pausa(0.4, 0.8)
        btn.click()
        _pausa(1.0, 1.6)
        return elegida

    def preparar_boleto(self, evento: str, seleccion: str, monto: float) -> dict:
        """
        Prepara el boleto completo en KingDeportes (simple o combinada) y se detiene antes de confirmar.
        Devuelve {"ok": bool, "cuota_encontrada": str|None, "mensaje": str}.
        """
        page = self.abrir_kingdeportes()
        self._limpiar_boleto_previo(page)

        patas = dividir_combinada(evento, seleccion)
        agregadas = []
        fallidas = []

        for pata in patas:
            ev_p = pata["evento"]
            sel_p = pata["seleccion"]
            if not self._buscar_y_abrir_partido(page, ev_p):
                fallidas.append(f"no encontré el partido '{ev_p}'")
                continue
            elegida = self._seleccionar_en_partido_abierto(page, ev_p, sel_p)
            if not elegida:
                fallidas.append(f"no encontré '{sel_p}' en '{ev_p}'")
                continue
            agregadas.append(elegida)

        if not agregadas:
            return {
                "ok": False,
                "cuota_encontrada": None,
                "mensaje": f"No pude preparar la jugada ({'; '.join(fallidas)}). Selecciónala en tu Chrome.",
            }

        # Expandir betslip si está plegado
        try:
            if not page.locator(SEL_BETSLIP_BOX).first.is_visible(timeout=1500):
                if page.locator(SEL_BETSLIP_HEADER).first.is_visible(timeout=1500):
                    page.locator(SEL_BETSLIP_HEADER).first.click()
                    _pausa(0.5, 0.9)
        except Exception:
            pass

        # Rellenar el monto en el boleto
        stake_input = page.locator(SEL_STAKE_INPUT).first
        stake_input.wait_for(state="visible", timeout=10000)
        stake_input.click()
        _pausa(0.2, 0.4)
        stake_input.fill("")
        monto_txt = str(int(monto)) if float(monto).is_integer() else f"{float(monto):.2f}"
        stake_input.type(monto_txt, delay=random.randint(60, 110))
        _pausa(0.5, 0.9)

        # Revisar estado del botón final (SIN HACER CLIC NUNCA — A001) y resaltarlo visualmente
        texto_boton = ""
        try:
            btn_final = page.locator(SEL_PLACE_BET).first
            if btn_final.is_visible(timeout=1500):
                texto_boton = (btn_final.inner_text() or "").strip()
                btn_final.evaluate(
                    "el => { el.style.outline = '3px solid #10b981'; el.style.outlineOffset = '3px'; }"
                )
        except Exception:
            pass

        try:
            page.bring_to_front()
        except Exception:
            pass
        self.guardar_sesion()
        cuota = agregadas[0].get("cuota") if len(agregadas) == 1 else f"{len(agregadas)} selecciones"
        necesita_login = any(k in texto_boton.lower() for k in ("sign in", "iniciar", "login", "entrar"))
        resumen_sel = ", ".join(a["etiqueta"] for a in agregadas)
        aviso_parcial = f" (Faltó agregar: {'; '.join(fallidas)})." if fallidas else ""

        if necesita_login:
            msg = (
                f"Boleto preparado ({resumen_sel} · ${monto_txt}).{aviso_parcial} "
                "Inicia sesión en tu ventana de KingDeportes y pulsa Realizar apuesta."
            )
        else:
            msg = (
                f"Boleto listo en tu Chrome ({resumen_sel}"
                f"{f' @ {cuota}' if cuota else ''} · ${monto_txt}).{aviso_parcial} "
                "Revisa y pulsa Realizar apuesta para confirmar."
            )

        return {"ok": True, "cuota_encontrada": cuota, "mensaje": msg}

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
