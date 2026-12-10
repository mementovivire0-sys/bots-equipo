# -*- coding: utf-8 -*-
"""
Puente ligero con Supabase para el Asistente de Boleto (KingDeportes).
Lee órdenes pendientes de public.ordenes_boleto, actualiza su estado en tiempo real
y envía latidos a public.bots_estado para verse en HQ → Bots.
"""
from __future__ import annotations

import datetime as dt
import json
import logging
import os

import httpx

log = logging.getLogger("asistente_boleto")


def leer_ejecucion() -> dict:
    """Lee el archivo de estado que escribe herramientas/actualizador.py (HQ_EJECUCION_ARCHIVO)."""
    ruta = os.environ.get("HQ_EJECUCION_ARCHIVO")
    if not ruta:
        return {"modo": "manual"}
    try:
        with open(ruta, encoding="utf-8") as f:
            datos = json.load(f)
        return datos if isinstance(datos, dict) else {"modo": "automatico", "estado": "desconocido"}
    except (OSError, ValueError):
        return {"modo": "automatico", "estado": "desconocido"}


class PuenteSupabase:
    def __init__(self, cfg: dict, version: str = "1.0.0"):
        self.url = (os.environ.get("SUPABASE_URL") or cfg.get("supabase_url") or "").strip().rstrip("/")
        self.clave = (
            os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
            or cfg.get("supabase_service_role_key")
            or ""
        ).strip()
        self.bot_id = (os.environ.get("BOT_ID") or cfg.get("bot_id") or "asistente_kingdeportes").strip()
        self.bot_nombre = (
            os.environ.get("BOT_NOMBRE")
            or cfg.get("bot_nombre")
            or "Asistente Boleto · KingDeportes"
        ).strip()
        self.usuario_id = (os.environ.get("USUARIO_ID") or cfg.get("usuario_id") or "").strip()
        self.version = version
        self.activo = bool(self.url and self.clave)

    def _headers(self, prefer: str = "") -> dict:
        h = {
            "apikey": self.clave,
            "Authorization": f"Bearer {self.clave}",
            "Content-Type": "application/json",
        }
        if prefer:
            h["Prefer"] = prefer
        return h

    def latir(self, estado: str = "activo", ultimo_error: str = "") -> bool:
        if not self.activo:
            return False
        fila = {
            "bot_id": self.bot_id,
            "nombre": self.bot_nombre,
            "estado": estado,
            "version": self.version,
            "grupos_escuchando": ["KingDeportes (Asistente local)"],
            "ultimo_latido": dt.datetime.now(dt.timezone.utc).isoformat(),
            "ultimo_error": ultimo_error or None,
            "ejecucion": leer_ejecucion(),
            "actualizado_en": dt.datetime.now(dt.timezone.utc).isoformat(),
        }
        try:
            r = httpx.post(
                f"{self.url}/rest/v1/bots_estado?on_conflict=bot_id",
                headers=self._headers("resolution=merge-duplicates,return=minimal"),
                json=fila,
                timeout=10,
            )
            return r.status_code < 300
        except Exception as e:
            log.debug("No se pudo enviar latido: %s", e)
            return False

    def leer_ordenes_pendientes(self) -> list[dict]:
        if not self.activo:
            return []
        params = {
            "select": "*",
            "estado": "eq.pendiente",
            "casa": "eq.KingDeportes",
            "order": "creado_en.asc",
            "limit": "5",
        }
        if self.usuario_id:
            params["usuario_id"] = f"eq.{self.usuario_id}"
        try:
            r = httpx.get(
                f"{self.url}/rest/v1/ordenes_boleto",
                headers=self._headers(),
                params=params,
                timeout=10,
            )
            if r.status_code < 300:
                return r.json() or []
        except Exception as e:
            log.warning("Error leyendo ordenes_boleto: %s", e)
        return []

    def actualizar_orden(
        self,
        orden_id: str,
        estado: str,
        mensaje_estado: str = "",
        cuota_encontrada: str | None = None,
    ) -> bool:
        if not self.activo or not orden_id:
            return False
        datos = {
            "estado": estado,
            "mensaje_estado": mensaje_estado,
            "actualizado_en": dt.datetime.now(dt.timezone.utc).isoformat(),
        }
        if cuota_encontrada is not None:
            datos["cuota_encontrada"] = str(cuota_encontrada)
        try:
            r = httpx.patch(
                f"{self.url}/rest/v1/ordenes_boleto?id=eq.{orden_id}",
                headers=self._headers("return=minimal"),
                json=datos,
                timeout=10,
            )
            return r.status_code < 300
        except Exception as e:
            log.warning("Error actualizando orden %s: %s", orden_id, e)
            return False

    def liberar_ordenes_atascadas(self, max_seg: int = 90) -> int:
        """Marca como error órdenes que quedaron colgadas en 'en_proceso' (por reinicio o cierre de Chrome)."""
        if not self.activo:
            return 0
        params = {
            "select": "id,actualizado_en,creado_en",
            "estado": "eq.en_proceso",
            "casa": "eq.KingDeportes",
            "limit": "20",
        }
        if self.usuario_id:
            params["usuario_id"] = f"eq.{self.usuario_id}"
        try:
            r = httpx.get(
                f"{self.url}/rest/v1/ordenes_boleto",
                headers=self._headers(),
                params=params,
                timeout=10,
            )
            if r.status_code >= 300:
                return 0
            filas = r.json() or []
        except Exception as e:
            log.warning("Error revisando órdenes atascadas: %s", e)
            return 0

        ahora = dt.datetime.now(dt.timezone.utc)
        liberadas = 0
        for fila in filas:
            oid = fila.get("id")
            if not oid:
                continue
            if max_seg > 0:
                ts_txt = fila.get("actualizado_en") or fila.get("creado_en") or ""
                try:
                    ts = dt.datetime.fromisoformat(ts_txt.replace("Z", "+00:00"))
                    if (ahora - ts).total_seconds() < max_seg:
                        continue
                except Exception:
                    pass
            ok = self.actualizar_orden(
                oid,
                "error",
                "La preparación anterior se interrumpió o tardó demasiado. Pulsa Preparar de nuevo (no hace falta cerrar Chrome).",
            )
            if ok:
                liberadas += 1
        if liberadas:
            log.info("Liberadas %d orden(es) que habían quedado en_proceso.", liberadas)
        return liberadas

