# -*- coding: utf-8 -*-
"""
ANALISTA DE APUESTAS  (Telegram + IA)
------------------------------------
Escucha con TU cuenta de Telegram todos tus grupos/canales cuyo nombre diga
"apuesta" (configurable). Cada pronostico nuevo que llega:
  1. La IA lo lee (texto o captura del boleto) y saca partido, mercado y cuota.
  2. Busca las cuotas reales de las casas (si pusiste la clave de the-odds-api.com)
     y calcula la probabilidad justa sin el margen de la casa.
  3. La IA lo analiza (busca bajas, alineaciones, noticias) y estima la
     probabilidad real.
  4. Calcula el VALOR (probabilidad x cuota - 1) y publica el veredicto en tu
     canal privado "Analista de Picks IA": BUENA / SIN VALOR / NO APOSTAR,
     con stake sugerido.
Si el mismo pick lo pasan en varios grupos, no lo analiza dos veces: lo marca 🔁.

Comandos (escribelos en tu canal "Analista de Picks IA"):
   /top       los picks pendientes mas probables y los de mas valor
   /estado    como va el bot
   /grupos    que grupos esta escuchando
   /pausa     deja de analizar
   /reanuda   vuelve a analizar
"""
import asyncio
import datetime as dt
import json
import logging
import os
import re
import shutil
import sys
import time
import webbrowser

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

CARPETA = os.path.dirname(os.path.abspath(__file__))
DATOS = os.path.join(os.path.expanduser("~"), ".analista_apuestas")
os.makedirs(DATOS, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)s  %(message)s",
    handlers=[logging.FileHandler(os.path.join(CARPETA, "analista.log"), encoding="utf-8"),
              logging.StreamHandler(sys.stdout)])
logging.getLogger("telethon").setLevel(logging.WARNING)
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("analista")

import formato  # noqa: E402
from cuotas import Cuotas  # noqa: E402
from db import DB  # noqa: E402
from estadisticas import Estadisticas  # noqa: E402
from espejo import EspejoFlashscore  # noqa: E402
from puente_hq import PuenteHQ, construir_fila_senal, tocar_latido_local  # noqa: E402

RUTA_CFG = os.path.join(CARPETA, "config.json")
RUTA_CFG_EJEMPLO = os.path.join(CARPETA, "config.example.json")
RUTA_ESTADO = os.path.join(DATOS, "estado.json")
PALABRAS_PICK = ["vs", " v ", "@", "cuota", "over", "under", "mas de", "más de", "menos de", "handicap",
                 "hándicap", " ml", "gana", "ganador", "pick", "stake", "parley", "parlay", "combinada",
                 "btts", "ambos", "empate", "dnb", "total", "corner", "córner", "tarjeta", "1x", "x2",
                 "linea", "línea", "odds", "apuesta", "jugada", "fija", "unidad", "goles", "puntos",
                 "carreras", "sets", "juegos", "+1", "-1", "1.5", "2.5", "3.5"]


# ------------------------------------------------------------------ config
def cargar_config():
    ruta = RUTA_CFG if os.path.exists(RUTA_CFG) else RUTA_CFG_EJEMPLO
    with open(ruta, "r", encoding="utf-8") as f:
        lineas = [l for l in f.read().splitlines() if not l.strip().startswith("//")]
    cfg = json.loads("\n".join(lineas))
    # Variables de entorno para despliegue 24/7 en la nube (tienen prioridad si están definidas)
    mapa_env = {
        "GEMINI_API_KEY": "gemini_api_key",
        "OPENROUTER_API_KEY": "openrouter_api_key",
        "ANTHROPIC_API_KEY": "anthropic_api_key",
        "ODDS_API_KEY": "odds_api_key",
        "SUPABASE_URL": "supabase_url",
        "SUPABASE_SERVICE_ROLE_KEY": "supabase_service_key",
        "TELEGRAM_API_ID": "telegram_api_id",
        "TELEGRAM_API_HASH": "telegram_api_hash",
    }
    for env_k, cfg_k in mapa_env.items():
        val = (os.environ.get(env_k) or "").strip()
        if val:
            cfg[cfg_k] = val
    return cfg


def guardar_clave(nombre, valor):
    """Escribe una clave en config.json sin tocar los comentarios."""
    with open(RUTA_CFG, "r", encoding="utf-8") as f:
        txt = f.read()
    txt = re.sub(r'("%s"\s*:\s*)"[^"]*"' % re.escape(nombre),
                 lambda m: m.group(1) + json.dumps(valor), txt, count=1)
    with open(RUTA_CFG, "w", encoding="utf-8") as f:
        f.write(txt)


def pedir_claves(cfg):
    if not any((cfg.get(k) or "").strip() for k in ("anthropic_api_key", "gemini_api_key", "openrouter_api_key")):
        print("\n" + "=" * 66)
        print("  FALTA LA CLAVE DE LA IA (Google Gemini, GRATIS) - una sola vez")
        print("=" * 66)
        print("  1) Se abre Google AI Studio en tu navegador (entra con tu Gmail).")
        print("  2) Pulsa 'Create API key' / 'Crear clave de API' y copiala")
        print("     (empieza con AIza...). No pide tarjeta.")
        print("  3) Pegala aqui con clic derecho y pulsa Enter.")
        print("  (Si prefieres la de pago de openrouter.ai, que empieza con sk-or-, pegala igual.)\n")
        try:
            webbrowser.open("https://aistudio.google.com/apikey")
        except Exception:
            pass
        while True:
            k = input("Clave de Gemini: ").strip().strip('"')
            if (k.startswith("AIza") or k.startswith("AQ.")) and len(k) > 30:
                guardar_clave("gemini_api_key", k)
                cfg["gemini_api_key"] = k
                break
            if k.startswith("sk-or-"):
                guardar_clave("openrouter_api_key", k)
                cfg["openrouter_api_key"] = k
                break
            if k.startswith("sk-ant"):
                guardar_clave("anthropic_api_key", k)
                cfg["anthropic_api_key"] = k
                break
            print("  Esa no parece la clave (debe empezar con AIza, AQ. o sk-or-). Intenta otra vez.")
        print("  OK, guardada.\n")

    est = leer_estado()
    if False:  # la clave de cuotas se pone en config.json (opcional), sin preguntar
        print("\n" + "=" * 66)
        print("  OPCIONAL: clave GRATIS de cuotas reales (the-odds-api.com)")
        print("=" * 66)
        print("  Con ella el bot compara la cuota del tipster con las casas y")
        print("  calcula la probabilidad justa. Se abre la pagina: pon tu email")
        print("  en el plan FREE, te llega la clave al correo y la pegas aqui.")
        print("  Si no la quieres ahora, solo pulsa Enter.\n")
        try:
            webbrowser.open("https://the-odds-api.com/#get-access")
        except Exception:
            pass
        k = input("Clave de the-odds-api (o Enter para saltar): ").strip().strip('"')
        if k:
            guardar_clave("odds_api_key", k)
            cfg["odds_api_key"] = k
        est["odds_preguntado"] = True
        guardar_estado(est)
    return cfg


