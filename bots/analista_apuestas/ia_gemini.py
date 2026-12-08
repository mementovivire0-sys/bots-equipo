# -*- coding: utf-8 -*-
"""
La misma IA del bot, pero con Google Gemini (clave GRATIS de aistudio.google.com,
sin tarjeta). Mismo uso que ia.py: extraer() y analizar().
  - Extraer los picks: modelo rapido, devuelve JSON.
  - Investigar: busqueda limpia por partido en Google (con trazabilidad real de exito).
  - Veredicto: modelo mejor, devuelve JSON.
"""
import asyncio
import base64
import copy
import json
import logging
import re

import httpx

from ia import (HERRAMIENTA_EXTRAER, HERRAMIENTA_VEREDICTO, SISTEMA_ANALIZAR,
                SISTEMA_EXTRAER)

log = logging.getLogger("analista")
URL = "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent"
RESPALDO = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest", "gemini-flash-lite-latest"]
BUSCADORES = ["gemini-2.5-flash-lite", "gemini-flash-latest", "gemini-3.5-flash", "gemini-3.1-flash-lite"]


class SinCredito(Exception):
    pass


def _esquema(s):
    """JSON Schema de las herramientas -> esquema que acepta Gemini (sin tipos 'null')."""
    s = copy.deepcopy(s)

    def limpiar(n):
        if isinstance(n, dict):
            t = n.get("type")
            if isinstance(t, list):
                no_null = [x for x in t if x != "null"]
                n["type"] = no_null[0] if no_null else "string"
                if "null" in t:
                    n["nullable"] = True
            if isinstance(n.get("type"), str):
                n["type"] = n["type"].upper()
            if "enum" in n:
                n["enum"] = [x for x in n["enum"] if x is not None]
            for v in n.values():
                limpiar(v)
        elif isinstance(n, list):
            for v in n:
                limpiar(v)
    limpiar(s)
    return s


def _json_de(texto):
    t = (texto or "").strip()
    t = re.sub(r"^```(?:json)?\s*|\s*```$", "", t)
    try:
        return json.loads(t)
    except ValueError:
        m = re.search(r"\{.*\}", t, re.S)
        if m:
            return json.loads(m.group(0))
        raise


def _partidos_unicos(pick, mercados):
    """Extrae la lista deduplicada de partidos para hacer busquedas limpias y enfocadas."""
    sels = pick.get("selecciones") or []
    vistos, out = set(), []
    for i, s in enumerate(sels):
        m = mercados[i] if i < len(mercados) else None
        local = (m.get("local") if m and m.get("evento_encontrado") else None) or s.get("local") or ""
        visit = (m.get("visitante") if m and m.get("evento_encontrado") else None) or s.get("visitante") or ""
        nombre = ("%s vs %s" % (local, visit)).strip() if (local and visit) else (local or visit or s.get("seleccion_texto") or "")
        clave = nombre.lower()
        if not nombre or clave in vistos:
            continue
        vistos.add(clave)
        out.append({
            "partido": nombre,
            "liga": s.get("liga") or s.get("deporte") or "",
            "mercado": s.get("seleccion_texto") or "",
            "fecha": (m.get("inicio_utc") if m else None) or s.get("fecha_hora") or "",
        })
    return out


