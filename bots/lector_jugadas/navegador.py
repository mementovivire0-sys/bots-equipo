# -*- coding: utf-8 -*-
"""
NAVEGADOR — WhatsApp Web (solo LEE) + DeepSeek web (gratis), en un Chrome PROPIO del lector.
Copiado y adaptado de ASIGNADORbot (jugada_dia.py). ASIGNADORbot NO se importa ni se toca.

⛔ Reglas (no romper):
  1. Chrome PROPIO: perfil en ~/.lector_jugadas/perfil_chrome y puerto propio (config «puerto_chrome»).
     NUNCA los puertos 9301, 9302 ni 9333: son los navegadores de ASIGNADORbot. Si el puerto
     está ocupado por otro Chrome, NO se conecta (podría ser el de otro bot).
  2. Es un Chrome NORMAL que se queda abierto y se usa por CDP: nunca launch_persistent_context
     (DeepSeek bloquea el login) ni cerrarlo (WhatsApp: riesgo de ban por abrir/cerrar).
  3. WhatsApp: SOLO LEE. Nunca escribe. La pestaña no se recarga ni se cierra.
  4. DeepSeek solo por su web (cero pagos). Cada lectura en un chat NUEVO (lecturas independientes).
"""
import asyncio
import base64
import datetime as dt
import json
import os
import subprocess
import sys
import time
import urllib.request

URL_WA = "https://web.whatsapp.com/"
URL_DS = "https://chat.deepseek.com/"
CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
PUERTOS_PROHIBIDOS = {9301, 9302, 9333}      # ASIGNADORbot
FOTO_MIN_BYTES = 20000                       # menos = miniatura borrosa: no se usa

# Prompt de Rafa (2026-12-03), TAL CUAL (el mismo de ASIGNADORbot). De la respuesta solo se usa el BLOQUE 1.
PROMPT_RAFA = (
    'Actúa como un experto en gestión de comunidades de pronósticos deportivos. Tu tarea es analizar la imagen de un ticket que te proporcionaré y generar exactamente 3 bloques de texto listos para copiar a WhatsApp/Telegram. '
    '🔍 INSTRUCCIONES DE EXTRACCIÓN: Lee la imagen y extrae: Equipos, Tipo de jugada (Over/Under/Ganador), Línea (el valor numérico) y el Monto jugado. '
    '🚫 REGLAS DE VOCABULARIO (ESTRICTO): Sustituye siempre estas palabras: "apuesta/apostar" ➡️ "jugada / realizar" "casa de apuestas" ➡️ "plataforma" "ganamos/ganancias" ➡️ "cerramos / resultados" "VIP" ➡️ "grupo" "retiro/retirar" ➡️ "movimiento / gestionar" "dinero" ➡️ "monto / saldo" '
    '📦 FORMATO DE ENTREGA (3 BLOQUES): BLOQUE 1: MENSAJE DE INVITACIÓN "¡Excelente! ✅ Todo listo para activarte el Grupo. Para que el sistema te valide y puedas ver tus resultados sin broncas, mete tus primeros $200 a esta jugada: ⚽️ [EQUIPO LOCAL] vs. [EQUIPO VISITANTE] 📈 Jugada: [TIPO DE JUGADA Y LÍNEA] ([explicación simple de la jugada]) Cuando quede lista, mándame la captura y te paso el acceso para que copies las próximas jugadas 😎👊" '
    'BLOQUE 2: MENSAJE DE LA JUGADA "Duro! Vamos a hacer la misma jugada de hace un momento: ⚽️️ [EQUIPO LOCAL] vs. [EQUIPO VISITANTE] 📈 Jugada: [TIPO DE JUGADA Y LÍNEA] ([explicación breve]) Cuando quede lista, mándame la captura 📥" '
    'BLOQUE 3: PASO A PASO (Máximo 9 pasos con emojis) Genera una guía numerada (1️⃣, 2️⃣...) que explique: Entrar a la plataforma, ir a Fútbol, buscar el partido específico, encontrar el mercado, seleccionar la opción, ingresar monto ($200 pesos) y enviar captura. Usa lenguaje simple. '
    '🛑 PROHIBICIONES ABSOLUTAS: Queda estrictamente prohibido incluir cualquier etiqueta del tipo "" o referencias a fuentes internas. La entrega debe ser 100% limpia, sin corchetes de citación ni metadatos adicionales de ningún tipo. '
    'ENTREGA FINAL: Presenta cada bloque en un contenedor individual fácil de copiar. No incluyas fechas ni horas. Mantén el formato de bloques continuos y agrega 1 saltos de línea extra entre pasos. Asegurate de dejar una linea de interineado entre todas las lineas'
)
PROMPT_EXTRA = (
    "\n\nINSTRUCCIÓN TÉCNICA FINAL (manda sobre lo del contenedor): escribe en TEXTO PLANO, "
    "sin bloques de código ni comillas alrededor. Pon cada bloque debajo de una línea que diga "
    "exactamente ===BLOQUE 1===, ===BLOQUE 2=== y ===BLOQUE 3===, sin títulos extra. "
    "Al final añade una línea ===DATOS=== y debajo UNA línea JSON con: "
    '{"local":"","visitante":"","liga":"","mercado":"(tal cual en la imagen)",'
    '"tipo":"over|under|ganador_local|ganador_visitante|empate|ambos_marcan|ambos_no|doble_local|doble_visitante|otro",'
    '"linea":numero_o_null,"goles":true_si_el_mercado_es_de_goles,"fecha":"AAAA-MM-DD o null si no se ve",'
    '"hora":"HH:MM o null si no se ve","monto":"(solo el número, sin símbolo de moneda)",'
    '"dudas":"equipo, mercado, selección, línea o fecha que NO se lea claro en la imagen; vacío si se leen bien"}. '
    'Los datos sí pueden llevar fecha y hora. En la línea JSON no escribas nunca el símbolo de dólar. '
    'Si algo de la imagen no se lee claro, NO lo adivines ni lo inventes: escríbelo en "dudas" '
    '(el monto y la liga no cuentan como dudas).'
)


