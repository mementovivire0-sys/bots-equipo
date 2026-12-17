# -*- coding: utf-8 -*-
"""
Asistente de Boleto · KingDeportes (HeadQuarters).

Escucha órdenes aprobadas por ti en HeadQuarters (public.ordenes_boleto),
abre el partido en tu Chrome real en KingDeportes, selecciona el mercado y rellena
el monto — y se detiene para que TÚ revises y pulses "Realizar apuesta".

Uso:
  python3 asistente.py                          -> escucha HQ en vivo
  python3 asistente.py probar "A vs B" "Over 2.5" 10  -> prueba directa local
"""
from __future__ import annotations

import getpass
import json
import logging
import os
import shutil
import signal
import subprocess
import sys
import time

try:
    import fcntl
except ImportError:
    fcntl = None

from cloudbet import AsistenteCloudbet
from cloudbet_api import ClienteCloudbetAPI
from kingdeportes import AsistenteKingDeportes
from puente_supabase import PuenteSupabase

CARPETA = os.path.dirname(os.path.abspath(__file__))

CLAVES_SIN_PREGUNTA = {"perfil_chrome", "perfil_chrome_cloudbet", "cdp_url", "cloudbet_proxy"}
CLAVES_OBLIGATORIAS = ("supabase_url", "supabase_service_role_key")
CLAVES_SECRETAS_PATRONES = ("key", "token", "secret", "password", "clave")
ETIQUETAS_CLAVES = {
    "supabase_url": "URL de tu proyecto Supabase (supabase_url)",
    "supabase_service_role_key": "Clave privada service_role de Supabase (supabase_service_role_key)",
    "usuario_id": "Tu UUID de usuario en HeadQuarters (usuario_id)",
    "cloudbet_api_key": "API Key de Cloudbet (cópiala en Cloudbet → Mi Cuenta → API)",
}
ENV_POR_CLAVE = {
    "supabase_url": ("SUPABASE_URL",),
    "supabase_service_role_key": ("SUPABASE_SERVICE_ROLE_KEY",),
    "usuario_id": ("USUARIO_ID",),
    "cloudbet_api_key": ("CLOUDBET_API_KEY_RAW", "CLOUDBET_API_KEY"),
}


def _adquirir_lock_instancia(ruta_lock: str | None = None):
    """Evita que dos instancias de asistente.py peleen por el mismo perfil de Chrome."""
    ruta = ruta_lock or os.path.join(CARPETA, "datos", "asistente.lock")
    carpeta = os.path.dirname(os.path.abspath(ruta))
    if carpeta:
        os.makedirs(carpeta, exist_ok=True)
    fh = open(ruta, "a+", encoding="utf-8")
    if fcntl is not None:
        try:
            fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            try:
                fh.close()
            except OSError:
                pass
            return None
    try:
        fh.seek(0)
        fh.truncate()
        fh.write(f"{os.getpid()}\n")
        fh.flush()
    except OSError:
        pass
    return fh


def _liberar_lock_instancia(lock_fh) -> None:
    if lock_fh is None:
        return
    try:
        if fcntl is not None:
            fcntl.flock(lock_fh.fileno(), fcntl.LOCK_UN)
    except OSError:
        pass
    try:
        lock_fh.close()
    except OSError:
        pass

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s  %(message)s",
)
log = logging.getLogger("asistente_boleto")


