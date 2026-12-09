# -*- coding: utf-8 -*-
"""
LECTOR DE JUGADAS PARA HQ — bot independiente (no es ASIGNADORbot ni Luna; no se conecta a ellos).

Cada día, en la ventana horaria:
  1. Mira el grupo de WhatsApp (solo lee) y baja la captura NUEVA del autor de las jugadas.
  2. La lee con DeepSeek web varias veces (chat nuevo cada vez). Las lecturas tienen que coincidir.
  3. Busca el partido en ESPN (o TheSportsDB) y comprueba equipos y fecha.
  4. Sube a HQ: captura + 1.er mensaje de DeepSeek + datos del partido.
     «verificada» si todo cuadra; «dudosa» si no (los managers la revisan en HQ, no cuenta en las estadísticas).
  5. Cuando acaba el partido, pone el marcador y ganada / perdida / nula (solo si ESPN y TheSportsDB no se contradicen).

Uso:
  python lector.py login     -> abre el Chrome del lector (QR de WhatsApp + entrar en DeepSeek), una sola vez
  python lector.py una       -> una vuelta ahora (para probar)
  python lector.py foto RUTA -> lee una captura suelta (prueba sin WhatsApp; no sube nada)
  python lector.py           -> bucle diario (lo usa Iniciar_Lector.bat)
"""
import asyncio
import datetime as dt
import json
import os
import sys
import time

import comprobar
from subir import Supabase

AQUI = os.path.dirname(os.path.abspath(__file__))
DATOS = os.path.join(AQUI, "datos")                       # en .gitignore: perfil, fotos, registro
REGISTRO = os.path.join(DATOS, "jugadas.json")
CONFIG = os.path.join(AQUI, "config.json")                # en .gitignore
VERSION = open(os.path.join(AQUI, "VERSION"), encoding="utf-8").read().strip()


def log(msg):
    linea = "%s %s" % (dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), msg)
    print(linea, flush=True)
    try:
        os.makedirs(DATOS, exist_ok=True)
        with open(os.path.join(DATOS, "lector.log"), "a", encoding="utf-8") as f:
            f.write(linea + "\n")
    except Exception:
        pass


def cargar_config():
    base = os.path.join(AQUI, "config.example.json")
    with open(base, encoding="utf-8") as f:
        cfg = json.load(f)
    if os.path.exists(CONFIG):
        with open(CONFIG, encoding="utf-8") as f:
            cfg.update(json.load(f))
    return cfg