def leer_estado():
    try:
        with open(RUTA_ESTADO, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def guardar_estado(est):
    with open(RUTA_ESTADO, "w", encoding="utf-8") as f:
        json.dump(est, f, ensure_ascii=False, indent=1)


def norm(s):
    return formato._sin_acentos(s).upper()


def parece_pick(texto):
    t = " %s " % (texto or "").lower()
    if len(t.strip()) < 6:
        return False
    if re.search(r"\b\d+[.,]\d{1,2}\b|[+-]\d{3}\b", t):
        return True
    return any(p in t for p in PALABRAS_PICK)


# ------------------------------------------------------------------ sesion de Telegram
def preparar_sesion():
    """Reusa la sesion de Telegram que ya tiene el copiador (asi no pide codigo)."""
    destino = os.path.join(DATOS, "sesion_usuario.session")
    if os.path.exists(destino) or os.path.exists(os.path.join(DATOS, "no_copiar_sesion")):
        return
    for origen in [os.path.join(os.path.expanduser("~"), ".copiador_mt5", "sesion_usuario.session")]:
        if os.path.exists(origen):
            try:
                shutil.copy2(origen, destino)
                log.info("Reuso la sesion de Telegram del copiador.")
                return
            except Exception as ex:
                log.warning("No pude copiar la sesion: %s", ex)


def api_telegram(cfg=None):
    """Usa el mismo API_ID/API_HASH que ya tiene el bot Abridor en esta PC (o en config.json)."""
    if cfg and cfg.get("telegram_api_id") and cfg.get("telegram_api_hash"):
        return int(cfg["telegram_api_id"]), str(cfg["telegram_api_hash"]).strip()
    rutas = [
        os.path.join(os.path.dirname(CARPETA), "abridor_bot_OpitohdBot", "config.py"),
        os.path.join(os.path.expanduser("~"), "bots", "abridor_bot_OpitohdBot", "config.py"),
    ]
    for otro in rutas:
        if os.path.exists(otro):
            txt = open(otro, encoding="utf-8", errors="ignore").read()
            a = re.search(r"^TELETHON_API_ID\s*=\s*(\d+)", txt, re.M)
            h = re.search(r"^TELETHON_API_HASH\s*=\s*['\"]([0-9a-f]+)['\"]", txt, re.M)
            if a and h:
                return int(a.group(1)), h.group(1)
    return None, None


async def login_con_qr(cliente):
    from telethon.errors import SessionPasswordNeededError
    try:
        import qrcode
    except ImportError:
        qrcode = None
    qr = await cliente.qr_login()
    while True:
        print("\n" + "=" * 60)
        print("  INICIAR SESION EN TELEGRAM CON QR (una sola vez)")
        print("  Telefono > Telegram > Ajustes > Dispositivos > Conectar dispositivo")
        print("=" * 60)
        if qrcode:
            q = qrcode.QRCode(border=2)
            q.add_data(qr.url)
            q.print_ascii(invert=True)
        else:
            print("Link:", qr.url)
        try:
            await qr.wait(timeout=30)
            break
        except asyncio.TimeoutError:
            await qr.recreate()
        except SessionPasswordNeededError:
            while True:
                clave = input("Contrasena de verificacion en 2 pasos de Telegram: ")
                try:
                    await cliente.sign_in(password=clave)
                    break
                except Exception as ex:
                    print("No funciono (%s). Intenta otra vez." % ex)
            break
    print("\n*** Sesion iniciada. No la vuelve a pedir. ***\n")


# ------------------------------------------------------------------ una sola ventana
def cerrar_ventanas_viejas():
    """Cierra otras ventanas de este bot (si se abrio dos veces, gana la mas nueva)."""
    if os.name != "nt":
        return
    import subprocess
    try:
        ps = ("Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine "
              "| ConvertTo-Json -Compress")
        out = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True,
                             text=True, timeout=60).stdout
        procs = json.loads(out or "[]")
        padre = {p["ProcessId"]: p["ParentProcessId"] for p in procs}
        mios, pid = set(), os.getpid()
        while pid and pid not in mios:
            mios.add(pid)
            pid = padre.get(pid)
        carpeta = CARPETA.lower()
        for p in procs:
            cl = (p.get("CommandLine") or "").lower()
            if p["ProcessId"] in mios or (p.get("Name") or "").lower() != "cmd.exe":
                continue
            if carpeta in cl and ("iniciar_bot" in cl or "instalar" in cl):
                subprocess.run(["taskkill", "/PID", str(p["ProcessId"]), "/T", "/F"], capture_output=True)
                log.info("Cerre una ventana vieja del bot (PID %s).", p["ProcessId"])
    except Exception as ex:
        log.warning("No pude revisar ventanas viejas: %s", ex)