def leer_version() -> str:
    ruta = os.path.join(CARPETA, "VERSION")
    try:
        with open(ruta, encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return "1.0.0"


def cargar_config() -> dict:
    ruta = os.path.join(CARPETA, "config.json")
    if os.path.isfile(ruta):
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    return {}


def _es_clave_secreta(clave: str) -> bool:
    c = str(clave or "").strip().lower()
    return any(pat in c for pat in CLAVES_SECRETAS_PATRONES)


def _debe_preguntar_clave_nueva(clave: str) -> bool:
    c = str(clave or "").strip()
    if not c or c in CLAVES_SIN_PREGUNTA:
        return False
    return (
        c in CLAVES_OBLIGATORIAS
        or c in ("usuario_id", "cloudbet_api_key")
        or _es_clave_secreta(c)
        or c.endswith("_url")
    )


def _tiene_env_para_clave(clave: str) -> bool:
    for env_name in ENV_POR_CLAVE.get(clave, ()):
        if str(os.environ.get(env_name) or "").strip():
            return True
    return False


def _puede_interactuar(es_macos: bool | None = None) -> bool:
    usar_mac = (sys.platform == "darwin") if es_macos is None else bool(es_macos)
    if usar_mac and shutil.which("osascript"):
        return True
    try:
        return bool(sys.stdin and sys.stdin.isatty())
    except Exception:
        return False


def _pedir_valor_interactivo(
    clave: str,
    descripcion: str,
    secreta: bool,
    obligatoria: bool,
    es_macos: bool | None = None,
) -> str | None:
    usar_mac = (sys.platform == "darwin") if es_macos is None else bool(es_macos)
    btn_cancel = "Cancelar" if obligatoria else "Omitir"

    if usar_mac and shutil.which("osascript"):
        prompt_dialogo = (
            f"Falta configurar:\n{descripcion}\n\n"
            "Pega el valor abajo (se guarda solo en config.json de tu Mac):"
        )
        script_as = "\n".join(
            [
                "on run argv",
                "  set promptTxt to item 1 of argv",
                "  set cancelBtn to item 2 of argv",
                "  set saveBtn to item 3 of argv",
                '  set esSecreta to (item 4 of argv) is "1"',
                "  if esSecreta then",
                '    set res to display dialog promptTxt with title "Asistente de Boleto · HeadQuarters" default answer "" buttons {cancelBtn, saveBtn} default button saveBtn with hidden answer',
                "  else",
                '    set res to display dialog promptTxt with title "Asistente de Boleto · HeadQuarters" default answer "" buttons {cancelBtn, saveBtn} default button saveBtn',
                "  end if",
                "  return text returned of res",
                "end run",
            ]
        )
        try:
            proc = subprocess.run(
                ["osascript", "-", prompt_dialogo, btn_cancel, "Guardar", "1" if secreta else "0"],
                input=script_as,
                text=True,
                capture_output=True,
                check=False,
            )
            if proc.returncode == 0:
                val = (proc.stdout or "").strip()
                return val or None
            err_txt = (proc.stderr or "").lower()
            if "-128" in err_txt or "cancel" in err_txt:
                return None
        except Exception:
            pass

    try:
        if sys.stdin and sys.stdin.isatty():
            etiqueta = f"{descripcion}"
            if not obligatoria:
                etiqueta += " [Enter para omitir]"
            if secreta:
                val = getpass.getpass(f"{etiqueta}: ").strip()
            else:
                val = input(f"{etiqueta}: ").strip()
            return val or None
    except (EOFError, KeyboardInterrupt):
        return None
    return None


def asegurar_config_interactiva(
    ruta_config: str | None = None,
    ruta_ejemplo: str | None = None,
    pedir_fn=None,
    es_macos: bool | None = None,
    solo_si_faltan: bool = True,
) -> dict:
    """
    Sincroniza config.json con las claves nuevas de config.example.json y abre una
    ventanita nativa en Mac (o entrada en Terminal) si falta una clave o credencial nueva.
    Preserva intactas todas las claves ya configuradas y nunca imprime valores secretos.
    """
    ruta_cfg = ruta_config or os.path.join(CARPETA, "config.json")
    ruta_ej = ruta_ejemplo or os.path.join(CARPETA, "config.example.json")

    ejemplo: dict = {}
    if os.path.isfile(ruta_ej):
        with open(ruta_ej, encoding="utf-8") as f:
            ejemplo = json.load(f)

    cfg: dict = {}
    if os.path.isfile(ruta_cfg):
        with open(ruta_cfg, encoding="utf-8") as f:
            cfg = json.load(f)

    claves_previas = set(cfg.keys())
    modificado = False

    # 1. Incorporar claves con valor por defecto no vacío sin pisar las existentes
    for clave, valor_def in ejemplo.items():
        if clave not in cfg and valor_def not in ("", None):
            cfg[clave] = valor_def
            modificado = True

    if pedir_fn is None and not _puede_interactuar(es_macos):
        return cfg

    # 2. Determinar qué claves preguntar en orden
    claves_a_preguntar: list[tuple[str, bool]] = []
    vistas: set[str] = set()

    for clave in CLAVES_OBLIGATORIAS:
        if not str(cfg.get(clave) or "").strip() and not _tiene_env_para_clave(clave):
            claves_a_preguntar.append((clave, True))
            vistas.add(clave)

    if "cloudbet_api_key" in ejemplo or "cloudbet_api_key" in claves_previas:
        cb_actual = str(cfg.get("cloudbet_api_key") or "").strip()
        casa_act = str(cfg.get("casa_defecto") or "Cloudbet").strip().lower()
        debe_pedir_cb = (
            not cb_actual
            and not _tiene_env_para_clave("cloudbet_api_key")
            and (
                ("cloudbet_api_key" not in claves_previas)
                or (not solo_si_faltan)
                or (casa_act == "cloudbet")
            )
        )
        if debe_pedir_cb:
            claves_a_preguntar.append(("cloudbet_api_key", False))
            vistas.add("cloudbet_api_key")

    for clave, valor_def in ejemplo.items():
        if clave in vistas:
            continue
        if (
            clave not in claves_previas
            and valor_def in ("", None)
            and _debe_preguntar_clave_nueva(clave)
            and not _tiene_env_para_clave(clave)
        ):
            claves_a_preguntar.append((clave, clave in CLAVES_OBLIGATORIAS))
            vistas.add(clave)

    pedir = pedir_fn or (
        lambda cl, desc, sec, obl: _pedir_valor_interactivo(
            cl, desc, sec, obl, es_macos=es_macos
        )
    )

    for clave, obligatoria in claves_a_preguntar:
        descripcion = ETIQUETAS_CLAVES.get(clave, f"Nueva clave de configuración ({clave})")
        secreta = _es_clave_secreta(clave)
        resp = pedir(clave, descripcion, secreta, obligatoria)
        valor = str(resp or "").strip()

        if clave == "cloudbet_api_key":
            if valor:
                cfg["cloudbet_api_key"] = valor
                if not str(cfg.get("casa_defecto") or "").strip():
                    cfg["casa_defecto"] = "Cloudbet"
                log.info("Clave cloudbet_api_key guardada en config.json.")
                modificado = True
            else:
                cfg["cloudbet_api_key"] = ""
                if str(cfg.get("casa_defecto") or "Cloudbet").strip().lower() == "cloudbet":
                    cfg["casa_defecto"] = "KingDeportes"
                modificado = True
        elif valor:
            cfg[clave] = valor
            log.info("Clave '%s' guardada en config.json.", clave)
            modificado = True
        elif not obligatoria and clave not in claves_previas:
            cfg[clave] = ""
            modificado = True

    if modificado or (not os.path.isfile(ruta_cfg) and cfg):
        carpeta_cfg = os.path.dirname(os.path.abspath(ruta_cfg))
        if carpeta_cfg:
            os.makedirs(carpeta_cfg, exist_ok=True)
        with open(ruta_cfg, "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2, ensure_ascii=False)
            f.write("\n")
        try:
            os.chmod(ruta_cfg, 0o600)
        except OSError:
            pass

    return cfg


def procesar_orden(orden: dict, asistente: AsistenteKingDeportes, puente: PuenteSupabase, asistente_cloudbet=None) -> dict:
    """Procesa una orden individual y actualiza su estado paso a paso en Supabase."""
    orden_id = orden.get("id", "")
    casa_raw = str(orden.get("casa") or "KingDeportes").strip()
    es_cloudbet = casa_raw.lower() == "cloudbet"
    evento = orden.get("evento", "")
    seleccion = orden.get("seleccion", "")
    deporte = orden.get("deporte") or ""
    cuota_esp = orden.get("cuota_esperada")
    cuota_esp = float(cuota_esp) if cuota_esp is not None else None
    monto = float(orden.get("monto") or 0)

    log.info("Procesando orden %s (%s): %s | %s | $%s", orden_id[:8], casa_raw, evento, seleccion, monto)

    if es_cloudbet:
        if asistente_cloudbet is None:
            msg = "Asistente de Cloudbet no está inicializado para procesar esta orden."
            puente.actualizar_orden(orden_id, "error", msg)
            return {"ok": False, "mensaje": msg}
        asistente = asistente_cloudbet
        puente.actualizar_orden(orden_id, "en_proceso", f"[1/4] Buscando '{evento}' en API de Cloudbet...")
    else:
        puente.actualizar_orden(orden_id, "en_proceso", f"[1/4] Abriendo KingDeportes para '{evento}'...")

    try:
        res = asistente.preparar_boleto(
            evento=evento,
            seleccion=seleccion,
            monto=monto,
            deporte=deporte,
            cuota_esperada=cuota_esp,
            progreso_cb=lambda msg: puente.actualizar_orden(orden_id, "en_proceso", msg),
        )
    except TypeError:
        # Compatibilidad con doubles simples de test que solo aceptan (evento, seleccion, monto)
        res = asistente.preparar_boleto(evento=evento, seleccion=seleccion, monto=monto)
    except Exception as e:
        log.exception("Error preparando boleto:")
        puente.actualizar_orden(orden_id, "error", f"Error en el navegador: {e}")
        return {"ok": False, "mensaje": str(e)}

    if res.get("ok"):
        puente.actualizar_orden(
            orden_id,
            "listo_para_confirmar",
            res.get("mensaje", "Boleto listo. Revisa y pulsa Realizar apuesta."),
            cuota_encontrada=res.get("cuota_encontrada"),
        )
    else:
        puente.actualizar_orden(
            orden_id,
            "error",
            res.get("mensaje", "No se pudo preparar el boleto."),
            cuota_encontrada=res.get("cuota_encontrada"),
        )
    return res


def _manejar_cierre(_signum, _frame):
    """Permite cierre limpio con guardado de sesión al recibir SIGTERM/SIGINT (reinicio del actualizador)."""
    raise SystemExit(0)


def _grupos_estado_hq(asistente_cloudbet, forzar_saldo: bool = False):
    grupos = ["Cloudbet (API + Chrome)", "KingDeportes (Asistente local)"]
    if asistente_cloudbet is not None and asistente_cloudbet.api.activo:
        try:
            res_saldo = asistente_cloudbet.obtener_saldo_api(forzar=forzar_saldo)
            if res_saldo.get("ok") and res_saldo.get("saldo") is not None:
                moneda = str(res_saldo.get("moneda") or "USDC")
                saldo_num = float(res_saldo["saldo"])
                grupos.insert(0, f"Cloudbet · Saldo: {saldo_num:.2f} {moneda}")
        except Exception:
            pass
    return grupos


def _iniciar_motores(cfg: dict):
    """Inicializa KingDeportes y Cloudbet usando perfiles separados."""
    proxy_cb = os.environ.get("CLOUDBET_PROXY") or cfg.get("cloudbet_proxy", "")
    asistente = AsistenteKingDeportes(
        perfil_dir=cfg.get("perfil_chrome", ""),
        cdp_url=os.environ.get("CDP_URL") or cfg.get("cdp_url", ""),
    )
    asistente_cloudbet = AsistenteCloudbet(
        perfil_dir=cfg.get("perfil_chrome_cloudbet", ""),
        cdp_url=os.environ.get("CDP_URL") or cfg.get("cdp_url", ""),
        api_key=os.environ.get("CLOUDBET_API_KEY_RAW") or cfg.get("cloudbet_api_key", ""),
        idioma=cfg.get("cloudbet_idioma", "es"),
        proxy=proxy_cb,
    )
    return asistente, asistente_cloudbet


def bucle_principal():
    lock_instancia = _adquirir_lock_instancia()
    if lock_instancia is None:
        log.warning(
            "Ya hay otra instancia del Asistente de Boleto corriendo en esta Mac; saliendo para no duplicar ventanas de Chrome."
        )
        return

    cfg = cargar_config()
    puente = PuenteSupabase(cfg, version=leer_version())
    if not puente.activo:
        log.error(
            "Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (ponlos en config.json o como variables de entorno)."
        )
        _liberar_lock_instancia(lock_instancia)
        sys.exit(1)

    for sig_nombre in ("SIGINT", "SIGTERM"):
        sig = getattr(signal, sig_nombre, None)
        if sig is not None:
            try:
                signal.signal(sig, _manejar_cierre)
            except ValueError:
                pass

    asistente, asistente_cloudbet = _iniciar_motores(cfg)
    casa_defecto = str(cfg.get("casa_defecto") or "Cloudbet").strip().lower()

    log.info("Asistente de Boleto (Cloudbet + KingDeportes) v%s iniciado.", leer_version())
    try:
        if casa_defecto == "kingdeportes":
            log.info("Casa por defecto: KingDeportes. Abriendo Chrome con perfil persistente...")
            asistente.abrir_kingdeportes()
        else:
            log.info("Casa por defecto: Cloudbet. Abriendo Cloudbet con perfil persistente propio...")
            asistente_cloudbet.abrir_cloudbet()
    except Exception as exc:
        log.warning("No se pudo cargar la ventana inicial por completo (%s); sigo escuchando órdenes.", type(exc).__name__)

    puente.liberar_ordenes_atascadas(max_seg=0)
    puente.latir("activo", grupos_escuchando=_grupos_estado_hq(asistente_cloudbet, forzar_saldo=True))

    ultimo_latido = time.time()
    ultimo_keepalive = time.time()
    ultima_limpieza = time.time()
    try:
        while True:
            ahora = time.time()
            if ahora - ultimo_latido >= 45:
                puente.latir("activo", grupos_escuchando=_grupos_estado_hq(asistente_cloudbet, forzar_saldo=False))
                ultimo_latido = ahora

            if ahora - ultimo_keepalive >= 300:
                if getattr(asistente, "_page", None) is not None:
                    asistente.mantener_sesion_viva()
                if getattr(asistente_cloudbet, "_page", None) is not None:
                    asistente_cloudbet.mantener_sesion_viva()
                puente.latir("activo", grupos_escuchando=_grupos_estado_hq(asistente_cloudbet, forzar_saldo=True))
                ultimo_keepalive = ahora

            if ahora - ultima_limpieza >= 60:
                puente.liberar_ordenes_atascadas(max_seg=120)
                ultima_limpieza = ahora

            ordenes = puente.leer_ordenes_pendientes()
            for orden in ordenes:
                res = procesar_orden(orden, asistente, puente, asistente_cloudbet=asistente_cloudbet)
                es_cb = str(orden.get("casa") or "").strip().lower() == "cloudbet"
                motor = asistente_cloudbet if es_cb else asistente
                if res.get("ok") or motor._sesion_parece_autenticada() is True:
                    motor.guardar_sesion()

            time.sleep(3)
    except (KeyboardInterrupt, SystemExit):
        log.info("Cerrando Asistente de Boleto...")
    finally:
        asistente.guardar_sesion()
        asistente.cerrar()
        asistente_cloudbet.guardar_sesion()
        asistente_cloudbet.cerrar()
        _liberar_lock_instancia(lock_instancia)


if __name__ == "__main__":
    if len(sys.argv) >= 5 and sys.argv[1] == "probar":
        ev, sel, mto = sys.argv[2], sys.argv[3], float(sys.argv[4])
        asistente_local = AsistenteKingDeportes()
        resultado = asistente_local.preparar_boleto(ev, sel, mto)
        print(json.dumps(resultado, ensure_ascii=False, indent=2))
        input("Revisa la ventana de Chrome y pulsa Enter aquí para cerrar...")
        asistente_local.cerrar()
    elif len(sys.argv) >= 5 and sys.argv[1] == "probar-cloudbet":
        cfg_cli = cargar_config()
        ev, sel, mto = sys.argv[2], sys.argv[3], float(sys.argv[4])
        dep = sys.argv[5] if len(sys.argv) >= 6 else ""
        asistente_cb = AsistenteCloudbet(
            perfil_dir=cfg_cli.get("perfil_chrome_cloudbet", ""),
            cdp_url=os.environ.get("CDP_URL") or cfg_cli.get("cdp_url", ""),
            api_key=os.environ.get("CLOUDBET_API_KEY_RAW") or cfg_cli.get("cloudbet_api_key", ""),
            idioma=cfg_cli.get("cloudbet_idioma", "es"),
            proxy=os.environ.get("CLOUDBET_PROXY") or cfg_cli.get("cloudbet_proxy", ""),
        )
        resultado = asistente_cb.preparar_boleto(ev, sel, mto, deporte=dep)
        print(json.dumps(resultado, ensure_ascii=False, indent=2))
        input("Revisa la ventana de Chrome (Cloudbet) y pulsa Enter aquí para cerrar...")
        asistente_cb.cerrar()
    elif len(sys.argv) >= 2 and sys.argv[1] == "saldo-cloudbet":
        cfg_cli = cargar_config()
        cli_api = ClienteCloudbetAPI(
            api_key=os.environ.get("CLOUDBET_API_KEY_RAW") or cfg_cli.get("cloudbet_api_key", ""),
            idioma=cfg_cli.get("cloudbet_idioma", "es"),
            proxy=os.environ.get("CLOUDBET_PROXY") or cfg_cli.get("cloudbet_proxy", ""),
        )
        print(json.dumps(cli_api.obtener_saldo(forzar=True), ensure_ascii=False, indent=2))
    elif len(sys.argv) >= 2 and sys.argv[1] == "configurar":
        asegurar_config_interactiva(solo_si_faltan=("--todo" not in sys.argv))
    else:
        bucle_principal()
