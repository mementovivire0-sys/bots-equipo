from __future__ import annotations

import json
import logging
import os
import subprocess
import time
import urllib.parse
from pathlib import Path
from typing import Callable


def _parsear_proxy_playwright(proxy_url: str) -> dict | None:
    raw = str(proxy_url or "").strip()
    if not raw:
        return None
    if "://" not in raw:
        raw = f"http://{raw}"
    try:
        parsed = urllib.parse.urlparse(raw)
        scheme = (parsed.scheme or "").lower()
        hostname = parsed.hostname
        port = parsed.port
    except ValueError:
        return None
    if scheme not in ("http", "https", "socks5", "socks5h", "socks4") or not hostname:
        return None
    host_fmt = f"[{hostname}]" if ":" in hostname else hostname
    server = f"{scheme}://{host_fmt}" + (f":{port}" if port else "")
    cfg: dict[str, str] = {"server": server}
    if parsed.username is not None:
        cfg["username"] = urllib.parse.unquote(parsed.username)
    if parsed.password is not None:
        cfg["password"] = urllib.parse.unquote(parsed.password)
    return cfg


def _es_error_perfil_ocupado(exc: Exception) -> bool:
    msg = str(exc or "").lower()
    return any(
        k in msg
        for k in (
            "singleton",
            "lock",
            "in use",
            "existing browser session",
            "sesión existente",
            "sesion existente",
            "target page, context or browser has been closed",
        )
    )

from cloudbet_api import ClienteCloudbetAPI
from emparejador import (
    dividir_combinada,
    elegir_opcion_mercado,
    interpretar_seleccion,
    normalizar,
    parsear_cuota_decimal,
    puntaje_partido,
)
from kingdeportes import (
    _es_error_navegador_cerrado,
    _pausa,
    traer_ventana_al_frente_mac,
)

log = logging.getLogger("asistente.cloudbet")

URL_CLOUDBET_ES = "https://www.cloudbet.com/es/sports"
URL_CLOUDBET_EN = "https://www.cloudbet.com/en/sports"

# Selectores verificados en el bundle de produccion de Cloudbet (Next.js)
SEL_ODD_BUTTON = 'button[data-test-id="odd-button"]'
SEL_PRICE_BOOST_BADGE = '[data-test-id="price-boost-badge"]'
SEL_MARKET_HEADER = '[data-test-id="market-header"]'
SEL_MARKET_COL_PREFIX = '[data-test-id^="market-header-"]'
SEL_EXPANDABLE_CONTENT = '[data-test-id="expandable-content"]'
SEL_EXPAND_COLLAPSE_BTN = '[data-test-id="expand-collapse-button"]'
SEL_EVENT_H1 = '[data-test-id="event-page-h1"]'
SEL_SCOREBOARD = '[data-test-id="scoreboard"]'
SEL_SCOREBOARD_CONTENT = '[data-test-id="scoreboard-content"]'
SEL_STAKE_INPUT = '[data-test-id="stake-input"]'
SEL_STAKE_PARLAY = '[data-test-id="stake-parlay"]'
SEL_STAKE_CONTAINER = '[data-test-id="stake-input-container"]'
SEL_CURRENT_ODDS = '[data-test-id="current-odds"]'
SEL_BET_RETURN_VALUE = '[data-test-id="bet-return-value"]'
SEL_FAB_BETSLIP = '[data-test-id="fab-betslip"]'
SEL_ACTIVE_BALANCE_CRYPTO = '[data-test-id="active-balance-crypto"]'
SEL_AVAILABLE_BALANCE = '[data-test-id="available-balance"]'

TABS_POR_TIPO = {
    "total": ["tabSelector-goals", "tabSelector-main", "tabSelector-all"],
    "btts": ["tabSelector-goals", "tabSelector-main", "tabSelector-all"],
    "handicap": ["tabSelector-asianLines", "tabSelector-main", "tabSelector-all"],
    "1x2": ["tabSelector-main", "tabSelector-all"],
    "doble_oportunidad": ["tabSelector-main", "tabSelector-all"],
    "dnb": ["tabSelector-main", "tabSelector-all"],
    "texto": ["tabSelector-main", "tabSelector-all"],
}


def _tabs_para_objetivo(objetivo: dict) -> list[str]:
    tipo = str(objetivo.get("tipo") or "").lower()
    subtipo = str(objetivo.get("subtipo") or "").lower()
    periodo = str(objetivo.get("periodo") or "full").lower()
    mercados_txt = " ".join(normalizar(str(m)) for m in (objetivo.get("mercados") or []) if m)
    tabs: list[str] = []

    if periodo in ("1h", "2h"):
        tabs.append("tabSelector-half")

    if subtipo == "corners" or "corner" in mercados_txt:
        tabs.extend(["tabSelector-corners", "tabSelector-all"])
    elif subtipo == "cards" or any(k in mercados_txt for k in ("card", "tarjeta", "booking")):
        tabs.extend(["tabSelector-cards", "tabSelector-all"])
    elif subtipo == "shots" or "player" in mercados_txt or "jugador" in mercados_txt:
        tabs.extend(["tabSelector-players", "tabSelector-playerProps", "tabSelector-specials", "tabSelector-all"])
    elif tipo in ("total", "btts") or subtipo == "equipo_total":
        tabs.extend(["tabSelector-goals", "tabSelector-main", "tabSelector-all"])
    elif tipo == "handicap":
        tabs.extend(["tabSelector-asianLines", "tabSelector-main", "tabSelector-all"])
    else:
        tabs.extend(TABS_POR_TIPO.get(tipo, ["tabSelector-main", "tabSelector-all"]))

    if "tabSelector-all" not in tabs:
        tabs.append("tabSelector-all")

    ordenados: list[str] = []
    for t in tabs:
        if t not in ordenados:
            ordenados.append(t)
    return ordenados


