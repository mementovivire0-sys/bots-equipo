# -*- coding: utf-8 -*-
"""
Controlador Playwright para KingDeportes (Altenar).
Modo asistente de boleto (Opción A):
  1. Abre KingDeportes en una ventana real de Chrome (perfil persistente para conservar tu sesión).
  2. Busca el partido con ritmo humano y entra a su ficha.
  3. Selecciona el mercado/pick indicado.
  4. Rellena el monto en el boleto y resalta el botón final.
  5. SE DETIENE AQUÍ: nunca pulsa "Realizar apuesta" ni intenta saltar verificaciones/CAPTCHAs.
"""
from __future__ import annotations

import logging
import os
import random
import time

from emparejador import (
    elegir_opcion_mercado,
    interpretar_seleccion,
    puntaje_partido,
    terminos_busqueda,
)

log = logging.getLogger("asistente_boleto")

URL_DEPORTES = "https://kingdeportes.com/altenar#/sport/66"
SEL_BUSCADOR = 'input[class*="SearchInput"]'
SEL_EVENTO = 'div[class*="EventBoxContainer"]'
SEL_EQUIPO = 'div[class*="CompetitorName"]'
SEL_BETSLIP_HEADER = 'div[class*="BetSlipHeaderContainer"]'
SEL_BETSLIP_BOX = 'div[class*="BetSlipContainer"]'
SEL_STAKE_INPUT = 'div[class*="BetSlipContainer"] input[class*="StakeInput"]'
SEL_PLACE_BET = 'div[class*="BetSlipButtonsContainer"] button[class*="PlaceBetButton"]'


def _pausa(min_s: float = 0.45, max_s: float = 1.1):
    time.sleep(random.uniform(min_s, max_s))


