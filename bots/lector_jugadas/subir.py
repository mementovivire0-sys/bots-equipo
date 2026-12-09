# -*- coding: utf-8 -*-
"""
SUBIR — guarda las jugadas en HQ (Supabase) por su API REST, sin librerías extra.

  - Tabla public.jugadas_hq y carpeta privada «capturas-jugadas» (SQL: dashboard/supabase/jugadas_hq.sql).
  - La clave vive SOLO en config.json de este PC (está en .gitignore). Nunca en GitHub ni en un chat.
  - Si Supabase no está configurado o falla, la jugada se queda en datos/jugadas.json con
    «subida»: false y se reintenta en la siguiente vuelta. Nunca se pierde.
"""
import json
import os
import urllib.error
import urllib.request

TABLA = "jugadas_hq"
CARPETA = "capturas-jugadas"


class Supabase:
    def __init__(self, cfg):
        self.url = (cfg.get("supabase_url") or "").rstrip("/")
        self.clave = cfg.get("supabase_clave_servicio") or ""
        self.activo = bool(self.url and self.clave)

    def _pedir(self, metodo, ruta, cuerpo=None, tipo="application/json", extra=None):
        datos = cuerpo if isinstance(cuerpo, (bytes, type(None))) else json.dumps(cuerpo).encode("utf-8")
        h = {"apikey": self.clave, "Authorization": "Bearer " + self.clave, "Content-Type": tipo}
        h.update(extra or {})
        req = urllib.request.Request(self.url + ruta, data=datos, method=metodo, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                txt = r.read().decode("utf-8", "replace")
                return json.loads(txt) if txt.strip() else None
        except urllib.error.HTTPError as e:
            raise RuntimeError("Supabase %s %s: %s" % (e.code, ruta.split("?")[0], e.read().decode("utf-8", "replace")[:200]))

    def subir_captura(self, ruta_local, nombre):
        with open(ruta_local, "rb") as f:
            self._pedir("POST", "/storage/v1/object/%s/%s" % (CARPETA, nombre), f.read(), "image/jpeg", {"x-upsert": "true"})
        return nombre

    def guardar(self, fila):
        """Inserta o actualiza por wa_id (no duplica si se reintenta)."""
        r = self._pedir("POST", "/rest/v1/%s?on_conflict=wa_id" % TABLA, [fila],
                        extra={"Prefer": "resolution=merge-duplicates,return=representation"})
        return (r or [{}])[0]

    def pendientes_de_resultado(self):
        return self._pedir("GET", "/rest/v1/%s?estado=eq.verificada&resultado=eq.pendiente&select=*" % TABLA) or []

    def poner_resultado(self, wa_id, cambios):
        self._pedir("PATCH", "/rest/v1/%s?wa_id=eq.%s" % (TABLA, urllib.request.quote(wa_id, safe="")), cambios,
                    extra={"Prefer": "return=minimal"})