class Navegador:
    def __init__(self, cfg, carpeta):
        self.cfg = cfg
        self.carpeta = carpeta
        self.puerto = int(cfg.get("puerto_chrome") or 9341)
        if self.puerto in PUERTOS_PROHIBIDOS:
            raise ValueError("puerto_chrome %s es de ASIGNADORbot: usa otro (p. ej. 9341)" % self.puerto)
        self.perfil = os.path.join(carpeta, "perfil_chrome")
        self.fotos = os.path.join(carpeta, "fotos")
        self.vistos = os.path.join(carpeta, "wa_vistos.json")
        self.intentos = os.path.join(carpeta, "wa_intentos.json")

    # ------------------------------------------------------------ Chrome propio
    def _http(self, ruta, metodo="GET"):
        req = urllib.request.Request("http://127.0.0.1:%d%s" % (self.puerto, ruta), method=metodo)
        return urllib.request.urlopen(req, timeout=5).read().decode("utf-8", "replace")

    def es_mio(self):
        """True si en el puerto hay un Chrome con NUESTRO perfil. Nunca nos conectamos a otro."""
        try:
            info = json.loads(self._http("/json/version"))
        except Exception:
            return None                      # no hay nada en el puerto
        try:
            pid = None
            out = subprocess.run(["netstat", "-ano"], capture_output=True, text=True, timeout=10).stdout
            for l in out.splitlines():
                p = l.split()
                if len(p) >= 5 and p[1].endswith(":%d" % self.puerto) and p[3] == "LISTENING":
                    pid = p[4]
                    break
            if pid:
                cmd = subprocess.run(["powershell", "-NoProfile", "-Command",
                                      "(Get-CimInstance Win32_Process -Filter 'ProcessId=%s').CommandLine" % pid],
                                     capture_output=True, text=True, timeout=15).stdout
                return os.path.normcase(self.perfil) in os.path.normcase(cmd)
        except Exception:
            pass
        return False                         # no se pudo comprobar: se trata como ajeno

    def lanzar(self, urls):
        os.makedirs(self.perfil, exist_ok=True)
        flags = 0x00000008 | 0x00000200      # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
        subprocess.Popen([CHROME_EXE, "--user-data-dir=%s" % self.perfil, "--remote-debugging-port=%d" % self.puerto,
                          "--no-first-run", "--no-default-browser-check",
                          "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows",
                          "--disable-renderer-backgrounding", "--disable-features=CalculateNativeWinOcclusion", *urls],
                         creationflags=flags, close_fds=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    async def abrir(self, pw, url_pref):
        mio = self.es_mio()
        if mio is False:
            raise RuntimeError("PUERTO_AJENO: en el puerto %d hay otro Chrome; cambia «puerto_chrome»" % self.puerto)
        if mio is None:
            self.lanzar([URL_WA, URL_DS])
            for _ in range(30):
                await asyncio.sleep(1)
                if self.es_mio():
                    break
            else:
                raise RuntimeError("CHROME_NO_ABRE")
            await asyncio.sleep(5)
        br = await self.conectar(pw)
        ctx = br.contexts[0]
        page = next((p for p in ctx.pages if p.url.startswith(url_pref)), None)
        return br, (page or await ctx.new_page())

    def reponer_pestana(self, prefijo):
        """Pestaña colgada -> se cierra y se abre otra igual (las sesiones siguen en el perfil).
        Una sola pestaña congelada bloquea connect_over_cdp entero (8 dic: pasó con WhatsApp y DeepSeek)."""
        try:
            for t in json.loads(self._http("/json/list")):
                if t.get("type") == "page" and t.get("url", "").startswith(prefijo):
                    self._http("/json/close/%s" % t["id"])
            self._http("/json/new?%s" % prefijo, metodo="PUT")
            return True
        except Exception:
            return False

    async def conectar(self, pw):
        """Como ASIGNADORbot: 25 s; si no, repone WhatsApp; luego DeepSeek; luego error."""
        for reponer in (None, URL_WA, URL_DS):
            if reponer:
                print("[LECTOR] Chrome no responde: repongo la pestaña %s" % reponer, file=sys.stderr)
                self.reponer_pestana(reponer)
                await asyncio.sleep(12)
            try:
                return await pw.chromium.connect_over_cdp("http://127.0.0.1:%d" % self.puerto, timeout=25000)
            except Exception:
                continue
        raise RuntimeError("CHROME_COLGADO")

    async def deepseek_con_sesion(self, page):
        try:
            await page.goto(URL_DS, wait_until="domcontentloaded", timeout=45000)
            await page.wait_for_selector("textarea", timeout=20000)
            return "sign_in" not in page.url
        except Exception:
            return False

    def abrir_para_login(self):
        """Abre (o añade pestañas a) el Chrome del lector para escanear el QR / entrar en DeepSeek."""
        mio = self.es_mio()
        if mio is False:
            return {"ok": False, "error": "PUERTO_AJENO"}
        self.lanzar([URL_WA, URL_DS])
        return {"ok": True, "msg": "Escanea el QR de WhatsApp (Dispositivos vinculados) y entra en DeepSeek. Deja ese Chrome abierto."}

    # ------------------------------------------------------------ WhatsApp (solo lee)
    async def leer_whatsapp(self, page):
        grupo, tel, nombre = self.cfg["grupo_whatsapp"], self.cfg.get("autor_telefono", ""), self.cfg.get("autor_nombre", "")
        if not page.url.startswith(URL_WA):
            try:
                await page.goto(URL_WA, wait_until="domcontentloaded", timeout=60000)
            except Exception:
                pass
        try:
            await page.wait_for_selector("#pane-side", timeout=90000)
        except Exception:
            qr = await page.locator('canvas[aria-label*="QR" i], div[data-ref] canvas, [data-testid="qrcode"]').count()
            return {"ok": False, "error": "WA_PIDE_QR" if qr else "WA_NO_CARGA"}
        await page.wait_for_timeout(4000)
        t = page.locator('#pane-side span[title="%s"]' % grupo)
        if await t.count() == 0:
            caja = page.locator('#side [contenteditable="true"], #side input[type="text"]').first
            await caja.click()
            await page.keyboard.type(grupo, delay=40)
            await page.wait_for_timeout(3000)
            t = page.locator('#pane-side span[title="%s"], #side span[title="%s"]' % (grupo, grupo))
        if await t.count() == 0:
            return {"ok": False, "error": "NO_GRUPO"}
        if not await page.locator('#main header span[title="%s"]' % grupo).count():
            try:
                await t.first.click(force=True, timeout=10000)
            except Exception:
                await page.bring_to_front()
                await t.first.click(timeout=15000)
        await page.wait_for_selector("#main", state="attached", timeout=20000)
        await page.wait_for_timeout(6000)
        for _ in range(3):
            await page.evaluate(_JS_ABAJO)
            await page.wait_for_timeout(1500)
        res = await page.evaluate(_JS_WA, [tel, nombre])
        try:
            with open(self.vistos, encoding="utf-8") as f:
                vistos, primera = set(json.load(f)), False
        except Exception:
            vistos, primera = set(), True
        try:
            with open(self.intentos, encoding="utf-8") as f:
                intentos = json.load(f)
        except Exception:
            intentos = {}
        os.makedirs(self.fotos, exist_ok=True)
        nuevas = []
        for x in [x for x in res["out"] if x["id"] not in vistos][-1:]:     # solo la más reciente sin ver
            fila = '#main div[data-id="%s"]' % x["id"]
            data = ""
            try:
                btn = page.locator('%s [aria-label="Abrir foto"], %s [aria-label="Open photo"]' % (fila, fila))
                if await btn.count():
                    await btn.first.dispatch_event("click")
                else:
                    await page.locator(fila + " img").last.click()
                for _ in range(4):
                    await page.wait_for_timeout(4000)
                    data = await page.evaluate(_JS_BAJAR, ["img", True])
                    if len(data) * 3 // 4 >= FOTO_MIN_BYTES:
                        break
            except Exception as e:
                print("[LECTOR] visor: %s" % e, file=sys.stderr)
            finally:
                await page.keyboard.press("Escape")
                await page.wait_for_timeout(1500)
            if len(data) * 3 // 4 < FOTO_MIN_BYTES:
                d2 = await page.evaluate(_JS_BAJAR, [fila + " img", False])
                data = d2 if len(d2) > len(data) else data
            if len(data) * 3 // 4 < FOTO_MIN_BYTES or not data.startswith("data:image"):
                intentos[x["id"]] = intentos.get(x["id"], 0) + 1
                if intentos[x["id"]] >= 3:
                    vistos.add(x["id"])
                continue
            vistos.add(x["id"])
            ruta = os.path.join(self.fotos, "wa_%s.jpg" % dt.datetime.now().strftime("%Y%m%d_%H%M%S"))
            with open(ruta, "wb") as f:
                f.write(base64.b64decode(data.split(",", 1)[1]))
            nuevas.append({"wa_id": x["id"], "hora": x["hora"], "foto": ruta})
        if primera:                          # la primera vez lo viejo no se procesa
            vistos |= {x["id"] for x in res["out"][:-1]}
        with open(self.vistos, "w", encoding="utf-8") as f:
            json.dump(sorted(vistos)[-500:], f)
        with open(self.intentos, "w", encoding="utf-8") as f:
            json.dump(intentos, f)
        return {"ok": True, "filas": res["filas"], "del_autor": len(res["out"]), "nuevas": nuevas}

    # ------------------------------------------------------------ DeepSeek web
    async def leer_captura(self, page, foto, espera_max=240):
        """Un chat NUEVO de DeepSeek con la foto + prompt. Devuelve el texto de la respuesta."""
        await page.goto(URL_DS, wait_until="domcontentloaded", timeout=45000)
        try:
            await page.wait_for_selector("textarea", timeout=25000)
        except Exception:
            raise RuntimeError("DS_SIN_SESION")
        antes = await page.locator(".ds-markdown").count()
        await page.set_input_files("input[type=file]", foto)
        await page.wait_for_timeout(6000)
        await page.fill("textarea", PROMPT_RAFA + PROMPT_EXTRA)
        await page.wait_for_timeout(800)
        await page.locator("textarea").press("Enter")
        t0, ultimo, quieto, reenviado = time.time(), None, 0, False
        while time.time() - t0 < espera_max:
            await page.wait_for_timeout(2500)
            if await page.locator(".ds-markdown").count() <= antes:
                if time.time() - t0 > 25 and not reenviado:
                    await page.locator("textarea").press("Enter")
                    reenviado = True
                continue
            txt = await page.locator(".ds-markdown").last.inner_text()
            if txt and txt == ultimo:
                quieto += 1
                if quieto >= 3:
                    return txt
            else:
                quieto, ultimo = 0, txt
        if ultimo:
            return ultimo
        raise RuntimeError("DS_SIN_RESPUESTA")


# Autor por la CABECERA de la burbuja (1.ª línea = nombre, 2.ª = teléfono); sin cabecera hereda el anterior.
_JS_WA = r"""([tel, nombre]) => {
  const NL = String.fromCharCode(10);
  const rows = [...document.querySelectorAll('#main div[data-id]')];
  let autor = '';
  const out = [];
  for (const r of rows) {
    const lineas = (r.innerText || '').split(NL).map(x => x.trim()).filter(x => x);
    const l1 = lineas[0] || '', l2 = lineas[1] || '';
    const tel2 = l2.replace(/[^0-9]/g, '');
    if (!lineas.length) { continue; }
    if ((nombre && l1.includes(nombre)) || (tel && l1.replace(/[^0-9]/g, '') === tel)) autor = 'si';
    else if (/^(\d+([.,]\d+)? ?[kKmM]B|\d{1,2}:\d{2}|Foto|Photo)$/.test(l1)) { /* hereda */ }
    else autor = (tel && tel2 === tel && l1.length < 40 && !/[.?!]$/.test(l1)) ? 'si' : (!tel && !nombre ? 'si' : 'otro');
    if (autor !== 'si') continue;
    const imgs = [...r.querySelectorAll('img')].filter(i =>
        ((i.src || '').startsWith('blob:') && i.naturalWidth > 150) ||
        (/^data:image\/(jpeg|jpg|png|webp)/.test(i.src || '') && i.naturalWidth >= 40));
    const btn = r.querySelector('[aria-label="Abrir foto"], [aria-label="Open photo"]');
    if (!imgs.length && !btn) continue;
    const horas = (r.innerText || '').match(/\b\d{1,2}:\d{2}\b/g) || [];
    out.push({id: r.getAttribute('data-id'), hora: horas.pop() || ''});
  }
  return {filas: rows.length, out};
}"""

_JS_ABAJO = r"""() => { const c = [...document.querySelectorAll('#main *')].find(e =>
  e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
  if (c) c.scrollTop = c.scrollHeight; }"""

_JS_BAJAR = r"""async ([sel, visor]) => {
  let imgs = [...document.querySelectorAll(sel)].filter(i => (i.src || '').startsWith('blob:') && i.naturalWidth >= 300);
  if (visor) imgs = imgs.filter(i => !i.closest('#main div[data-id]') && !i.closest('#side') && !i.closest('#pane-side'));
  const area = i => { const r = i.getBoundingClientRect(); return r.width * r.height; };
  imgs.sort((x, y) => area(y) - area(x));
  if (!imgs.length) return '';
  let b = null;
  try { b = await (await fetch(imgs[0].src)).blob(); } catch (e) { return ''; }
  return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
}"""