def cargar_registro():
    try:
        with open(REGISTRO, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []


def guardar_registro(lista):
    os.makedirs(DATOS, exist_ok=True)
    tmp = REGISTRO + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(lista, f, ensure_ascii=False, indent=1)
    os.replace(tmp, REGISTRO)


# ------------------------------------------------------------------ leer una captura
async def leer_varias(nav, page, foto, veces):
    """Lee la captura hasta `veces`+1 veces; para en cuanto dos lecturas coinciden."""
    lecturas, motivo = [], ""
    for i in range(veces + 1):
        try:
            txt = await nav.leer_captura(page, foto)
            lecturas.append(comprobar.partir(txt))
        except Exception as e:
            log("DeepSeek lectura %d: %s" % (i + 1, e))
            if "DS_SIN_SESION" in str(e):
                raise
        if len(lecturas) >= 2:
            elegida, motivo = comprobar.elegir_lectura(lecturas)
            if elegida:
                return elegida, "", len(lecturas)
    return (lecturas[0] if lecturas else None), (motivo or "DeepSeek no respondió"), len(lecturas)


async def procesar(nav, page, foto, wa_id, cfg):
    elegida, motivo, n = await leer_varias(nav, page, foto, int(cfg.get("lecturas") or 2))
    if not elegida:
        reg = {"estado": "dudosa", "dudas": [motivo], "local": "", "visitante": "", "mercado": "", "tipo": "otro",
               "linea": None, "mensaje": "", "liga": "", "fecha_partido": dt.date.today().isoformat()}
    else:
        reg = comprobar.revisar(elegida)
        if motivo:
            reg["estado"] = "dudosa"
            reg["dudas"] = [motivo] + reg["dudas"]
    reg.update(wa_id=wa_id, foto_local=foto, lecturas=n, creada=dt.datetime.now().astimezone().isoformat(timespec="seconds"),
               resultado="pendiente", subida=False, version_lector=VERSION)
    log("jugada %s: %s vs %s · %s %s → %s %s" % (wa_id, reg["local"], reg["visitante"], reg["tipo"], reg.get("linea") or "",
                                              reg["estado"], "; ".join(reg["dudas"])))
    return reg


# ------------------------------------------------------------------ subir / resultados
def fila_hq(r):
    campos = ("wa_id", "creada", "fecha_partido", "inicio", "local", "visitante", "liga", "mercado", "tipo", "linea",
              "mensaje", "estado", "dudas", "espn_id", "fuente_partido", "lecturas", "resultado", "marcador",
              "fuente_resultado", "version_lector")
    f = {k: r.get(k) for k in campos if k in r}
    f["captura"] = r.get("captura")
    return f


def subir_pendientes(sb):
    lista = cargar_registro()
    if not sb.activo:
        if any(not r.get("subida") for r in lista):
            log("Supabase sin configurar: las jugadas esperan en datos/jugadas.json")
        return
    cambio = False
    for r in lista:
        if r.get("subida"):
            continue
        try:
            if r.get("foto_local") and os.path.exists(r["foto_local"]) and not r.get("captura"):
                r["captura"] = sb.subir_captura(r["foto_local"], "%s/%s.jpg" % (r["fecha_partido"][:7], r["wa_id"].replace("/", "_")))
            sb.guardar(fila_hq(r))
            r["subida"] = True
            cambio = True
            log("subida a HQ: %s" % r["wa_id"])
        except Exception as e:
            log("no se pudo subir %s: %s" % (r.get("wa_id"), e))
    if cambio:
        guardar_registro(lista)


def revisar_resultados(sb):
    """Jugadas verificadas cuyo partido empezó hace más de 2 h y 15 min."""
    if not sb.activo:
        return
    try:
        pend = sb.pendientes_de_resultado()
    except Exception as e:
        log("resultados: %s" % e)
        return
    ahora = dt.datetime.now(dt.timezone.utc)
    for j in pend:
        try:
            ini = dt.datetime.fromisoformat(str(j.get("inicio")).replace("Z", "+00:00"))
        except Exception:
            continue
        if ahora - ini < dt.timedelta(hours=2, minutes=15):
            continue
        r = comprobar.resultado(j)
        if r:
            r["resuelta_en"] = ahora.isoformat(timespec="seconds")
            sb.poner_resultado(j["wa_id"], r)
            log("resultado %s vs %s: %s %s" % (j["local"], j["visitante"], r["marcador"], r["resultado"]))


# ------------------------------------------------------------------ vueltas
async def vuelta_whatsapp(cfg, nav):
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        br, page = await nav.abrir(pw, "https://web.whatsapp.com/")
        ctx = br.contexts[0]
        ds = next((p for p in ctx.pages if p.url.startswith("https://chat.deepseek.com")), None) or await ctx.new_page()
        # v0.1.1: sin sesión de DeepSeek NO se mira WhatsApp (si no, la captura quedaba «vista» y sin leer)
        if not await nav.deepseek_con_sesion(ds):
            log("DeepSeek sin sesión: no leo WhatsApp hasta que se entre en DeepSeek en el Chrome del lector")
            return {"ok": False, "error": "DS_SIN_SESION"}
        res = await nav.leer_whatsapp(page)
        if not res.get("ok"):
            log("WhatsApp: %s" % res.get("error"))
            return res
        log("WhatsApp: %s filas, %s del autor, %d nuevas" % (res["filas"], res["del_autor"], len(res["nuevas"])))
        if not res["nuevas"]:
            return res
        lista = cargar_registro()
        for n in res["nuevas"]:
            lista.append(await procesar(nav, ds, n["foto"], n["wa_id"], cfg))
            guardar_registro(lista)
        return res
        # ⛔ sin close(): el Chrome del lector se queda abierto (WhatsApp)


def en_ventana(cfg, h=None):
    h = dt.datetime.now().hour if h is None else h
    a, b = cfg.get("ventana_horas") or [7, 15]
    return a <= h < b


def hay_jugada_hoy():
    hoy = dt.date.today().isoformat()
    return any(str(r.get("creada", "")).startswith(hoy) for r in cargar_registro())


def una_vuelta(cfg, nav, sb, mirar_wa=True):
    if mirar_wa:
        try:
            asyncio.run(asyncio.wait_for(vuelta_whatsapp(cfg, nav), timeout=900))
        except Exception as e:
            log("vuelta WhatsApp: %s: %s" % (type(e).__name__, e))
    subir_pendientes(sb)
    revisar_resultados(sb)


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    cfg = cargar_config()
    from navegador import Navegador
    nav = Navegador(cfg, DATOS)
    sb = Supabase(cfg)
    modo = sys.argv[1] if len(sys.argv) > 1 else ""
    if modo == "login":
        print(json.dumps(nav.abrir_para_login(), ensure_ascii=False))
        return
    if modo == "foto":
        async def _f():
            from playwright.async_api import async_playwright
            async with async_playwright() as pw:
                br, page = await nav.abrir(pw, "https://chat.deepseek.com")
                return await procesar(nav, page, sys.argv[2], "prueba_" + str(int(time.time())), cfg)
        print(json.dumps(asyncio.run(_f()), ensure_ascii=False, indent=1))
        return
    if modo == "una":
        una_vuelta(cfg, nav, sb)
        return
    log("Lector de jugadas v%s en marcha (puerto Chrome %d, Supabase %s)" % (VERSION, nav.puerto, "sí" if sb.activo else "NO"))
    ultima = 0.0
    while True:
        h = dt.datetime.now().hour
        b = (cfg.get("ventana_horas") or [7, 15])[1]
        rescate = b <= h < b + 3 and not hay_jugada_hoy()      # si no llegó nada, sigue mirando 3 h más
        cada = int(cfg.get("cada_minutos") or 15) * 60
        mirar = (en_ventana(cfg) or rescate) and time.time() - ultima >= cada - 30
        if mirar:
            ultima = time.time()
        una_vuelta(cfg, nav, sb, mirar_wa=mirar)
        time.sleep(300)


if __name__ == "__main__":
    main()
