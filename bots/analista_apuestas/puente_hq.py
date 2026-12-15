# -*- coding: utf-8 -*-
"""
Puente opcional entre Analista de apuestas y HeadQuarters (Supabase).

- Si SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (o supabase_url / supabase_service_key
  en config.json) no están configurados, queda desactivado y el bot funciona igual
  que siempre en local sin tocar nada.
- Usa solo librería estándar (urllib) para no añadir dependencias.
- Nunca lanza excepciones que detengan el bot de Telegram.
"""
import datetime as dt
import json
import logging
import os
import time
import urllib.error
import urllib.parse
import urllib.request

log = logging.getLogger("analista")

BOT_ID = "analista_apuestas"
BOT_NOMBRE = "Analista de apuestas"


def _iso_ahora():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def _iso_desde_ts(ts):
    if not ts:
        return None
    try:
        return dt.datetime.fromtimestamp(float(ts), tz=dt.timezone.utc).isoformat()
    except (TypeError, ValueError, OSError):
        return None


def leer_ejecucion():
    """Qué copia del bot es esta, según el actualizador automático (herramientas/actualizador.py).
    Si el bot se abrió a mano (sin el actualizador), dice modo "manual" para que HQ avise."""
    ruta = os.environ.get("HQ_EJECUCION_ARCHIVO")
    if not ruta:
        return {"modo": "manual"}
    try:
        with open(ruta, encoding="utf-8") as f:
            datos = json.load(f)
        return datos if isinstance(datos, dict) else {"modo": "automatico", "estado": "desconocido"}
    except (OSError, ValueError):
        return {"modo": "automatico", "estado": "desconocido"}


def tocar_latido_local():
    """Señal de vida para el actualizador automático: "ya arranqué bien". Sin el actualizador no hace nada."""
    ruta = os.environ.get("HQ_LATIDO_ARCHIVO")
    if not ruta:
        return False
    try:
        with open(ruta, "w", encoding="utf-8") as f:
            f.write(str(time.time()))
        return True
    except OSError as ex:
        log.warning("No pude escribir el latido local: %s", ex)
        return False


def construir_fila_senal(clave, pick, c, an, origen="grupo", grupo="", tipster="",
                         evento="", deporte="Fútbol", seleccion="", inicio_ts=None,
                         fuentes=None, repeticiones=1, bot_id=None, link_telegram=None,
                         avatar_url=None):
    """Arma el diccionario listo para public.senales_hq."""
    bid = (bot_id or os.environ.get("BOT_ID") or BOT_ID).strip()
    return {
        "clave_unica": f"{clave}",
        "bot_id": bid,
        "origen": origen,
        "grupo": (grupo or "")[:140],
        "tipster": (tipster or "")[:140],
        "evento": (evento or "Evento")[:200],
        "deporte": (deporte or "Fútbol")[:60],
        "tipo": (pick.get("tipo") or "simple") if isinstance(pick, dict) else "simple",
        "seleccion": (seleccion or "")[:300],
        "cuota": float(c["cuota"]) if c.get("cuota") else None,
        "prob_real": round(float(c["p"]), 4) if c.get("p") is not None else None,
        "prob_mercado": round(float(c["p_mercado"]), 4) if c.get("p_mercado") is not None else None,
        "ev": round(float(c["ev"]), 4) if c.get("ev") is not None else None,
        "confianza": int(c["conf"]) if c.get("conf") is not None else None,
        "veredicto": c.get("veredicto") or "REVISAR",
        "stake": float(c.get("stake") or 0),
        "resumen": ((an or {}).get("resumen") or "")[:400],
        "razones": ((an or {}).get("razones") or [])[:5],
        "riesgos": ((an or {}).get("riesgos") or [])[:4],
        "resultado": "pendiente",
        "inicio_evento": _iso_desde_ts(inicio_ts),
        "repeticiones": int(repeticiones or 1),
        "fuentes": list(fuentes or []),
        "link_telegram": (link_telegram or "")[:300] or None,
        "avatar_url": (avatar_url or "")[:400] or None,
        "actualizado_en": _iso_ahora(),
    }