class AsistenteKingDeportes:
    def __init__(self, perfil_dir: str = "", cdp_url: str = ""):
        self.perfil_dir = perfil_dir or os.path.join(os.path.dirname(__file__), "datos", "perfil_chrome")
        self.cdp_url = (cdp_url or "").strip()
        self._pw = None
        self._ctx = None
        self._browser = None
        self._page = None

    def asegurar_navegador(self):
        """Abre Chrome persistente (o se conecta a un Chrome existente por CDP)."""
        if self._page and not self._page.is_closed():
            return self._page

        from playwright.sync_api import sync_playwright

        if not self._pw:
            self._pw = sync_playwright().start()

        if self.cdp_url:
            self._browser = self._pw.chromium.connect_over_cdp(self.cdp_url)
            self._ctx = self._browser.contexts[0] if self._browser.contexts else self._browser.new_context()
            self._page = self._ctx.pages[0] if self._ctx.pages else self._ctx.new_page()
        else:
            os.makedirs(self.perfil_dir, exist_ok=True)
            self._ctx = self._pw.chromium.launch_persistent_context(
                user_data_dir=self.perfil_dir,
                headless=False,
                viewport={"width": 1360, "height": 860},
                args=["--disable-blink-features=AutomationControlled"],
            )
            self._page = self._ctx.pages[0] if self._ctx.pages else self._ctx.new_page()

        return self._page

    def abrir_kingdeportes(self):
        page = self.asegurar_navegador()
        if "kingdeportes.com/altenar" not in (page.url or ""):
            log.info("Abriendo KingDeportes...")
            page.goto(URL_DEPORTES, wait_until="domcontentloaded", timeout=45000)
            _pausa(1.8, 2.8)
        page.bring_to_front()
        return page

    def _limpiar_boleto_previo(self, page):
        """Si hay selecciones viejas en el boleto, intenta pulsar Clear all / Limpiar."""
        try:
            if page.locator(SEL_BETSLIP_HEADER).first.is_visible(timeout=800):
                if not page.locator(SEL_BETSLIP_BOX).first.is_visible(timeout=500):
                    page.locator(SEL_BETSLIP_HEADER).first.click()
                    _pausa(0.4, 0.7)
            btn_clear = page.locator(SEL_BETSLIP_BOX).locator("button", has_text="Clear").first
            if btn_clear.is_visible(timeout=500):
                btn_clear.click()
                _pausa(0.4, 0.7)
        except Exception:
            pass

    def _buscar_y_abrir_partido(self, page, evento: str) -> bool:
        """Usa el buscador nativo de Altenar para encontrar y abrir la ficha del partido."""
        buscador = page.locator(SEL_BUSCADOR).first
        buscador.wait_for(state="visible", timeout=20000)

        for termino in terminos_busqueda(evento):
            log.info("Buscando '%s' en KingDeportes...", termino)
            buscador.click()
            _pausa(0.25, 0.45)
            buscador.fill("")
            _pausa(0.2, 0.35)
            buscador.type(termino, delay=random.randint(55, 105))
            _pausa(1.8, 2.6)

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

            if mejor_idx >= 0 and mejor_score >= 0.5:
                log.info("Partido encontrado (coincidencia %.0f%%). Abriendo ficha...", mejor_score * 100)
                fila = filas.nth(mejor_idx)
                try:
                    fila.locator(SEL_EQUIPO).first.click(timeout=5000)
                except Exception:
                    fila.click(timeout=5000)
                _pausa(1.8, 2.8)
                return True

        return False

    def _leer_opciones_mercado(self, page) -> list[dict]:
        """Extrae todos los botones de cuota visibles en la ficha del partido con su mercado y etiqueta."""
        script = """
        () => {
          const out = [];
          const buttons = Array.from(document.querySelectorAll('button[class*="OddBoxButton"]'));
          buttons.forEach((btn, idx) => {
            const labelEl = btn.querySelector('[class*="OddLabel"]');
            const valueEl = btn.querySelector('[class*="OddValue"]');
            const box = btn.closest('[class*="MarketBoxContainer"]');
            const headerEl = box ? box.querySelector('[class*="EventDetailsMarketHeader"], [class*="MarketHeader"]') : null;
            const etiqueta = (labelEl ? labelEl.innerText : btn.innerText || '').trim();
            const cuota = (valueEl ? valueEl.innerText : '').trim();
            const mercado = (headerEl ? headerEl.innerText : '').trim();
            if (etiqueta) {
              out.push({ indice: idx, mercado, etiqueta, cuota });
            }
          });
          return out;
        }
        """
        return page.evaluate(script) or []

    def preparar_boleto(self, evento: str, seleccion: str, monto: float) -> dict:
        """
        Prepara el boleto completo en KingDeportes y se detiene antes de confirmar.
        Devuelve {"ok": bool, "cuota_encontrada": str|None, "mensaje": str}.
        """
        page = self.abrir_kingdeportes()
        self._limpiar_boleto_previo(page)

        if not self._buscar_y_abrir_partido(page, evento):
            return {
                "ok": False,
                "cuota_encontrada": None,
                "mensaje": f"No encontré el partido '{evento}' en KingDeportes. Ábrelo manualmente en tu Chrome.",
            }

        objetivo = interpretar_seleccion(seleccion, evento)
        opciones = self._leer_opciones_mercado(page)
        elegida = elegir_opcion_mercado(objetivo, opciones)

        if not elegida:
            return {
                "ok": False,
                "cuota_encontrada": None,
                "mensaje": f"Abrí el partido '{evento}', pero no encontré automáticamente '{seleccion}'. Selecciónala en tu Chrome.",
            }

        btn = page.locator('button[class*="OddBoxButton"]').nth(elegida["indice"])
        btn.scroll_into_view_if_needed()
        _pausa(0.4, 0.8)
        btn.click()
        _pausa(1.0, 1.6)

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

        # Revisar estado del botón final (SIN HACER CLIC NUNCA) y resaltarlo visualmente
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

        page.bring_to_front()
        cuota = elegida.get("cuota") or None
        necesita_login = any(k in texto_boton.lower() for k in ("sign in", "iniciar", "login", "entrar"))

        if necesita_login:
            msg = (
                f"Boleto preparado ({elegida['etiqueta']} · ${monto_txt}). "
                "Inicia sesión en tu ventana de KingDeportes y pulsa Realizar apuesta."
            )
        else:
            msg = (
                f"Boleto listo en tu Chrome ({elegida['etiqueta']}"
                f"{f' @ {cuota}' if cuota else ''} · ${monto_txt}). "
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