JS_LEER_CABECERA_CLOUDBET = """
() => {
  const url = window.location.href || '';
  const path = window.location.pathname || '';
  const esArchivo = path.includes('/archive/');
  const h1El = document.querySelector('[data-test-id="event-page-h1"]') || document.querySelector('h1');
  const titulo = (h1El ? (h1El.innerText || h1El.textContent || '') : '').replace(/\\s+/g, ' ').trim();
  const scoreboard = document.querySelector('[data-test-id="scoreboard-content"]')
    || document.querySelector('[data-test-id="scoreboard"]');
  const scoreText = (scoreboard ? (scoreboard.innerText || scoreboard.textContent || '') : '').trim();

  let equipos = [];
  if (titulo) {
    const partes = titulo.split(/\\s+(?:vs?\\.?|@|-|—)\\s+/i).map(s => s.trim()).filter(Boolean);
    if (partes.length >= 2) {
      equipos = partes.slice(0, 2);
    }
  }
  if (equipos.length < 2 && scoreText) {
    const lineas = scoreText.split('\\n').map(s => s.trim()).filter(s => s && !/^\\d+$/.test(s) && s.length > 1);
    if (lineas.length >= 2) {
      equipos = lineas.slice(0, 2);
    }
  }

  const botonesCuota = document.querySelectorAll('button[data-test-id="odd-button"]').length;
  const saldoEl = document.querySelector('[data-test-id="active-balance-crypto"], [data-test-id="available-balance"]');
  const btnLogin = Array.from(document.querySelectorAll('a, button')).find(el => {
    const t = (el.innerText || el.textContent || '').trim().toLowerCase();
    return t === 'log in' || t === 'login' || t === 'iniciar sesión' || t === 'iniciar sesion';
  });

  let sesionAutenticada = null;
  if (saldoEl) {
    sesionAutenticada = true;
  } else if (btnLogin) {
    sesionAutenticada = false;
  }

  return {
    url,
    es_archivo: esArchivo,
    titulo,
    equipos,
    en_vivo: Boolean(scoreText && /live|en vivo|'|ht|ft|\\d+:\\d+/i.test(scoreText)),
    total_botones_cuota: botonesCuota,
    sesion_autenticada: sesionAutenticada,
    saldo_texto: saldoEl ? (saldoEl.innerText || saldoEl.textContent || '').trim() : ''
  };
}
"""