# ------------------------------------------------------------------ main
async def main():
    from telethon import TelegramClient, events, utils
    from telethon.tl.functions.channels import CreateChannelRequest
    from zoneinfo import ZoneInfo

    cerrar_ventanas_viejas()
    cfg = pedir_claves(cargar_config())
    tz = ZoneInfo(cfg.get("zona_horaria") or "America/Caracas")

    if (cfg.get("anthropic_api_key") or "").strip():
        from ia import IA, SinCredito
        ia = IA(cfg["anthropic_api_key"].strip(), cfg.get("modelo_extraer", "claude-haiku-5-5"),
                cfg.get("modelo_analizar", "claude-sonnet-5-5"), cfg.get("busquedas_web_por_pick", 3))
        motor = "Claude"
    elif (cfg.get("openrouter_api_key") or "").strip():
        from ia_openrouter import IA, SinCredito
        ia = IA(cfg["openrouter_api_key"].strip(),
                cfg.get("modelo_extraer_openrouter", "anthropic/claude-haiku-5.5"),
                cfg.get("modelo_analizar_openrouter", "anthropic/claude-sonnet-5.5"),
                cfg.get("busquedas_web_por_pick", 3))
        motor = "Claude via OpenRouter"
    else:
        from ia_gemini import IA, SinCredito
        ia = IA(cfg["gemini_api_key"].strip(), cfg.get("modelo_extraer_gemini", "gemini-3.1-flash-lite"),
                cfg.get("modelo_analizar_gemini", "gemini-3.5-flash"), cfg.get("busquedas_web_por_pick", 3),
                cfg.get("modelo_buscar_gemini", "gemini-2.5-flash"))
        motor = "Gemini (gratis)"
    log.info("IA: %s", motor)
    cuotas = Cuotas(cfg.get("odds_api_key"), cfg.get("region_cuotas", "eu"))
    stats = Estadisticas()
    db = DB(os.path.join(DATOS, "picks.db"))
    est = leer_estado()
    try:
        version_bot = open(os.path.join(CARPETA, "VERSION"), encoding="utf-8").read().strip()
    except OSError:
        version_bot = "1.1.0"
    puente = PuenteHQ(cfg, version=version_bot)
    espejo = EspejoFlashscore(puente, cfg)   # datos de Flashscore vía HQ Espejo (v1.6.0)

    api_id, api_hash = api_telegram(cfg)
    if not api_id:
        print("\nNo encontre el API_ID/API_HASH de Telegram (del bot Abridor o TELEGRAM_API_ID).")
        if sys.stdin.isatty():
            input("Enter para salir...")
        return
    from telethon.errors import AuthKeyDuplicatedError, AuthKeyUnregisteredError
    from telethon.sessions import StringSession
    sesion_str = (os.environ.get("TELEGRAM_SESSION_STRING") or "").strip()
    if not sesion_str:
        preparar_sesion()
    ruta_ses = os.path.join(DATOS, "sesion_usuario")
    print("\nConectando a Telegram...\n")
    for intento in range(2):
        sesion_obj = StringSession(sesion_str) if sesion_str else ruta_ses
        cliente = TelegramClient(sesion_obj, api_id, api_hash)
        try:
            await cliente.connect()
            if not await cliente.is_user_authorized():
                if sesion_str:
                    log.error("TELEGRAM_SESSION_STRING invalida o revocada. Regenerala con generar_sesion.py.")
                    return
                await login_con_qr(cliente)
            yo = await cliente.get_me()
            break
        except (AuthKeyDuplicatedError, AuthKeyUnregisteredError) as ex:
            if sesion_str:
                log.error("TELEGRAM_SESSION_STRING rechazada (%s). Regenerala con generar_sesion.py.", ex)
                return
            log.warning("La sesion copiada no sirve (%s). Inicio una propia con QR.", ex)
            await cliente.disconnect()
            try:
                os.remove(ruta_ses + ".session")
            except OSError:
                pass
            with open(os.path.join(DATOS, "no_copiar_sesion"), "w") as f:
                f.write("1")
    else:
        return
    log.info("Telegram conectado como %s (%s)", yo.first_name, yo.id)

    # --- canal propio
    dialogos = [d async for d in cliente.iter_dialogs()]
    canal = None
    if est.get("canal_id"):
        canal = next((d.entity for d in dialogos if d.id == est["canal_id"]), None)
    if canal is None:
        r = await cliente(CreateChannelRequest(
            title=cfg.get("nombre_canal") or "🎯 Analista de Picks IA",
            about="Analisis automatico de los pronosticos de tus grupos: probabilidad, valor y stake.",
            broadcast=True))
        canal = r.chats[0]
        est["canal_id"] = utils.get_peer_id(canal)
        guardar_estado(est)
        log.info("Canal creado: %s", est["canal_id"])
        await asyncio.sleep(2)
    canal_id = est["canal_id"]

    # --- canal de picks propios
    canal_propios_id = None
    nuevo_propios = False
    if cfg.get("picks_propios", True):
        if est.get("canal_propios_id") and any(d.id == est["canal_propios_id"] for d in dialogos):
            canal_propios_id = est["canal_propios_id"]
        else:
            r = await cliente(CreateChannelRequest(
                title=cfg.get("nombre_canal_propios") or "🧠 Picks Propios IA",
                about="Picks que el bot investiga y elige por su cuenta, con registro de resultados.",
                broadcast=True))
            canal_propios_id = est["canal_propios_id"] = utils.get_peer_id(r.chats[0])
            guardar_estado(est)
            nuevo_propios = True
            log.info("Canal de picks propios creado: %s", canal_propios_id)
            await asyncio.sleep(2)

    # --- grupo con temas ("subcanales")
    from telethon.tl.functions.messages import CreateForumTopicRequest, SendMessageRequest
    from telethon.tl.types import InputReplyToMessage
    foro_id, temas = None, {}
    TEMAS = [("ia", "🧠 Apuestas IA"), ("grupos", "👥 Apuestas Grupos"), ("ganadas_ia", "✅ Ganadas IA"),
             ("ganadas_grupos", "✅ Ganadas Grupos")]
    if cfg.get("usar_grupo_con_temas", True):
        try:
            if est.get("foro_id") and any(d.id == est["foro_id"] for d in dialogos):
                foro_id, temas = est["foro_id"], est.get("temas", {})
            else:
                r = await cliente(CreateChannelRequest(
                    title=cfg.get("nombre_grupo_temas") or "📊 Apuestas IA", megagroup=True, forum=True,
                    about="Analisis de apuestas: picks de la IA, picks de tus grupos y resultados."))
                foro_id = est["foro_id"] = utils.get_peer_id(r.chats[0])
                est["temas"] = temas = {}
                guardar_estado(est)
                log.info("Grupo con temas creado: %s", foro_id)
                await asyncio.sleep(2)
            for clave, titulo in TEMAS:
                if clave not in temas:
                    r = await cliente(CreateForumTopicRequest(peer=foro_id, title=titulo))
                    tid = next((u.message.id for u in getattr(r, "updates", []) if getattr(u, "message", None)), None)
                    if tid:
                        temas[clave] = tid
                        est["temas"] = temas
                        guardar_estado(est)
                    await asyncio.sleep(1)
        except Exception as ex:
            log.exception("No pude crear el grupo con temas: %s", ex)
            foro_id = None

    # --- grupos fuente
    fuentes = {}      # chat_id -> nombre
    entidades = {}    # chat_id -> entity

    async def ids_de_carpetas():
        """Chats dentro de tus CARPETAS de Telegram cuyo nombre tenga la palabra (ej. carpeta 'Apuestas')."""
        from telethon.tl.functions.messages import GetDialogFiltersRequest
        palabras = [norm(p) for p in cfg.get("palabras_grupos", ["APUESTA"]) if p]
        ids, nombres = set(), []
        try:
            r = await cliente(GetDialogFiltersRequest())
            for f in getattr(r, "filters", r) or []:
                titulo = getattr(f, "title", None)
                titulo = getattr(titulo, "text", titulo) or ""
                if not titulo or not any(p in norm(titulo) for p in palabras):
                    continue
                nombres.append(titulo)
                for peer in list(getattr(f, "include_peers", []) or []) + list(getattr(f, "pinned_peers", []) or []):
                    try:
                        ids.add(utils.get_peer_id(peer))
                    except Exception:
                        pass
        except Exception as ex:
            log.warning("No pude leer las carpetas de Telegram: %s", ex)
        if nombres:
            log.info("Carpetas de Telegram usadas: %s (%d chats)", ", ".join(nombres), len(ids))
        return ids

    catalogo_chats = {}  # chat_id -> {"id": int, "nombre": str, "tipo": str, "avatar_url": str|None}
    avatares_grupos = {}  # chat_id -> url o ""

    async def asegurar_avatar(chat_id, entity):
        if not puente.activo or chat_id in avatares_grupos:
            return avatares_grupos.get(chat_id) or None
        avatares_grupos[chat_id] = ""
        try:
            foto = await cliente.download_profile_photo(entity, file=bytes)
            if foto:
                url = await asyncio.to_thread(puente.subir_avatar_grupo, chat_id, foto)
                if url:
                    avatares_grupos[chat_id] = url
                    if chat_id in catalogo_chats:
                        catalogo_chats[chat_id]["avatar_url"] = url
                    return url
        except Exception as ex:
            log.debug("Sin avatar para %s: %s", chat_id, ex)
        return None

    async def escanear(dlgs, ids_hq=None):
        env_palabras = [p.strip() for p in (os.environ.get("PALABRAS_GRUPOS") or "").split(",") if p.strip()]
        palabras = [norm(p) for p in (env_palabras or cfg.get("palabras_grupos", ["APUESTA"])) if p]
        excluir = [norm(p) for p in cfg.get("excluir_grupos", []) if p]
        ids_extra = set(ids_hq or [])
        for raw_id in (os.environ.get("GRUPOS_IDS") or "").split(","):
            raw_id = raw_id.strip()
            if raw_id:
                try:
                    ids_extra.add(int(raw_id))
                except ValueError:
                    pass
        for raw_id in cfg.get("grupos_ids", []) or []:
            try:
                ids_extra.add(int(raw_id))
            except (TypeError, ValueError):
                pass
        propios_nombres = {
            norm(cfg.get("nombre_grupo_temas") or "📊 Apuestas IA"),
            norm(cfg.get("nombre_canal") or "🎯 Analista de Picks IA"),
            norm(cfg.get("nombre_canal_propios") or "🧠 Picks Propios IA"),
            norm("Apuestas IA"),
            norm("Analista de Picks IA"),
            norm("Picks Propios IA"),
        }
        de_carpeta = await ids_de_carpetas()
        nuevos = {}
        for d in dlgs:
            if d.id in (canal_id, canal_propios_id, foro_id) or not (d.is_group or d.is_channel):
                continue
            n = norm(d.name)
            if any(pn and pn in n for pn in propios_nombres):
                continue
            catalogo_chats[d.id] = {
                "id": d.id,
                "nombre": d.name or str(d.id),
                "tipo": "Canal" if d.is_channel and not d.is_group else "Grupo",
                "avatar_url": avatares_grupos.get(d.id) or None,
            }
            coincide = (d.id in ids_extra) or (d.id in de_carpeta) or any(p in n for p in palabras)
            if coincide and not any(x in n for x in excluir):
                nuevos[d.id] = d.name
                entidades[d.id] = d.entity
                await asegurar_avatar(d.id, d.entity)
        return nuevos

    with open(os.path.join(CARPETA, "mis_chats.txt"), "w", encoding="utf-8") as f:
        for d in dialogos:
            if d.is_group or d.is_channel:
                f.write("%s\t%s\n" % (d.id, d.name))
    fuentes.update(await escanear(dialogos))

    async def publicar(texto, responder_a=None, chat=None):
        chat = chat or canal_id
        try:
            return await cliente.send_message(chat, texto, parse_mode="html", link_preview=False,
                                              reply_to=responder_a)
        except Exception as ex:
            log.error("No pude publicar en el canal: %s", ex)
            try:
                return await cliente.send_message(chat, re.sub(r"<[^>]+>", "", texto), link_preview=False)
            except Exception:
                return None

    publicar_en = publicar

    class _Enviado:
        def __init__(self, i):
            self.id = i

    async def enviar(tema, texto, responder_a=None):
        """Publica en un tema del grupo (general, ia, grupos, ganadas_ia, ganadas_grupos)."""
        if not foro_id:
            chat = canal_propios_id if tema in ("ia", "ganadas_ia") and canal_propios_id else canal_id
            return await publicar(texto, responder_a, chat=chat)
        top = temas.get(tema)
        try:
            msg, ents = await cliente._parse_message_text(texto, "html")
            rt = None
            if responder_a:
                rt = InputReplyToMessage(reply_to_msg_id=responder_a, top_msg_id=top)
            elif top:
                rt = InputReplyToMessage(reply_to_msg_id=top)
            r = await cliente(SendMessageRequest(peer=foro_id, message=msg, entities=ents or None,
                                                 no_webpage=True, reply_to=rt))
            for u in getattr(r, "updates", []) or []:
                m = getattr(u, "message", None)
                if m is not None and getattr(m, "id", None):
                    return _Enviado(m.id)
            return _Enviado(getattr(r, "id", None))
        except Exception as ex:
            log.error("No pude publicar en el tema %s: %s", tema, ex)
            return None

    async def publicar_propio(texto, responder_a=None):
        return await enviar("ia", texto, responder_a)

    async def ganada_ia(texto):
        return await enviar("ganadas_ia", texto)

    async def ganada_grupo(texto):
        return await enviar("ganadas_grupos", texto)

    async def responder_grupo(texto, responder_a=None):
        return await enviar("grupos", texto, responder_a)

    def lista_grupos():
        return "\n".join("• %s" % formato.e(n) for n in sorted(fuentes.values())) or "(ninguno)"

    try:
        n = dt.datetime.now(tz)
        prueba = await ia.extraer("Real Madrid vs Barcelona, mas de 2.5 goles @1.85", [], [],
                                  n.strftime("%Y-%m-%d %H:%M"))
        estado_ia = "✅ responde" if prueba else "⚠️ responde pero no entendio la prueba"
    except Exception as ex:
        estado_ia = "❌ ERROR: %s" % str(ex)[:200]
    log.info("Prueba de la IA: %s", estado_ia)
    inicio_txt = ["🤖 <b>Analista de apuestas encendido</b>",
                  "Escuchando %d grupo(s):" % len(fuentes), lista_grupos(), "",
                  "IA: %s %s" % (motor, formato.e(estado_ia)),
                  "Cuotas reales: %s" % ("✅ activadas" if cuotas.activo else "❌ sin clave de the-odds-api (opcional)"),
                  "Picks propios: %s" % ("✅ canal aparte, a las " + ", ".join(cfg.get("propios_horas", []))
                                         if canal_propios_id else "❌ desactivados"),
                  "Comandos aqui: /top /estado /grupos /pausa /reanuda /generar /record /tipsters /calibracion"]
    if not fuentes:
        inicio_txt.append("\n⚠️ No encontre grupos ni carpetas con %s en el nombre. Pon la palabra correcta en "
                          "palabras_grupos (config.json). La lista de tus chats esta en mis_chats.txt"
                          % ", ".join(cfg.get("palabras_grupos", [])))
    await enviar("general", "\n".join(inicio_txt))
    if foro_id and not est.get("aviso_mudanza"):
        for c_ in (canal_id, canal_propios_id):
            if c_:
                await publicar("📦 A partir de ahora publico todo en el grupo <b>%s</b>, ordenado por temas: "
                               "Apuestas IA, Apuestas Grupos, Ganadas IA y Ganadas Grupos."
                               % formato.e(cfg.get("nombre_grupo_temas") or "📊 Apuestas IA"), chat=c_)
        est["aviso_mudanza"] = True
        guardar_estado(est)
    log.info("Escuchando: %s", ", ".join(fuentes.values()))

    sem = asyncio.Semaphore(1 if motor.startswith("Gemini") else 2)
    aviso_credito = {"t": 0}

    def ahora_txt():
        n = dt.datetime.now(tz)
        return "%s %s (%s)" % (formato.DIAS[n.weekday()], n.strftime("%Y-%m-%d %H:%M"), cfg.get("zona_horaria"))

    def link_de(chat_id, msg_id):
        ent = entidades.get(chat_id)
        if ent is None:
            return None
        user = getattr(ent, "username", None)
        if user:
            return "https://t.me/%s/%s" % (user, msg_id)
        if chat_id < 0 and str(chat_id).startswith("-100"):
            return "https://t.me/c/%s/%s" % (str(chat_id)[4:], msg_id)
        return None

    async def avisar_credito(ex):
        log.error("IA sin credito / clave invalida: %s", ex)
        if time.time() - aviso_credito["t"] > 3600:
            aviso_credito["t"] = time.time()
            await enviar("general", "⚠️ <b>La IA no responde: clave invalida o sin saldo.</b>\n"
                           "Revisa la clave en config.json (Editar_Config.bat). Mientras tanto no puedo analizar.")

    # --- procesar mensajes
    async def procesar(msgs, chat_id, recuperado=False):
        m0 = msgs[0]
        if leer_estado().get("pausado"):
            return
        edad = (dt.datetime.now(dt.timezone.utc) - m0.date).total_seconds()
        if edad > (float(cfg.get("recuperar_horas", 12)) * 3600 if recuperado else 1800):
            return
        if not db.marcar_visto(chat_id, m0.id):
            return
        texto = "\n".join(m.message for m in msgs if getattr(m, "message", None)).strip()
        fotos = [m for m in msgs if getattr(m, "photo", None)][:4]
        if not fotos and not parece_pick(texto):
            return
        grupo = fuentes.get(chat_id, str(chat_id))
        try:
            snd = await m0.get_sender()
            tipster = utils.get_display_name(snd) if snd else grupo
        except Exception:
            tipster = grupo
        tipster = tipster or grupo

        async with sem:
            imagenes = []
            for m in fotos:
                try:
                    b = await cliente.download_media(m, file=bytes)
                    if b and len(b) < 4_500_000:
                        imagenes.append(b)
                except Exception as ex:
                    log.warning("No pude bajar la foto: %s", ex)
            try:
                deps = await cuotas.deportes()
                picks = await ia.extraer(texto, imagenes, deps, ahora_txt())
            except SinCredito as ex:
                db.desmarcar_visto(chat_id, m0.id)
                await avisar_credito(ex)
                return
            except Exception as ex:
                # la IA fallo (saturada, sin internet...): lo dejo pendiente para reintentarlo luego
                db.desmarcar_visto(chat_id, m0.id)
                log.warning("No pude leer el mensaje %s de %s (%s); lo reintento luego.", m0.id, fuentes.get(chat_id), ex)
                return
            if not picks:
                log.info("Sin pronosticos en el mensaje %s de %s.", m0.id, grupo)
                return
            log.info("%d pick(s) de %s en %s", len(picks), tipster, grupo)
            nota = None
            if recuperado:
                nota = "⏪ Recuperado: lo pasaron hace %s" % (
                    "%d min" % (edad // 60) if edad < 3600 else "%.1f h" % (edad / 3600))
            fallo = False
            for pick in picks:
                try:
                    await analizar_pick(pick, chat_id, m0, grupo, tipster, texto, nota)
                except SinCredito as ex:
                    db.desmarcar_visto(chat_id, m0.id)
                    await avisar_credito(ex)
                    return
                except Exception as ex:
                    fallo = True
                    log.exception("Error analizando pick: %s", ex)
            if fallo:
                db.desmarcar_visto(chat_id, m0.id)   # se reintenta en el proximo repaso

    async def analizar_pick(pick, chat_id, m0, grupo, tipster, texto, nota=None):
        clave = formato.clave_pick(pick)
        previo = db.buscar_clave(clave)
        fuente = "%s (%s)" % (tipster, grupo)
        if previo and previo["chat_id"] == chat_id and previo["msg_id"] == m0.id:
            return   # ya analizado (reintento del mismo mensaje)
        if previo:
            n, _ = db.sumar_repeticion(previo["id"], fuente)
            await enviar("grupos", "🔁 <b>%s</b> también pasó este pick en <b>%s</b> (ya van %d).\n%s %s — %d%%" % (
                formato.e(tipster), formato.e(grupo), n, formato.CORTO.get(previo["veredicto"], ""),
                formato.e(previo["seleccion"]), round((previo["prob"] or 0) * 100)),
                responder_a=previo["canal_msg_id"])
            return

        hoy0 = dt.datetime.now(tz).replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
        if db.analizados_hoy(hoy0) >= int(cfg.get("max_analisis_por_dia", 120)):
            log.info("Tope diario alcanzado; no analizo.")
            return

        sels = pick["selecciones"]
        mercados = [await cuotas.mercado_para(s) for s in sels]
        ests = [await stats.contexto_partido(
            s.get("local"), s.get("visitante"),
            sport_key=s.get("sport_key"), liga=s.get("liga"), deporte=s.get("deporte")) for s in sels]
        tipster_stats = db.stats_tipster(tipster, grupo)
        cruce = db.picks_mismo_partido(pick, excluir_clave=clave)
        sesgo_bot = db.sesgo_reciente(sels[0].get("deporte"))
        contexto = {
            "tipster": tipster,
            "grupo": grupo,
            "tipster_historial": tipster_stats,
            "conflictos_grupos": cruce["conflictos"],
            "otros_picks_mismo_partido": cruce["relacionados"],
        }
        if sesgo_bot:
            contexto["sesgo_historico_bot"] = sesgo_bot
        fs = []
        if espejo.activo:   # Flashscore (bajas, forma, tabla, H2H, previa, stats en vivo) — v1.6.0
            fs = await asyncio.gather(*[espejo.contexto(s, formato.inicio_ts(s, m, e_))
                                        for s, m, e_ in list(zip(sels, mercados, ests))[:4]])
            fs = [x for x in fs if x]
            if fs:
                contexto["flashscore_por_seleccion"] = fs
        an = await ia.analizar(pick, mercados, contexto, ahora_txt(), estadisticas=ests)
        if isinstance(an, dict):
            an.setdefault("_meta", {})["flashscore_ok"] = bool(fs)
        c = formato.calcular(pick, mercados, an, cfg, estadisticas=ests)
        origen = {
            "tipster": tipster,
            "grupo": grupo,
            "link": link_de(chat_id, m0.id),
            "nota": nota,
            "tipster_stats": tipster_stats,
            "cruce_grupos": cruce,
        }
        txt = formato.mensaje(pick, mercados, an, c, origen, tz, estadisticas=ests)

        inicios = [formato.inicio_ts(s, m, e_) for s, m, e_ in zip(sels, mercados, ests)]
        inicios = [x for x in inicios if x]
        evento_txt = formato.nombre_evento(sels[0], mercados[0]) if len(sels) == 1 else "Combinada de %d" % len(sels)
        seleccion_txt = (
            sels[0].get("seleccion_texto")
            if len(sels) == 1
            else " + ".join(s.get("seleccion_texto", "") for s in sels)[:300]
        )
        inicio_min = min(inicios) if inicios else None
        pid = db.guardar({
            "chat_id": chat_id, "chat_nombre": grupo, "msg_id": m0.id, "tipster": tipster,
            "texto": texto[:3000], "clave": clave,
            "evento": evento_txt,
            "inicio": inicio_min, "deporte": sels[0].get("deporte"),
            "tipo": pick.get("tipo"),
            "seleccion": seleccion_txt,
            "cuota": c["cuota"], "prob": c["p"], "p_ia_cruda": c["p_ia_cruda"],
            "prob_mercado": c["p_mercado"], "ev": c["ev"], "tuvo_web": 1 if c["web_ok"] else 0,
            "confianza": c["conf"], "veredicto": c["veredicto"], "stake": c["stake"],
            "datos": {"pick": pick, "mercados": mercados, "estadisticas": ests, "analisis": an, "flashscore": fs},
            "fuentes": [fuente], "link": origen["link"]})
        if puente.activo:
            try:
                fila_hq = construir_fila_senal(
                    clave=clave, pick=pick, c=c, an=an, origen="grupo", grupo=grupo,
                    tipster=tipster, evento=evento_txt, deporte=sels[0].get("deporte") or "Fútbol",
                    seleccion=seleccion_txt, inicio_ts=inicio_min, fuentes=[fuente], repeticiones=1,
                    link_telegram=origen.get("link") or f"https://web.telegram.org/a/#{chat_id}",
                    avatar_url=avatares_grupos.get(chat_id) or None,
                )
                await asyncio.to_thread(puente.subir_senal, fila_hq)
            except Exception as ex:
                log.warning("HQ subir_senal: %s", ex)
        enviado = await enviar("grupos", txt)
        if enviado:
            db.poner_canal_msg(pid, enviado.id)
        log.info("Analizado: %s -> %s (p=%.2f cruda=%.2f ev=%s web=%s)",
                 clave, c["veredicto"], c["p"], c["p_ia_cruda"], c["ev"], c["web_ok"])

    @cliente.on(events.NewMessage())
    async def nuevo(ev):
        if ev.chat_id not in fuentes or ev.message.grouped_id:
            return
        asyncio.create_task(seguro(procesar([ev.message], ev.chat_id)))

    @cliente.on(events.Album())
    async def album(ev):
        if ev.chat_id not in fuentes:
            return
        asyncio.create_task(seguro(procesar(list(ev.messages), ev.chat_id)))

    async def seguro(coro):
        try:
            await coro
        except Exception as ex:
            log.exception("Error: %s", ex)

    # --- comandos en el canal
    # --- picks propios
    from propios import Propios
    propios = Propios(cfg, db, ia, cuotas, tz, estadisticas=stats, puente=puente) if canal_propios_id else None
    lock_propios = asyncio.Lock()
    from resultados import ResultadosGrupos
    res_grupos = ResultadosGrupos(db, propios, cuotas, puente=puente)

    async def tanda_propios(aviso_chat=None, avisar_fn=None):
        if not propios:
            return
        if lock_propios.locked():
            if avisar_fn:
                await avisar_fn("⏳ Ya estoy analizando partidos, espera un poco.")
            return
        async with lock_propios:
            try:
                txt = await propios.generar(publicar_propio, forzado=bool(avisar_fn))
            except SinCredito as ex:
                await avisar_credito(ex)
                return
            except Exception as ex:
                log.exception("picks propios: %s", ex)
                txt = "Error: %s" % ex
            log.info("Picks propios: %s", txt)
            if avisar_fn:
                await avisar_fn("🧠 " + formato.e(txt))

    if foro_id and not est.get("intro_foro"):
        est["intro_foro"] = True
        guardar_estado(est)
        await enviar("ia", "🧠 <b>Apuestas IA</b>\nAqui publico mis propios picks: comparo las cuotas de muchas casas "
                     "con la probabilidad justa de Pinnacle y la IA revisa cada uno. 🧠 = valor, 🔒 = alta probabilidad.")
        await enviar("grupos", "👥 <b>Apuestas Grupos</b>\nAqui analizo cada pronostico que pasan tus grupos de apuestas.")
        await enviar("ganadas_ia", "✅ <b>Ganadas IA</b>\nAqui aviso cada pick mio que se gana. Los perdidos se marcan ❌ "
                     "debajo del pick y cuentan en el récord.")
        await enviar("ganadas_grupos", "✅ <b>Ganadas Grupos</b>\nAqui aviso cada pick de tus grupos que se gana, con el "
                     "tipster y el grupo.")
        await enviar("general", "💬 <b>General</b>\nResumenes, récord y comandos: /top /record /tipsters /generar "
                     "/estado /grupos /pausa /reanuda")
    if nuevo_propios and not foro_id:
        await publicar_propio(
            "🧠 <b>Picks Propios IA</b>\nAqui publico los picks que yo mismo busco en los partidos del dia (%s): "
            "comparo las cuotas de muchas casas con la probabilidad justa de Pinnacle, y la IA revisa cada uno "
            "(bajas, forma, noticias).\nSolo publico los que tienen valor real, con analisis completo. Cuando termina cada "
            "partido marco ✅ GANADA / ❌ PERDIDA y llevo el récord.\n\nComandos aqui: /generar (busca picks ahora) "
            "/record (aciertos y ganancias)" % ", ".join(
                __import__("propios").NOMBRE_LIGA.get(l, l) for l in cfg.get("propios_ligas_odds", [])[:8]))

    @cliente.on(events.NewMessage(chats=[c for c in (canal_id, canal_propios_id, foro_id) if c], outgoing=True))
    async def comando(ev):
        t = (ev.raw_text or "").strip().lower()
        if not t.startswith("/"):
            return
        e_ = leer_estado()
        aqui = ev.chat_id
        tema_cmd = None
        rt = getattr(ev.message, "reply_to", None)
        if rt is not None and getattr(rt, "forum_topic", False):
            tema_cmd = getattr(rt, "reply_to_top_id", None) or getattr(rt, "reply_to_msg_id", None)

        async def publicar(texto, responder_a=None):   # responde donde escribiste
            if aqui == foro_id:
                clave = next((k for k, v in temas.items() if v == tema_cmd), "general")
                return await enviar(clave, texto)
            return await publicar_en(texto, responder_a, chat=aqui)
        if t.startswith("/generar"):
            await publicar("🔎 Buscando partidos y analizando... (tarda unos minutos)")
            asyncio.create_task(seguro(tanda_propios(avisar_fn=publicar)))
        elif t.startswith("/record"):
            partes = []
            if propios:
                partes.append(propios.texto_record())
            partes.append(res_grupos.texto_veredictos())
            await publicar("\n\n".join(partes))
        elif t.startswith("/calibracion"):
            await publicar(res_grupos.texto_calibracion())
        elif t.startswith("/tipsters"):
            await publicar(res_grupos.texto_tipsters())
        elif t.startswith("/resultados"):
            await publicar("🔎 Revisando resultados...")
            if propios:
                await propios.revisar_resultados(publicar_propio, ganada_ia)
            await res_grupos.revisar(responder_grupo, ganada_grupo)
            await publicar("Listo.")
        elif t.startswith("/top") or t.startswith("/picks"):
            await publicar(formato.resumen(db.pendientes(), tz))
        elif t.startswith("/estado"):
            hoy0 = dt.datetime.now(tz).replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
            await publicar("📟 <b>Estado</b>\n%s\nGrupos escuchados: %d\nAnalizados hoy: %d (tope %s)\n"
                           "Picks guardados: %d\nCuotas reales: %s%s" % (
                               "⏸ EN PAUSA" if e_.get("pausado") else "▶️ Funcionando",
                               len(fuentes), db.analizados_hoy(hoy0), cfg.get("max_analisis_por_dia"),
                               db.total(), "✅" if cuotas.activo else "❌",
                               " (quedan %s consultas)" % cuotas.restantes if cuotas.restantes else ""))
        elif t.startswith("/grupos"):
            await publicar("👂 <b>Grupos que escucho</b>\n" + lista_grupos())
        elif t.startswith("/pausa"):
            e_["pausado"] = True
            guardar_estado(e_)
            await publicar("⏸ En pausa. Escribe /reanuda para seguir.")
        elif t.startswith("/reanuda"):
            e_["pausado"] = False
            guardar_estado(e_)
            await publicar("▶️ Analizando de nuevo.")
        elif t.startswith("/ayuda"):
            await publicar("/top /record /calibracion /tipsters /resultados /generar /estado /grupos /pausa /reanuda")

    # --- tareas de fondo: grupos nuevos y resumenes
    async def reescanear():
        while True:
            await asyncio.sleep(1200)
            try:
                nuevos = await escanear([d async for d in cliente.iter_dialogs()])
                agregados = [n for i, n in nuevos.items() if i not in fuentes]
                fuentes.clear()
                fuentes.update(nuevos)
                if agregados:
                    await enviar("general", "➕ Ahora también escucho: " + ", ".join(formato.e(a) for a in agregados))
            except Exception as ex:
                log.warning("reescanear: %s", ex)

    async def resumenes():
        while True:
            await asyncio.sleep(30)
            try:
                n = dt.datetime.now(tz)
                hhmm = n.strftime("%H:%M")
                if hhmm in (cfg.get("resumen_horas") or []):
                    marca = n.strftime("%Y-%m-%d ") + hhmm
                    e_ = leer_estado()
                    if e_.get("ultimo_resumen") != marca:
                        e_["ultimo_resumen"] = marca
                        guardar_estado(e_)
                        await enviar("general", formato.resumen(db.pendientes(), tz))
                gatillo = os.path.join(CARPETA, "generar_ahora.txt")
                if propios and os.path.exists(gatillo):
                    os.remove(gatillo)
                    asyncio.create_task(seguro(tanda_propios()))
                if propios and hhmm in (cfg.get("propios_horas") or []):
                    marca = n.strftime("%Y-%m-%d ") + hhmm
                    e_ = leer_estado()
                    if e_.get("ultima_tanda_propios") != marca:
                        e_["ultima_tanda_propios"] = marca
                        guardar_estado(e_)
                        asyncio.create_task(seguro(tanda_propios()))
                if propios and hhmm == (cfg.get("propios_record_hora") or "23:30"):
                    marca = n.strftime("%Y-%m-%d")
                    e_ = leer_estado()
                    if e_.get("ultimo_record") != marca:
                        e_["ultimo_record"] = marca
                        guardar_estado(e_)
                        await enviar("general", propios.texto_record() + "\n\n" + res_grupos.texto_veredictos())
            except Exception as ex:
                log.warning("resumen: %s", ex)

    async def resultados_propios():
        await asyncio.sleep(90)
        while True:
            try:
                if propios:
                    await propios.revisar_resultados(publicar_propio, ganada_ia)
                await res_grupos.revisar(responder_grupo, ganada_grupo)
            except Exception as ex:
                log.warning("resultados propios: %s", ex)
            await asyncio.sleep(1800)

    async def vigilar_archivos():
        """Si se actualiza el bot o config.json, se reinicia solo (Iniciar_Bot.bat lo vuelve a abrir)."""
        def firma():
            return {n: os.path.getmtime(os.path.join(CARPETA, n)) for n in os.listdir(CARPETA)
                    if n.endswith(".py") or n == "config.json"}
        antes = firma()
        while True:
            await asyncio.sleep(10)
            try:
                if firma() != antes:
                    log.info("Archivos actualizados: reinicio el bot.")
                    await cliente.disconnect()
                    os._exit(0)
            except Exception:
                pass

    asyncio.create_task(vigilar_archivos())
    asyncio.create_task(reescanear())
    asyncio.create_task(resumenes())

    async def repasar(horas, tope=25, forzar=False):
        """Busca en los grupos mensajes que el bot no vio (cortes de internet, bot apagado)."""
        limite = dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=horas)
        pendientes = []
        for chat_id in list(fuentes):
            try:
                albumes = {}
                async for m in cliente.iter_messages(chat_id, limit=80):
                    if m.date < limite:
                        break
                    if db.visto(chat_id, m.id):
                        if not forzar or db.c.execute("SELECT 1 FROM picks WHERE chat_id=? AND msg_id=?",
                                                      (chat_id, m.id)).fetchone():
                            continue
                        db.desmarcar_visto(chat_id, m.id)   # forzado: se vuelve a leer
                    if m.grouped_id:
                        albumes.setdefault(m.grouped_id, []).append(m)
                        continue
                    if m.photo or parece_pick(m.message or ""):
                        pendientes.append((m.date, [m], chat_id))
                for msgs in albumes.values():
                    msgs.sort(key=lambda x: x.id)
                    if forzar and not db.c.execute("SELECT 1 FROM picks WHERE chat_id=? AND msg_id=?",
                                                   (chat_id, msgs[0].id)).fetchone():
                        db.desmarcar_visto(chat_id, msgs[0].id)
                    if not db.visto(chat_id, msgs[0].id):
                        pendientes.append((msgs[0].date, msgs, chat_id))
            except Exception as ex:
                log.warning("No pude repasar %s: %s", fuentes.get(chat_id), ex)
        pendientes.sort(key=lambda x: x[0])
        if pendientes:
            log.info("Repaso: %d mensaje(s) sin analizar de las ultimas %g h", len(pendientes), horas)
        for _, msgs, chat_id in pendientes[:tope]:
            await seguro(procesar(msgs, chat_id, recuperado=True))

    async def repasos():
        await asyncio.sleep(60)
        await repasar(float(cfg.get("recuperar_horas", 12)))
        ultimo = time.time()
        while True:
            await asyncio.sleep(20)
            gatillo = os.path.join(CARPETA, "reanalizar.txt")
            if os.path.exists(gatillo):
                try:
                    horas = float(open(gatillo).read().strip() or 6)
                except ValueError:
                    horas = 6
                os.remove(gatillo)
                log.info("Reanalizo los mensajes sin pick de las ultimas %g h.", horas)
                await repasar(horas, forzar=True)
            if time.time() - ultimo > 600:
                ultimo = time.time()
                await repasar(1.5)

    async def bucle_hq():
        if not puente.activo:
            return
        ultimos_ids_hq = None
        while True:
            try:
                ids_hq = await asyncio.to_thread(puente.leer_grupos_activos)
                ids_hq_set = set(ids_hq)
                if ultimos_ids_hq is None or ids_hq_set != ultimos_ids_hq:
                    antes_fuentes = set(fuentes.keys())
                    dlgs_now = [d async for d in cliente.iter_dialogs()]
                    nuevos_f = await escanear(dlgs_now, ids_hq=ids_hq_set)
                    fuentes.clear()
                    fuentes.update(nuevos_f)
                    agregados = set(fuentes.keys()) - antes_fuentes
                    quitados = antes_fuentes - set(fuentes.keys())
                    if agregados:
                        log.info("HQ activó grupo(s): %s", ", ".join(fuentes[i] for i in agregados))
                        asyncio.create_task(seguro(repasar(12, tope=15, forzar=False)))
                    if quitados:
                        log.info("HQ quitó %d grupo(s).", len(quitados))
                    ultimos_ids_hq = ids_hq_set

                e_ = leer_estado()
                hoy_inicio = dt.datetime.now(tz).replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
                await asyncio.to_thread(
                    puente.latir,
                    estado="pausado" if e_.get("pausado") else "activo",
                    motor_ia=motor,
                    grupos=list(fuentes.values()),
                    grupos_disponibles=list(catalogo_chats.values()),
                    picks_hoy=db.analizados_hoy(hoy_inicio),
                    picks_total=db.total(),
                    max_analisis_dia=int(cfg.get("max_analisis_por_dia") or 120),
                )
                cmds = await asyncio.to_thread(puente.leer_comandos_pendientes)
                for cmd in cmds:
                    cid = cmd.get("id")
                    acc = (cmd.get("comando") or "").strip().lower()
                    try:
                        if acc == "pausar":
                            e_ = leer_estado()
                            e_["pausado"] = True
                            guardar_estado(e_)
                            resp_txt = "Bot pausado desde HeadQuarters."
                        elif acc == "reanudar":
                            e_ = leer_estado()
                            e_["pausado"] = False
                            guardar_estado(e_)
                            resp_txt = "Bot reanudado desde HeadQuarters."
                        elif acc == "tanda_propios":
                            if propios:
                                asyncio.create_task(seguro(tanda_propios()))
                                resp_txt = "Tanda de Picks Propios lanzada."
                            else:
                                resp_txt = "Picks Propios está desactivado en config."
                        elif acc == "repasar":
                            asyncio.create_task(seguro(repasar(6, forzar=False)))
                            resp_txt = "Repaso de últimas 6 horas lanzado."
                        else:
                            resp_txt = "Comando no reconocido."
                        await asyncio.to_thread(puente.marcar_comando, cid, "ejecutado", resp_txt)
                    except Exception as ex_cmd:
                        await asyncio.to_thread(puente.marcar_comando, cid, "error", str(ex_cmd))
            except Exception as ex:
                log.warning("HQ bucle: %s", ex)
            await asyncio.sleep(30)

    async def latido_local():
        """v1.7.0: "ya arranqué bien" para el actualizador automático (HQ_LATIDO_ARCHIVO). A mano no hace nada."""
        if not os.environ.get("HQ_LATIDO_ARCHIVO"):
            return
        while True:
            tocar_latido_local()
            await asyncio.sleep(20)

    asyncio.create_task(repasos())
    asyncio.create_task(resultados_propios())
    asyncio.create_task(bucle_hq())
    asyncio.create_task(latido_local())
    if propios and not str(leer_estado().get("ultima_tanda_propios", "")).startswith(dt.datetime.now(tz).strftime("%Y-%m-%d")):
        e_ = leer_estado()
        e_["ultima_tanda_propios"] = dt.datetime.now(tz).strftime("%Y-%m-%d %H:%M")
        guardar_estado(e_)
        asyncio.create_task(seguro(tanda_propios()))   # primera tanda del dia al encender
    print("\n=== Analista funcionando. Deja esta ventana abierta (puedes minimizarla). ===\n")
    await cliente.run_until_disconnected()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
