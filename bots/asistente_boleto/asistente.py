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

import json
import logging
import os
import signal
import sys
import time

from cloudbet import AsistenteCloudbet
from cloudbet_api import ClienteCloudbetAPI
from kingdeportes import AsistenteKingDeportes
from puente_supabase import PuenteSupabase

CARPETA = os.path.dirname(os.path.abspath(__file__))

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
    asistente = AsistenteKingDeportes(
        perfil_dir=cfg.get("perfil_chrome", ""),
        cdp_url=os.environ.get("CDP_URL") or cfg.get("cdp_url", ""),
    )
    asistente_cloudbet = AsistenteCloudbet(
        perfil_dir=cfg.get("perfil_chrome_cloudbet", ""),
        cdp_url=os.environ.get("CDP_URL") or cfg.get("cdp_url", ""),
        api_key=os.environ.get("CLOUDBET_API_KEY_RAW") or cfg.get("cloudbet_api_key", ""),
        idioma=cfg.get("cloudbet_idioma", "es"),
    )
    return asistente, asistente_cloudbet


def bucle_principal():
    cfg = cargar_config()
    puente = PuenteSupabase(cfg, version=leer_version())
    if not puente.activo:
        log.error(
            "Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (ponlos en config.json o como variables de entorno)."
        )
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
    if casa_defecto == "kingdeportes":
        log.info("Casa por defecto: KingDeportes. Abriendo Chrome con perfil persistente...")
        asistente.abrir_kingdeportes()
    else:
        log.info("Casa por defecto: Cloudbet. Abriendo Cloudbet con perfil persistente propio...")
        asistente_cloudbet.abrir_cloudbet()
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
        )
        print(json.dumps(cli_api.obtener_saldo(forzar=True), ensure_ascii=False, indent=2))
    else:
        bucle_principal()