JS_LEER_OPCIONES_CLOUDBET = """
() => {
  const LIMPIAR = (t) => String(t || '').replace(/\\s+/g, ' ').trim();
  const ES_NUMERO_CUOTA = (t) => /^\\d+(?:[.,]\\d+)?$/.test(LIMPIAR(t));
  const ES_LINEA_SOLA = (t) => /^[+-]?\\d+(?:[.,]\\d+)?$/.test(LIMPIAR(t));

  // Limpiar marcas previas de este script
  document.querySelectorAll('[data-cb-opt-idx]').forEach(el => el.removeAttribute('data-cb-opt-idx'));

  const encontrarBloqueMercado = (btn) => {
    let cur = btn.parentElement;
    for (let depth = 0; depth < 12 && cur; depth += 1) {
      if (cur.querySelector('[data-test-id="market-header"]')) {
        return cur;
      }
      if (cur.getAttribute('data-test-id') === 'expandable-content' && cur.parentElement) {
        const padre = cur.parentElement;
        if (padre.querySelector('[data-test-id="market-header"], h2, h3')) {
          return padre;
        }
      }
      cur = cur.parentElement;
    }
    return btn.parentElement;
  };

  const leerTituloMercado = (bloque) => {
    if (!bloque) return '';
    const mh = bloque.querySelector('[data-test-id="market-header"]');
    if (mh) {
      const heading = mh.querySelector('h2, h3, [data-test-id="market-title"]') || mh;
      const linea = (heading.innerText || heading.textContent || '').split('\\n')[0];
      return LIMPIAR(linea);
    }
    const h = bloque.querySelector('h2, h3');
    return h ? LIMPIAR((h.innerText || h.textContent || '').split('\\n')[0]) : '';
  };

  const leerCabecerasColumna = (bloque) => {
    if (!bloque) return [];
    const nodos = Array.from(bloque.querySelectorAll('[data-test-id^="market-header-"]'));
    return nodos.map((el, i) => {
      const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, right: 0, width: 0 };
      const idTest = el.getAttribute('data-test-id') || '';
      const m = idTest.match(/market-header-(\\d+)/);
      return {
        colIdx: m ? Number(m[1]) : i,
        texto: LIMPIAR(el.innerText || el.textContent || ''),
        left: rect.left,
        right: rect.right,
        centerX: rect.left + (rect.width / 2),
        width: rect.width
      };
    }).filter(c => c.texto);
  };

  const columnaParaBoton = (btn, bloque, colHeaders) => {
    if (!colHeaders || colHeaders.length === 0) return '';
    const rect = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { left: 0, width: 0 };
    if (rect.width > 0 && colHeaders.some(c => c.width > 0)) {
      const cx = rect.left + (rect.width / 2);
      let mejor = colHeaders[0];
      let mejorDist = Math.abs(cx - mejor.centerX);
      for (const c of colHeaders) {
        if (cx >= c.left && cx <= c.right) return c.texto;
        const d = Math.abs(cx - c.centerX);
        if (d < mejorDist) {
          mejorDist = d;
          mejor = c;
        }
      }
      return mejor.texto;
    }
    // Fallback por posicion dentro de la fila si no hay geometria (p.ej. tests sinteticos)
    const fila = btn.closest('[class*="grid"], [class*="flex"], tr') || btn.parentElement;
    if (fila) {
      const hermanos = Array.from(fila.querySelectorAll('button[data-test-id="odd-button"]'));
      const pos = hermanos.indexOf(btn);
      if (pos >= 0 && pos < colHeaders.length) {
        return colHeaders[pos].texto;
      }
    }
    return '';
  };

  const botones = Array.from(document.querySelectorAll('button[data-test-id="odd-button"]'));
  const resultados = [];

  const leerTextoSeparado = (raiz) => {
    const partes = [];
    const caminar = (nodo) => {
      if (!nodo) return;
      if (nodo.nodeType === 3) {
        const t = LIMPIAR(nodo.nodeValue || '');
        if (t) partes.push(t);
        return;
      }
      if (nodo.nodeType === 1) {
        if (nodo.getAttribute && nodo.getAttribute('data-test-id') === 'price-boost-badge') return;
        Array.from(nodo.childNodes || []).forEach(caminar);
      }
    };
    caminar(raiz);
    return LIMPIAR(partes.join(' '));
  };

  botones.forEach((btn, idx) => {
    btn.setAttribute('data-cb-opt-idx', String(idx));

    const clone = btn.cloneNode(true);
    clone.querySelectorAll('[data-test-id="price-boost-badge"]').forEach(b => b.remove());

    let cuotaTexto = '';
    const oddsDiv = clone.querySelector('[class*="min-w-11"], [data-test-id*="odds"]');
    if (oddsDiv && ES_NUMERO_CUOTA(oddsDiv.textContent)) {
      cuotaTexto = LIMPIAR(oddsDiv.textContent).replace(',', '.');
      oddsDiv.remove();
    }

    const textoRestante = leerTextoSeparado(clone);
    let etiqueta = textoRestante;

    if (!cuotaTexto && textoRestante) {
      const tokens = textoRestante.split(' ').filter(Boolean);
      if (tokens.length > 0 && ES_NUMERO_CUOTA(tokens[tokens.length - 1])) {
        cuotaTexto = tokens.pop().replace(',', '.');
        etiqueta = tokens.join(' ').trim();
      }
    }

    const bloque = encontrarBloqueMercado(btn);
    const mercado = leerTituloMercado(bloque);
    const colHeaders = leerCabecerasColumna(bloque);
    const colTexto = columnaParaBoton(btn, bloque, colHeaders);
    const botonesBloque = bloque
      ? Array.from(bloque.querySelectorAll('button[data-test-id="odd-button"]'))
      : [];
    const posEnMercado = botonesBloque.indexOf(btn);
    const totalEnMercado = botonesBloque.length;

    let textoFinal = etiqueta;
    const normEtiqueta = etiqueta.toLowerCase();
    const tienePalabraClave = /(over|under|mas de|más de|menos de|yes|no|si|sí|draw|empate|home|away|local|visitante)/i.test(normEtiqueta);
    if (colTexto && (!textoFinal || ES_LINEA_SOLA(textoFinal) || !tienePalabraClave)) {
      if (!textoFinal) {
        textoFinal = colTexto;
      } else if (!textoFinal.toLowerCase().includes(colTexto.toLowerCase())) {
        textoFinal = (colTexto + ' ' + textoFinal).trim();
      }
    }

    const rect = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { width: 1, height: 1 };
    const visible = rect.width > 0 && rect.height > 0;
    const disabled = Boolean(btn.disabled) || btn.getAttribute('aria-disabled') === 'true';
    const etiquetaFinal = textoFinal || etiqueta;

    resultados.push({
      idx,
      indice: idx,
      mercado,
      etiqueta: etiquetaFinal,
      texto: etiquetaFinal,
      texto_crudo: textoRestante,
      col_header: colTexto,
      cuota_texto: cuotaTexto,
      cuota: cuotaTexto ? parseFloat(cuotaTexto) : null,
      pos_en_mercado: posEnMercado >= 0 ? posEnMercado : null,
      total_en_mercado: totalEnMercado > 0 ? totalEnMercado : null,
      disabled,
      visible,
      es_boost: Boolean(btn.querySelector('[data-test-id="price-boost-badge"]'))
    });
  });

  return resultados;
}
"""