class PuenteHQ:
    def __init__(self, cfg=None, version="1.1.0"):
        cfg = cfg or {}
        self.url = (os.environ.get("SUPABASE_URL") or cfg.get("supabase_url") or "").strip().rstrip("/")
        self.clave = (os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or cfg.get("supabase_service_key") or "").strip()
        self.bot_id = (os.environ.get("BOT_ID") or cfg.get("bot_id") or BOT_ID).strip()
        self.bot_nombre = (os.environ.get("BOT_NOMBRE") or cfg.get("bot_nombre") or BOT_NOMBRE).strip()
        self.version = version
        self.activo = bool(self.url and self.clave)
        self.ultimo_error_http = None
        self._sin_columna_ejecucion_hasta = 0.0   # si Supabase aún no tiene la columna bots_estado.ejecucion
        if self.activo:
            log.info("Puente HeadQuarters (Supabase) ACTIVO [%s].", self.bot_id)

    def _pedir(self, metodo, ruta, cuerpo=None, extra=None):
        if not self.activo:
            return None
        datos = None if cuerpo is None else json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
        headers = {
            "apikey": self.clave,
            "Authorization": "Bearer " + self.clave,
            "Content-Type": "application/json",
        }
        if extra:
            headers.update(extra)
        req = urllib.request.Request(self.url + ruta, data=datos, method=metodo, headers=headers)
        self.ultimo_error_http = None
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                txt = resp.read().decode("utf-8", "replace").strip()
                return json.loads(txt) if txt else None
        except urllib.error.HTTPError as e:
            detalle = e.read().decode("utf-8", "replace")[:200]
            self.ultimo_error_http = (e.code, detalle)
            log.warning("HQ Supabase %s %s: %s", e.code, ruta.split("?")[0], detalle)
            return None
        except Exception as ex:
            log.warning("HQ Supabase error de red: %s", ex)
            return None

    def subir_avatar_grupo(self, chat_id, img_bytes):
        """Sube la foto de perfil del grupo de Telegram al bucket público avatares-grupos."""
        if not self.activo or not img_bytes:
            return None
        nombre = f"{abs(int(chat_id))}.jpg"
        headers = {
            "apikey": self.clave,
            "Authorization": "Bearer " + self.clave,
            "Content-Type": "image/jpeg",
            "x-upsert": "true",
        }
        req = urllib.request.Request(
            f"{self.url}/storage/v1/object/avatares-grupos/{nombre}",
            data=img_bytes,
            method="POST",
            headers=headers,
        )
        try:
            with urllib.request.urlopen(req, timeout=20):
                return f"{self.url}/storage/v1/object/public/avatares-grupos/{nombre}"
        except Exception as ex:
            log.warning("HQ subir_avatar_grupo %s: %s", chat_id, ex)
            return None

    def latir(self, estado="activo", motor_ia="", grupos=None, grupos_disponibles=None,
              picks_hoy=0, picks_total=0, max_analisis_dia=120, ultimo_error=None):
        if not self.activo:
            return False
        fila = {
            "bot_id": self.bot_id,
            "nombre": self.bot_nombre,
            "version": self.version,
            "estado": estado,
            "motor_ia": motor_ia or "",
            "grupos_escuchando": list(grupos or [])[:50],
            "grupos_disponibles": list(grupos_disponibles or [])[:200],
            "picks_hoy": int(picks_hoy or 0),
            "picks_total": int(picks_total or 0),
            "max_analisis_dia": int(max_analisis_dia or 120),
            "ultimo_error": (str(ultimo_error)[:300] if ultimo_error else None),
            "ultimo_latido": _iso_ahora(),
            "actualizado_en": _iso_ahora(),
        }
        # v1.7.0: qué commit corre y si se actualiza solo (HQ → Bots avisa si va atrasado).
        # Si la columna aún no existe en Supabase (falta dashboard/supabase/bots_ejecucion.sql), el latido sigue
        # sin ella: nunca se pierde el latido por esto. Se vuelve a probar cada hora.
        if time.time() >= self._sin_columna_ejecucion_hasta:
            fila["ejecucion"] = leer_ejecucion()
        r = self._enviar_latido(fila)
        if "ejecucion" in fila and self.ultimo_error_http and "ejecucion" in self.ultimo_error_http[1]:
            log.warning("Supabase aún no tiene la columna bots_estado.ejecucion: latido sin ella "
                        "(correr dashboard/supabase/bots_ejecucion.sql).")
            self._sin_columna_ejecucion_hasta = time.time() + 3600
            fila.pop("ejecucion", None)
            r = self._enviar_latido(fila)
        return r is not None or self.activo

    def _enviar_latido(self, fila):
        return self._pedir("POST", "/rest/v1/bots_estado?on_conflict=bot_id", [fila],
                           extra={"Prefer": "resolution=merge-duplicates,return=minimal"})

    def subir_senal(self, fila):
        if not self.activo or not fila:
            return False
        self._pedir("POST", "/rest/v1/senales_hq?on_conflict=clave_unica", [fila],
                    extra={"Prefer": "resolution=merge-duplicates,return=minimal"})
        return True

    def actualizar_resultado(self, clave, resultado, marcador=None):
        """Actualiza el resultado (ganada/perdida/nula) y marcador de una señal en senales_hq."""
        if not self.activo or not clave:
            return False
        res_norm = (resultado or "").strip().lower()
        if res_norm not in ("ganada", "perdida", "nula"):
            return False
        q = urllib.parse.quote(str(clave), safe="")
        self._pedir(
            "PATCH",
            f"/rest/v1/senales_hq?clave_unica=eq.{q}",
            {
                "resultado": res_norm,
                "marcador": (marcador or "")[:140] or None,
                "actualizado_en": _iso_ahora(),
            },
            extra={"Prefer": "return=minimal"},
        )
        return True

    def leer_grupos_activos(self):
        """Lee los IDs de grupos activados desde HeadQuarters (public.bots_grupos_config)."""
        if not self.activo:
            return []
        q = urllib.parse.quote(self.bot_id, safe="")
        res = self._pedir("GET", f"/rest/v1/bots_grupos_config?bot_id=eq.{q}&select=grupos_ids&limit=1")
        if res is None:
            return None  # Fallo de lectura: conservar la última selección válida.
        if isinstance(res, list) and res:
            raw = res[0].get("grupos_ids") or []
            out = []
            for x in raw:
                try:
                    out.append(int(x))
                except (TypeError, ValueError):
                    pass
            return out
        return []

    def leer_comandos_pendientes(self):
        if not self.activo:
            return []
        q = urllib.parse.quote(self.bot_id, safe="")
        res = self._pedir(
            "GET",
            f"/rest/v1/bots_comandos?bot_id=eq.{q}&estado=eq.pendiente&order=creado_en.asc&limit=10",
        )
        return res if isinstance(res, list) else []

    def marcar_comando(self, cmd_id, estado="ejecutado", respuesta=""):
        if not self.activo or not cmd_id:
            return False
        q = urllib.parse.quote(str(cmd_id), safe="")
        self._pedir(
            "PATCH",
            f"/rest/v1/bots_comandos?id=eq.{q}",
            {
                "estado": estado,
                "respuesta": (respuesta or "")[:300],
                "ejecutado_en": _iso_ahora(),
            },
            extra={"Prefer": "return=minimal"},
        )
        return True