class IA:
    def __init__(self, api_key, modelo_extraer, modelo_analizar, busquedas=3, modelo_buscar="gemini-2.5-flash"):
        self.key = api_key
        self.m_ext = modelo_extraer
        self.m_ana = modelo_analizar
        self.m_bus = modelo_buscar
        self.max_busquedas = max(0, int(busquedas or 0))
        self.buscar = self.max_busquedas > 0
        self.http = httpx.AsyncClient(timeout=httpx.Timeout(75, connect=20))
        self.lock = asyncio.Semaphore(1)   # el plan gratis acepta pocas peticiones por minuto
        self.con_esquema = True
        self.muertos = set()
        self.buscadores = [modelo_buscar] + [m for m in BUSCADORES if m != modelo_buscar]

    async def _buscar(self, prompt):
        """Busqueda en Google; prueba varios modelos hasta encontrar uno que la permita gratis."""
        while self.buscar and self.buscadores:
            modelo = self.buscadores[0]
            try:
                async with self.lock:
                    r = await self.http.post(URL % modelo, headers={"x-goog-api-key": self.key}, json={
                        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                        "tools": [{"google_search": {}}], "generationConfig": {"temperature": 0.2}})
                    await asyncio.sleep(3)
            except httpx.HTTPError as e:
                log.warning("Busqueda sin conexion: %s", e)
                return ""
            if r.status_code == 200:
                return self._texto(r.json()).strip()
            if r.status_code in (429, 500, 503):
                # Intentar con el siguiente buscador una vez si esta saturado
                if len(self.buscadores) > 1:
                    self.buscadores.append(self.buscadores.pop(0))
                    log.info("Busqueda en %s ocupada (%s); roto a %s.", modelo, r.status_code, self.buscadores[0])
                else:
                    log.info("Busqueda ocupada (%s); sigo sin ella esta vez.", r.status_code)
                return ""
            if r.status_code in (401, 403):
                raise SinCredito(r.text[:300])
            log.warning("El modelo %s no permite busqueda en Google (%s). Pruebo otro.", modelo, r.status_code)
            self.buscadores.pop(0)
        if self.buscar:
            log.warning("Ningun modelo gratis permite busqueda en Google: analizo con cuotas y ESPN.")
            self.buscar = False
        return ""

    async def _llamar(self, modelo, cuerpo):
        async with self.lock:
            for intento in range(6):
                try:
                    r = await self.http.post(URL % modelo, json=cuerpo,
                                             headers={"x-goog-api-key": self.key})
                except httpx.HTTPError as e:
                    otro = next((m for m in RESPALDO if m != modelo and m not in self.muertos), None)
                    if isinstance(e, httpx.TimeoutException) and otro:
                        log.info("Gemini %s no responde a tiempo; uso %s.", modelo, otro)
                        modelo = otro
                    else:
                        log.warning("Gemini sin conexion: %s", e)
                        await asyncio.sleep(8)
                    continue
                if r.status_code == 200:
                    await asyncio.sleep(3)   # respiro para no pasar el limite por minuto
                    return r.json()
                if r.status_code in (429, 500, 503):
                    if intento >= 1:
                        otro = next((m for m in RESPALDO if m != modelo and m not in self.muertos), None)
                        if otro:
                            log.info("Gemini %s saturado (%s); uso %s para esta consulta.", modelo, r.status_code, otro)
                            modelo = otro
                            await asyncio.sleep(3)
                            continue
                    espera = 15 * (intento + 1)
                    log.info("Gemini ocupado/limite (%s). Espero %ss...", r.status_code, espera)
                    await asyncio.sleep(espera)
                    continue
                if r.status_code == 404:
                    sig = next((m for m in RESPALDO if m != modelo and m not in self.muertos), None)
                    self.muertos.add(modelo)
                    if not sig:
                        raise RuntimeError("Gemini 404: ningun modelo disponible")
                    log.warning("El modelo %s no esta disponible; uso %s.", modelo, sig)
                    for a in ("m_ext", "m_ana"):
                        if getattr(self, a) == modelo:
                            setattr(self, a, sig)
                    modelo = sig
                    continue
                if r.status_code in (401, 403) or "API_KEY" in r.text:
                    raise SinCredito(r.text[:300])
                raise RuntimeError("Gemini %s: %s" % (r.status_code, r.text[:400]))
            raise RuntimeError("Gemini no respondio despues de varios intentos")

    @staticmethod
    def _texto(resp):
        partes = (((resp.get("candidates") or [{}])[0].get("content") or {}).get("parts")) or []
        return "".join(p.get("text", "") for p in partes if not p.get("thought"))

    async def _json(self, modelo, sistema, partes, esquema):
        cuerpo = {
            "systemInstruction": {"parts": [{"text": sistema}]},
            "contents": [{"role": "user", "parts": partes}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
        }
        if self.con_esquema:
            cuerpo["generationConfig"]["responseSchema"] = _esquema(esquema)
        else:
            partes = partes + [{"text": "Responde SOLO con un JSON que siga este esquema:\n" + json.dumps(esquema)}]
            cuerpo["contents"][0]["parts"] = partes
        try:
            return _json_de(self._texto(await self._llamar(modelo, cuerpo)))
        except RuntimeError as e:
            if self.con_esquema and "400" in str(e):
                log.warning("Gemini no acepto el esquema; sigo sin el. (%s)", str(e)[:150])
                self.con_esquema = False
                return await self._json(modelo, sistema, partes, esquema)
            raise

    # ------------------------------------------------------------ extraer
    async def extraer(self, texto, imagenes, deportes, ahora_txt):
        partes = [{"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(i).decode()}}
                  for i in imagenes[:4]]
        lista = "\n".join("%s: %s (%s)" % (d["key"], d.get("title", ""), d.get("group", "")) for d in deportes) \
            or "(no hay lista: deja sport_key en null)"
        partes.append({"text": "Fecha y hora actual (hora local): %s\n\nDeportes disponibles (sport_key):\n%s\n\n"
                               "MENSAJE DEL GRUPO:\n%s" % (ahora_txt, lista, texto or "(solo imagen)")})
        d = await self._json(self.m_ext, SISTEMA_EXTRAER.replace("llamando a registrar_pronosticos", "con el JSON pedido"),
                             partes, HERRAMIENTA_EXTRAER["input_schema"])
        picks = (d or {}).get("pronosticos") or []
        return [p for p in picks if p.get("selecciones")]

    # ------------------------------------------------------------ analizar
    async def analizar(self, pick, mercados, contexto, ahora_txt, estadisticas=None):
        datos = json.dumps({
            "pronostico": pick,
            "datos_de_mercado_por_seleccion": mercados,
            "estadisticas_espn_por_seleccion": estadisticas or [],
            "contexto": contexto,
        }, ensure_ascii=False, indent=1)

        # Busqueda web limpia y enfocada POR PARTIDO (hasta max_busquedas / 3 partidos)
        bloques_web = []
        busquedas_ok = 0
        partidos = _partidos_unicos(pick, mercados)[:max(1, min(self.max_busquedas, 3))]
        if self.buscar and partidos:
            for pt in partidos:
                prompt_bus = (
                    "Fecha y hora actual: %s\n"
                    "Partido: %s (%s)%s\nApuesta a evaluar: %s\n"
                    "Busca en Google SOLO hechos verificables y recientes (ultimas 48h): "
                    "1) Confirma si el partido aun no empieza o ya esta en juego/terminado; "
                    "2) Bajas, lesiones, sancionados o alineacion probable/confirmada; "
                    "3) Rotaciones, fatiga/back-to-back, clima (si aplica) y motivacion; "
                    "4) Forma ultimos 5 partidos con goles/puntos. "
                    "Maximo 8 lineas en espanol, solo hechos y cifras. NO incluyas pronosticos ni tips de terceros."
                    % (ahora_txt, pt["partido"], pt["liga"],
                       " · " + pt["fecha"] if pt["fecha"] else "", pt["mercado"])
                )
                nota = await self._buscar(prompt_bus)
                if nota:
                    busquedas_ok += 1
                    bloques_web.append("[%s]\n%s" % (pt["partido"], nota))

        notas = "\n\n".join(bloques_web)
        texto = (
            "Fecha y hora actual (hora local): %s\n\nAnaliza este pronostico. Datos en JSON:\n%s\n\n"
            "INFORMACION RECIENTE ENCONTRADA EN INTERNET:\n%s"
            % (ahora_txt, datos, notas or "(no se pudieron obtener noticias web ahora mismo; se conservador y refleja esta limitacion en confianza)")
        )
        sistema = SISTEMA_ANALIZAR.replace("Termina SIEMPRE llamando a la herramienta veredicto.",
                                           "Responde con el JSON pedido.")
        res = await self._json(self.m_ana, sistema, [{"text": texto}], HERRAMIENTA_VEREDICTO["input_schema"])
        res = res or {}
        res["_meta"] = {
            "web_ok": busquedas_ok > 0,
            "busquedas_ok": busquedas_ok,
            "busquedas_total": len(partidos),
            "stats_ok": any(bool(x) for x in (estadisticas or [])),
        }
        return res

    async def consulta_json(self, sistema, texto, esquema, investigar=None):
        notas = await self._buscar(investigar) if (investigar and self.buscar) else ""
        if investigar:
            texto += "\n\nINFORMACION RECIENTE ENCONTRADA EN INTERNET:\n" + (
                notas or "(no se pudieron obtener noticias web ahora mismo; se conservador)")
        res = await self._json(self.m_ana, sistema, [{"text": texto}], esquema)
        res = res or {}
        res["_meta"] = {"web_ok": bool(notas)}
        return res