JS_LEER_BETSLIP_CLOUDBET = """
() => {
  const LIMPIAR = (t) => String(t || '').replace(/\\s+/g, ' ').trim();
  const findInput = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    if (el.tagName === 'INPUT') return el;
    return el.querySelector('input');
  };

  const stakeSimple = findInput('[data-test-id="stake-input"]');
  const stakeParlay = findInput('[data-test-id="stake-parlay"]');
  const container = document.querySelector('[data-test-id="stake-input-container"]');
  const oddsEl = document.querySelector('[data-test-id="current-odds"]');
  const retEl = document.querySelector('[data-test-id="bet-return-value"]');
  const fabEl = document.querySelector('[data-test-id="fab-betslip"]');

  const oddsTxt = oddsEl ? LIMPIAR(oddsEl.innerText || oddsEl.textContent || '') : '';
  const retTxt = retEl ? LIMPIAR(retEl.innerText || retEl.textContent || '') : '';
  const montoTxt = stakeParlay
    ? String(stakeParlay.value || '').trim()
    : (stakeSimple ? String(stakeSimple.value || '').trim() : '');

  const selecciones = document.querySelectorAll(
    '[data-test-id="stake-input"], [data-test-id="betslip-selection"], [data-test-id*="betslip-item"]'
  ).length;

  let badgeFab = 0;
  if (fabEl) {
    const m = LIMPIAR(fabEl.innerText || fabEl.textContent || '').match(/\\b(\\d+)\\b/);
    if (m) badgeFab = Number(m[1]);
  }

  // Solo inspecciona el boton final, JAMAS lo presiona
  const botones = Array.from(document.querySelectorAll('button'));
  const btnFinal = botones.find(b => {
    const t = LIMPIAR(b.innerText || b.textContent || '').toLowerCase();
    return /^(place\\s*bet|realizar\\s*apuesta|hacer\\s*apuesta|apostar|confirmar\\s*apuesta)/i.test(t);
  });

  return {
    abierto: Boolean(stakeSimple || stakeParlay || container || oddsEl),
    selecciones: Math.max(selecciones, badgeFab, oddsEl ? 1 : 0),
    cuota_texto: oddsTxt,
    retorno_texto: retTxt,
    monto_actual: montoTxt,
    tiene_input_simple: Boolean(stakeSimple),
    tiene_input_parlay: Boolean(stakeParlay),
    tiene_boton_final: Boolean(btnFinal),
    boton_final_texto: btnFinal ? LIMPIAR(btnFinal.innerText || btnFinal.textContent || '') : '',
    boton_final_disabled: btnFinal ? (Boolean(btnFinal.disabled) || btnFinal.getAttribute('aria-disabled') === 'true') : null
  };
}
"""


class AsistenteCloudbet:
    """
    Controlador hibrido para Cloudbet:
    1) Usa la API oficial (`ClienteCloudbetAPI`) para saldo y resolucion exacta del partido + URL.
    2) Usa Playwright con perfil persistente propio (`datos/perfil_chrome_cloudbet`) para seleccionar
       la cuota en el DOM y llenar el monto.
    NUNCA presiona el boton final de apostar ni ejecuta POST /pub/v4/bets/place/ (regla A001/A010).
    """

    def __init__(
        self,
        perfil_dir: str = "",
        cdp_url: str = "",
        api_key: str = "",
        idioma: str = "es",
        cliente_api: ClienteCloudbetAPI | None = None,
        sesion_archivo: str = "",
        headless: bool = False,
        proxy: str = "",
    ):
        self.base_dir = Path(__file__).resolve().parent
        datos_dir = self.base_dir / "datos"
        datos_dir.mkdir(parents=True, exist_ok=True)

        if perfil_dir and os.path.basename(os.path.normpath(perfil_dir)) != "perfil_chrome":
            self.perfil_dir = str(Path(perfil_dir).expanduser())
        else:
            self.perfil_dir = str(datos_dir / "perfil_chrome_cloudbet")
        Path(self.perfil_dir).mkdir(parents=True, exist_ok=True)

        self.sesion_archivo = (
            Path(sesion_archivo).expanduser()
            if sesion_archivo
            else (datos_dir / "sesion_cloudbet.json")
        )
        self.cdp_url = (cdp_url or "").strip()
        self.idioma = (idioma or "es").strip().lower()[:2] or "es"
        self.headless = bool(headless)
        self.proxy = (proxy or os.environ.get("CLOUDBET_PROXY") or "").strip()
        self.api = cliente_api or ClienteCloudbetAPI(
            api_key=api_key or os.environ.get("CLOUDBET_API_KEY_RAW") or "",
            idioma=self.idioma,
            proxy=self.proxy,
        )

        self._pw = None
        self._browser = None
        self._context = None
        self._page = None
        self._es_cdp = False

    def url_base(self) -> str:
        return URL_CLOUDBET_ES if self.idioma == "es" else URL_CLOUDBET_EN

    def _iniciar_navegador(self) -> None:
        if self._page is not None:
            try:
                _ = self._page.url
                return
            except Exception:
                self.cerrar()

        try:
            from playwright.sync_api import sync_playwright
        except ImportError as exc:
            raise RuntimeError(
                "Falta playwright instalado en Python (pip install playwright)."
            ) from exc

        self._pw = sync_playwright().start()

        if self.cdp_url:
            try:
                self._browser = self._pw.chromium.connect_over_cdp(self.cdp_url)
                self._context = (
                    self._browser.contexts[0]
                    if self._browser.contexts
                    else self._browser.new_context()
                )
                paginas = list(getattr(self._context, "pages", None) or [])
                pag_cb = None
                for p in paginas:
                    try:
                        if "cloudbet.com" in str(getattr(p, "url", "") or "").lower():
                            pag_cb = p
                            break
                    except Exception:
                        pass
                if pag_cb is None:
                    for p in paginas:
                        try:
                            u = str(getattr(p, "url", "") or "").strip().lower()
                            if u in ("", "about:blank", "chrome://newtab/", "chrome://new-tab-page/"):
                                pag_cb = p
                                break
                        except Exception:
                            pass
                self._page = pag_cb if pag_cb is not None else self._context.new_page()
                self._es_cdp = True
                return
            except Exception as exc:
                log.warning("No se pudo conectar por CDP (%s); abriendo Chrome propio: %s", self.cdp_url, exc)

        args_chrome = [
            "--disable-blink-features=AutomationControlled",
            "--no-default-browser-check",
        ]
        os.makedirs(self.perfil_dir, exist_ok=True)
        launch_kwargs: dict = {
            "user_data_dir": self.perfil_dir,
            "headless": self.headless,
            "viewport": {"width": 1366, "height": 860},
            "args": args_chrome,
        }
        proxy_cfg = _parsear_proxy_playwright(self.proxy)
        if proxy_cfg:
            launch_kwargs["proxy"] = proxy_cfg
            log.info("Usando proxy configurado para Cloudbet (%s).", proxy_cfg["server"])

        try:
            self._context = self._pw.chromium.launch_persistent_context(**launch_kwargs)
        except Exception as exc:
            if _es_error_perfil_ocupado(exc):
                log.warning("Perfil de Cloudbet ocupado o con candado huérfano; liberando y reintentando...")
                self._liberar_procesos_perfil_cloudbet()
                self._context = self._pw.chromium.launch_persistent_context(**launch_kwargs)
            else:
                raise

        try:
            self._context.set_default_timeout(15000)
            self._context.set_default_navigation_timeout(25000)
        except Exception:
            pass

        self._es_cdp = False
        self._page = self._context.pages[0] if self._context.pages else self._context.new_page()
        self.restaurar_sesion()

    def _limpiar_candados_perfil(self) -> None:
        """Elimina candados Singleton* huérfanos si Chrome se cerró de golpe (A011)."""
        for nombre in ("SingletonLock", "SingletonSocket", "SingletonCookie"):
            ruta = os.path.join(self.perfil_dir, nombre)
            try:
                if os.path.lexists(ruta):
                    os.unlink(ruta)
            except OSError:
                pass

    def _liberar_procesos_perfil_cloudbet(self) -> None:
        """Libera procesos colgados del perfil exclusivo perfil_chrome_cloudbet sin tocar otros Chromes."""
        if os.path.basename(os.path.normpath(self.perfil_dir)) == "perfil_chrome_cloudbet":
            try:
                subprocess.run(
                    ["pkill", "-f", f"user-data-dir={self.perfil_dir}"],
                    check=False,
                    capture_output=True,
                )
                time.sleep(0.5)
            except Exception:
                pass
        self._limpiar_candados_perfil()

    def cerrar(self) -> None:
        try:
            if not self._es_cdp and self._context is not None:
                self._context.close()
            elif self._es_cdp and self._browser is not None:
                self._browser.close()
        except Exception:
            pass
        try:
            if self._pw is not None:
                self._pw.stop()
        except Exception:
            pass
        self._pw = None
        self._browser = None
        self._context = None
        self._page = None
        self._es_cdp = False

    def _reiniciar_navegador(self) -> None:
        self.cerrar()
        self._iniciar_navegador()

    def guardar_sesion(self) -> bool:
        if self._context is None:
            return False
        try:
            estado = self._context.storage_state()
            cookies = estado.get("cookies") or []
            if not cookies:
                return False
            self.sesion_archivo.parent.mkdir(parents=True, exist_ok=True)
            self.sesion_archivo.write_text(json.dumps(estado, ensure_ascii=False), encoding="utf-8")
            return True
        except Exception as exc:
            log.debug("No se pudo guardar sesion Cloudbet: %s", exc)
            return False

    def restaurar_sesion(self) -> bool:
        if self._context is None or not self.sesion_archivo.exists():
            return False
        try:
            estado = json.loads(self.sesion_archivo.read_text(encoding="utf-8"))
            cookies = estado.get("cookies") or []
            if cookies:
                self._context.add_cookies(cookies)
            return bool(cookies)
        except Exception as exc:
            log.debug("No se pudo restaurar sesion Cloudbet: %s", exc)
            return False

    def _sesion_parece_autenticada(self) -> bool | None:
        if self._page is None:
            return None
        try:
            cab = self._page.evaluate(JS_LEER_CABECERA_CLOUDBET)
            if isinstance(cab, dict):
                return cab.get("sesion_autenticada")
        except Exception:
            pass
        return None

    def abrir_cloudbet(self, url: str = "") -> None:
        self._iniciar_navegador()
        destino = url or self.url_base()
        try:
            self._page.goto(destino, wait_until="domcontentloaded", timeout=25000)
        except Exception as exc:
            if _es_error_navegador_cerrado(exc):
                try:
                    self._reiniciar_navegador()
                    self._page.goto(destino, wait_until="domcontentloaded", timeout=25000)
                except Exception as exc2:
                    log.warning("No se pudo cargar Cloudbet al reiniciar (%s); dejo ventana abierta.", type(exc2).__name__)
                    traer_ventana_al_frente_mac()
                    self._mostrar_hud(
                        "Cloudbet pendiente de conexión",
                        "Revisa proxy/VPN o recarga manualmente en Chrome sin cerrar esta ventana.",
                        error=True,
                    )
                    return
            else:
                log.warning("No se pudo abrir Cloudbet al inicio (%s); dejo ventana abierta para sesión/proxy.", type(exc).__name__)
                traer_ventana_al_frente_mac()
                self._mostrar_hud(
                    "Cloudbet no cargó completo",
                    "Si necesitas VPN/proxy o iniciar sesión manualmente, hazlo aquí sin cerrar Chrome.",
                    error=True,
                )
                return
        _pausa(0.6)
        traer_ventana_al_frente_mac()
        self._mostrar_hud("Cloudbet conectado", "Motor híbrido API + URL directa listo.")

    def mantener_sesion_viva(self) -> bool:
        if self._page is None:
            return False
        try:
            if self.api.activo:
                self.api.obtener_saldo(forzar=True)
            _ = self._page.url
            self.guardar_sesion()
            return True
        except Exception:
            return False

    def obtener_saldo_api(self, forzar: bool = False) -> dict:
        if not self.api.activo:
            return {"ok": False, "error": "sin_api_key"}
        return self.api.obtener_saldo(forzar=forzar)

    def _mostrar_hud(self, titulo: str, detalle: str = "", error: bool = False) -> None:
        if self._page is None:
            return
        color = "#ef4444" if error else "#f59e0b"
        borde = "#fca5a5" if error else "#fcd34d"
        try:
            self._page.evaluate(
                """([titulo, detalle, color, borde]) => {
                  const id = 'asistente-cloudbet-hud';
                  let hud = document.getElementById(id);
                  if (!hud) {
                    hud = document.createElement('div');
                    hud.id = id;
                    Object.assign(hud.style, {
                      position: 'fixed',
                      top: '14px',
                      right: '14px',
                      zIndex: '2147483647',
                      maxWidth: '360px',
                      padding: '12px 15px',
                      borderRadius: '12px',
                      background: 'rgba(15, 23, 42, 0.94)',
                      color: '#f8fafc',
                      fontFamily: 'system-ui, -apple-system, sans-serif',
                      fontSize: '13px',
                      lineHeight: '1.35',
                      boxShadow: '0 12px 30px rgba(0,0,0,0.45)',
                      pointerEvents: 'none'
                    });
                    document.body && document.body.appendChild(hud);
                  }
                  hud.style.border = '2px solid ' + borde;
                  hud.innerHTML = '';
                  const t = document.createElement('div');
                  t.style.fontWeight = '700';
                  t.style.color = color;
                  t.style.marginBottom = detalle ? '4px' : '0';
                  t.textContent = '🤖 ' + String(titulo || '');
                  hud.appendChild(t);
                  if (detalle) {
                    const d = document.createElement('div');
                    d.style.color = '#e2e8f0';
                    d.textContent = String(detalle);
                    hud.appendChild(d);
                  }
                }""",
                [titulo, detalle, color, borde],
            )
        except Exception:
            pass

    def _iluminar_elemento(self, selector: str, etiqueta: str = "") -> None:
        """Resalta visualmente un elemento en el DOM sin hacer clic en el."""
        if self._page is None:
            return
        try:
            self._page.evaluate(
                """([sel, etiqueta]) => {
                  const el = document.querySelector(sel);
                  if (!el) return false;
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  el.style.outline = '3px solid #22c55e';
                  el.style.outlineOffset = '3px';
                  el.style.boxShadow = '0 0 0 6px rgba(34, 197, 94, 0.35), 0 0 24px rgba(34, 197, 94, 0.55)';
                  if (etiqueta) {
                    el.setAttribute('data-asistente-resaltado', etiqueta);
                  }
                  return true;
                }""",
                [selector, etiqueta],
            )
        except Exception:
            pass

    def _iluminar_boton_final(self) -> None:
        """
        Resalta visualmente el boton de apostar de Cloudbet para que Samuel lo revise
        y lo presione manualmente. PROHIBIDO hacer clic aqui (A001/A010).
        """
        if self._page is None:
            return
        try:
            self._page.evaluate(
                """() => {
                  const limpiar = (t) => String(t || '').replace(/\\s+/g, ' ').trim().toLowerCase();
                  const btns = Array.from(document.querySelectorAll('button'));
                  const target = btns.find(b => /^(place\\s*bet|realizar\\s*apuesta|hacer\\s*apuesta|apostar|confirmar\\s*apuesta)/i.test(limpiar(b.innerText || b.textContent)));
                  if (!target) return false;
                  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  target.style.outline = '4px solid #22c55e';
                  target.style.outlineOffset = '3px';
                  target.style.boxShadow = '0 0 0 8px rgba(34, 197, 94, 0.38)';
                  return true;
                }"""
            )
        except Exception:
            pass

    def _expandir_mercados_cerrados(self) -> None:
        if self._page is None:
            return
        try:
            self._page.evaluate(
                """() => {
                  const btns = Array.from(document.querySelectorAll('[data-test-id="expand-collapse-button"][aria-expanded="false"]'));
                  btns.slice(0, 10).forEach(b => {
                    try { b.click(); } catch (e) {}
                  });
                }"""
            )
            _pausa(0.25)
        except Exception:
            pass

    def _abrir_tab_cloudbet(self, tab_test_id: str) -> bool:
        if self._page is None or not tab_test_id:
            return False
        try:
            loc = self._page.locator(f'[data-test-id="{tab_test_id}"]').first
            if loc.count() > 0:
                loc.click(timeout=2500)
                _pausa(0.45)
                self._expandir_mercados_cerrados()
                return True
        except Exception:
            pass
        return False

    def _esperar_pagina_evento(self, timeout_s: float = 12.0) -> dict:
        fin = time.monotonic() + timeout_s
        ultimo = {}
        while time.monotonic() < fin:
            try:
                ultimo = self._page.evaluate(JS_LEER_CABECERA_CLOUDBET) or {}
            except Exception:
                ultimo = {}
            if ultimo.get("es_archivo"):
                return ultimo
            if ultimo.get("total_botones_cuota", 0) > 0 and (ultimo.get("titulo") or ultimo.get("equipos")):
                return ultimo
            _pausa(0.35)
        return ultimo

    def _buscar_y_clicar_opcion_en_evento(
        self,
        evento_esperado: str,
        objetivo: dict,
        sel_texto: str = "",
    ) -> tuple[dict | None, str]:
        self._expandir_mercados_cerrados()
        tabs = _tabs_para_objetivo(objetivo)
        tabs_a_probar = [None] + tabs
        hubo_suspendidas = False

        for tab_id in tabs_a_probar:
            if tab_id is not None:
                abierta = self._abrir_tab_cloudbet(tab_id)
                if not abierta:
                    continue

            try:
                opciones_raw = self._page.evaluate(JS_LEER_OPCIONES_CLOUDBET) or []
            except Exception:
                opciones_raw = []

            if not opciones_raw:
                continue

            habilitadas = [op for op in opciones_raw if not op.get("disabled") and op.get("cuota")]
            candidata = elegir_opcion_mercado(objetivo, habilitadas) if habilitadas else None

            if not candidata and opciones_raw:
                candidata_desh = elegir_opcion_mercado(objetivo, opciones_raw)
                if candidata_desh and candidata_desh.get("disabled"):
                    hubo_suspendidas = True
                continue

            if not candidata:
                continue

            idx = candidata.get("idx")
            sel_btn = f'button[data-test-id="odd-button"][data-cb-opt-idx="{idx}"]'
            loc = self._page.locator(sel_btn).first
            if loc.count() == 0:
                loc = self._page.locator(SEL_ODD_BUTTON).nth(int(idx))

            antes = {}
            try:
                antes = self._page.evaluate(JS_LEER_BETSLIP_CLOUDBET) or {}
            except Exception:
                antes = {}
            selecciones_antes = int(antes.get("selecciones") or 0)

            etiqueta_sel = candidata.get("etiqueta") or candidata.get("texto") or sel_texto
            self._iluminar_elemento(sel_btn, f"{etiqueta_sel} @ {candidata.get('cuota', '')}")
            loc.click(timeout=5000)
            _pausa(0.55)

            despues = {}
            try:
                despues = self._page.evaluate(JS_LEER_BETSLIP_CLOUDBET) or {}
            except Exception:
                despues = {}
            selecciones_despues = int(despues.get("selecciones") or 0)

            # Proteccion anti-toggle: si al clicar se vacio o bajo el boleto, re-clica una vez
            if selecciones_despues == 0 or selecciones_despues < selecciones_antes:
                log.info("Anti-toggle Cloudbet activado (%s -> %s); re-seleccionando cuota.", selecciones_antes, selecciones_despues)
                loc.click(timeout=5000)
                _pausa(0.55)
                try:
                    despues = self._page.evaluate(JS_LEER_BETSLIP_CLOUDBET) or {}
                except Exception:
                    pass

            if not despues.get("abierto"):
                try:
                    fab = self._page.locator(SEL_FAB_BETSLIP).first
                    if fab.count() > 0:
                        fab.click(timeout=2500)
                        _pausa(0.35)
                except Exception:
                    pass

            return candidata, ""

        if hubo_suspendidas:
            return None, "La cuota para esta selección está suspendida temporalmente en Cloudbet."
        return None, f"No encontré la selección '{sel_texto}' en los mercados visibles de '{evento_esperado}'."

    def _rellenar_monto_boleto(self, monto: float, es_combinada: bool) -> dict:
        if self._page is None:
            return {}
        if monto <= 0:
            try:
                return self._page.evaluate(JS_LEER_BETSLIP_CLOUDBET) or {}
            except Exception:
                return {}
        selectores = [SEL_STAKE_PARLAY, SEL_STAKE_INPUT] if es_combinada else [SEL_STAKE_INPUT, SEL_STAKE_PARLAY]
        texto_monto = f"{monto:.2f}".rstrip("0").rstrip(".") if "." in f"{monto:.2f}" else str(monto)

        for sel in selectores:
            try:
                cont = self._page.locator(sel).first
                if cont.count() == 0:
                    continue
                inp = cont.locator("input").first if cont.evaluate("el => el.tagName !== 'INPUT'") else cont
                if inp.count() == 0:
                    continue
                inp.click(timeout=3000)
                inp.fill("")
                inp.fill(texto_monto)
                inp.press("Tab")
                _pausa(0.35)
                return self._page.evaluate(JS_LEER_BETSLIP_CLOUDBET) or {}
            except Exception as exc:
                log.debug("No se pudo rellenar monto en %s: %s", sel, exc)
        try:
            return self._page.evaluate(JS_LEER_BETSLIP_CLOUDBET) or {}
        except Exception:
            return {}

    def _avisar(self, cb: Callable[[str], None] | None, msg: str) -> None:
        if cb:
            try:
                cb(msg)
            except Exception:
                pass

    def preparar_boleto(
        self,
        evento: str,
        seleccion: str,
        monto: float = 0.0,
        deporte: str = "",
        cuota_esperada: float | None = None,
        progreso_cb: Callable[[str], None] | None = None,
    ) -> dict:
        """
        Prepara una jugada simple o combinada en Cloudbet usando API + URL directa.
        Deja el monto lleno y resalta el boton final SIN hacer clic en apostar.
        """
        if not self.api.activo:
            return {
                "ok": False,
                "mensaje": "Falta configurar cloudbet_api_key en config.json (o CLOUDBET_API_KEY_RAW) para buscar partidos en Cloudbet.",
                "cuota_encontrada": None,
                "cuota_detectada": None,
            }

        patas = dividir_combinada(evento, seleccion)
        if not patas:
            return {
                "ok": False,
                "mensaje": "No recibí el partido ni la selección para preparar en Cloudbet.",
                "cuota_encontrada": None,
                "cuota_detectada": None,
            }

        es_combinada = len(patas) > 1
        ultima_url = ""
        ultimo_evento = evento
        cuota_detectada: float | None = None
        notas_api: list[str] = []

        for idx_pata, pata in enumerate(patas, start=1):
            ev_pata = pata["evento"]
            sel_pata = pata["seleccion"]

            self._avisar(progreso_cb, f"[1/4] Buscando '{ev_pata}' vía API de Cloudbet…")
            ev_api = self.api.buscar_evento(ev_pata, deporte=deporte, seleccion=sel_pata)
            if not ev_api or not ev_api.get("url_web"):
                return {
                    "ok": False,
                    "mensaje": f"No encontré el partido '{ev_pata}' activo ahora mismo en la API de Cloudbet.",
                    "cuota_encontrada": None,
                    "cuota_detectada": None,
                }

            ultimo_evento = ev_api.get("nombre") or ev_pata
            ultima_url = ev_api["url_web"]
            objetivo = interpretar_seleccion(sel_pata, ultimo_evento)

            try:
                ev_detalle = self.api.obtener_mercados_evento(ev_api["id"])
                cot = self.api.cotizar_seleccion_api(ev_detalle, objetivo)
                if cot.get("disponible_api") and cot.get("price"):
                    cuota_detectada = float(cot["price"])
                    notas_api.append(f"API pre-cotizó {cot['price']}")
            except Exception:
                pass

            self._avisar(progreso_cb, f"[2/4] Abriendo URL directa en Cloudbet: {ultimo_evento}…")
            try:
                if self._page is None:
                    self.abrir_cloudbet(ultima_url)
                else:
                    self._page.goto(ultima_url, wait_until="domcontentloaded", timeout=25000)
            except Exception as exc:
                if _es_error_navegador_cerrado(exc):
                    self._reiniciar_navegador()
                    self._page.goto(ultima_url, wait_until="domcontentloaded", timeout=25000)
                else:
                    return {
                        "ok": False,
                        "mensaje": f"Error abriendo Cloudbet para '{ultimo_evento}': {exc}",
                        "cuota_encontrada": cuota_detectada,
                        "cuota_detectada": cuota_detectada,
                    }

            self._mostrar_hud(
                f"Pata {idx_pata}/{len(patas)} · {ultimo_evento}",
                f"Buscando '{sel_pata}'…",
            )
            cab = self._esperar_pagina_evento()
            if cab.get("es_archivo"):
                return {
                    "ok": False,
                    "mensaje": f"El partido '{ultimo_evento}' ya finalizó o pasó a archivo en Cloudbet.",
                    "cuota_encontrada": None,
                    "cuota_detectada": None,
                }

            if cab.get("equipos"):
                pts_dom = puntaje_partido(ev_pata, cab["equipos"])
                if pts_dom < 0.35 and not ev_api.get("puntaje", 0) >= 0.7:
                    return {
                        "ok": False,
                        "mensaje": f"La página abierta ({' vs '.join(cab['equipos'])}) no coincide con '{ev_pata}'.",
                        "cuota_encontrada": None,
                        "cuota_detectada": None,
                    }

            self._avisar(progreso_cb, f"[3/4] Seleccionando '{sel_pata}' en Cloudbet…")
            opcion, err_opcion = self._buscar_y_clicar_opcion_en_evento(
                ultimo_evento,
                objetivo,
                sel_texto=sel_pata,
            )
            if not opcion:
                self._mostrar_hud("No se encontró la cuota", err_opcion, error=True)
                return {
                    "ok": False,
                    "mensaje": err_opcion,
                    "cuota_encontrada": cuota_detectada,
                    "cuota_detectada": cuota_detectada,
                    "url_partido": ultima_url,
                }

            if opcion.get("cuota"):
                cuota_detectada = float(opcion["cuota"])

        self._avisar(progreso_cb, f"[4/4] Llenando monto ${monto:.2f} en el boleto de Cloudbet…")
        estado_betslip = self._rellenar_monto_boleto(float(monto or 0), es_combinada=es_combinada)

        cuota_betslip = parsear_cuota_decimal(estado_betslip.get("cuota_texto"))
        if cuota_betslip and cuota_betslip > 1.0:
            cuota_detectada = cuota_betslip

        # Regla sagrada A001 / A010: iluminar boton final, NUNCA hacer clic en apostar
        self._iluminar_boton_final()
        traer_ventana_al_frente_mac()

        auth = self._sesion_parece_autenticada()
        requiere_login = auth is False
        cuota_txt = f" @ {cuota_detectada:.2f}" if cuota_detectada else ""
        if requiere_login:
            msg = (
                f"Jugada preparada en Cloudbet ({ultimo_evento}{cuota_txt}, ${monto:.2f}). "
                "Inicia sesión en la ventana de Cloudbet, revisa el boleto y dale a Realizar apuesta."
            )
        else:
            msg = (
                f"Listo en Cloudbet: {ultimo_evento}{cuota_txt} por ${monto:.2f}. "
                "Revisa tu boleto en Chrome y dale tú mismo a Realizar apuesta."
            )

        self._mostrar_hud("¡Jugada lista en Cloudbet!", msg)
        self.guardar_sesion()

        return {
            "ok": True,
            "mensaje": msg,
            "cuota_encontrada": cuota_detectada,
            "cuota_detectada": cuota_detectada,
            "retorno_estimado": estado_betslip.get("retorno_texto", ""),
            "url_partido": ultima_url,
            "evento_resuelto": ultimo_evento,
            "requiere_login": requiere_login,
            "notas_api": notas_api,
        }
