# -*- coding: utf-8 -*-
"""
La IA del bot a traves de OpenRouter (openrouter.ai): una sola clave para Claude,
GPT, Gemini, DeepSeek... Se paga con tarjeta o con cripto (USDC).
Mismo uso que ia.py: extraer() y analizar().
"""
import asyncio
import base64
import json
import logging
import re

import httpx

from ia import (HERRAMIENTA_EXTRAER, HERRAMIENTA_VEREDICTO, SISTEMA_ANALIZAR,
                SISTEMA_EXTRAER)

log = logging.getLogger("analista")
URL = "https://openrouter.ai/api/v1/chat/completions"


class SinCredito(Exception):
    pass


def _funcion(h):
    return {"type": "function", "function": {"name": h["name"], "description": h["description"],
                                             "parameters": h["input_schema"]}}


def _json_de(texto):
    t = re.sub(r"^```(?:json)?\s*|\s*```$", "", (texto or "").strip())
    try:
        return json.loads(t)
    except ValueError:
        m = re.search(r"\{.*\}", t, re.S)
        return json.loads(m.group(0)) if m else {}


class IA:
    def __init__(self, api_key, modelo_extraer, modelo_analizar, busquedas=3):
        self.key = api_key
        self.m_ext = modelo_extraer
        self.m_ana = modelo_analizar
        self.web = int(busquedas or 0) > 0
        self.http = httpx.AsyncClient(timeout=240)

    async def _llamar(self, cuerpo):
        for intento in range(5):
            try:
                r = await self.http.post(URL, json=cuerpo, headers={
                    "Authorization": "Bearer " + self.key,
                    "HTTP-Referer": "https://localhost/analista-apuestas", "X-Title": "Analista de apuestas"})
            except httpx.HTTPError as e:
                log.warning("OpenRouter sin conexion: %s", e)
                await asyncio.sleep(10)
                continue
            if r.status_code == 200:
                d = r.json()
                if d.get("error"):
                    raise RuntimeError("OpenRouter: %s" % str(d["error"])[:300])
                return d
            if r.status_code in (401, 402, 403):
                raise SinCredito(r.text[:300])
            if r.status_code in (429, 500, 502, 503):
                await asyncio.sleep(15 * (intento + 1))
                continue
            raise RuntimeError("OpenRouter %s: %s" % (r.status_code, r.text[:300]))
        raise RuntimeError("OpenRouter no respondio")

    async def _con_herramienta(self, modelo, sistema, contenido, herramienta):
        cuerpo = {"model": modelo, "max_tokens": 3000, "temperature": 0.2,
                  "messages": [{"role": "system", "content": sistema}, {"role": "user", "content": contenido}],
                  "tools": [_funcion(herramienta)],
                  "tool_choice": {"type": "function", "function": {"name": herramienta["name"]}}}
        d = await self._llamar(cuerpo)
        msg = (d.get("choices") or [{}])[0].get("message") or {}
        for tc in msg.get("tool_calls") or []:
            if (tc.get("function") or {}).get("name") == herramienta["name"]:
                return _json_de(tc["function"].get("arguments"))
        return _json_de(msg.get("content"))

    async def extraer(self, texto, imagenes, deportes, ahora_txt):
        lista = "\n".join("%s: %s (%s)" % (d["key"], d.get("title", ""), d.get("group", "")) for d in deportes) \
            or "(no hay lista: deja sport_key en null)"
        contenido = [{"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(i).decode()}}
                     for i in imagenes[:4]]
        contenido.append({"type": "text", "text": "Fecha y hora actual (hora local): %s\n\nDeportes disponibles (sport_key):\n%s\n\n"
                                                  "MENSAJE DEL GRUPO:\n%s" % (ahora_txt, lista, texto or "(solo imagen)")})
        d = await self._con_herramienta(self.m_ext, SISTEMA_EXTRAER, contenido, HERRAMIENTA_EXTRAER)
        return [p for p in (d.get("pronosticos") or []) if p.get("selecciones")]

    async def analizar(self, pick, mercados, contexto, ahora_txt, estadisticas=None):
        texto = ("Fecha y hora actual (hora local): %s\n\nAnaliza este pronostico. Datos en JSON:\n%s"
                 % (ahora_txt, json.dumps({
                     "pronostico": pick,
                     "datos_de_mercado_por_seleccion": mercados,
                     "estadisticas_espn_por_seleccion": estadisticas or [],
                     "contexto": contexto,
                 }, ensure_ascii=False, indent=1)))
        stats_ok = any(bool(x) for x in (estadisticas or []))
        if self.web:
            try:   # ":online" = OpenRouter le agrega busqueda en internet al modelo
                res = await self._con_herramienta(self.m_ana + ":online", SISTEMA_ANALIZAR, texto, HERRAMIENTA_VEREDICTO)
                res["_meta"] = {"web_ok": True, "stats_ok": stats_ok}
                return res
            except SinCredito:
                raise
            except Exception as e:
                log.warning("Busqueda web de OpenRouter no disponible (%s); sigo sin ella.", str(e)[:150])
                self.web = False
        res = await self._con_herramienta(self.m_ana, SISTEMA_ANALIZAR, texto, HERRAMIENTA_VEREDICTO)
        res["_meta"] = {"web_ok": False, "stats_ok": stats_ok}
        return res

    async def consulta_json(self, sistema, texto, esquema, investigar=None):
        herr = {"name": "respuesta", "description": "Entrega la respuesta final.", "input_schema": esquema}
        if investigar:
            texto += "\n\nInvestiga en internet antes de responder: " + investigar
            if self.web:
                try:
                    res = await self._con_herramienta(self.m_ana + ":online", sistema, texto, herr)
                    res["_meta"] = {"web_ok": True}
                    return res
                except SinCredito:
                    raise
                except Exception as e:
                    log.warning("Busqueda web de OpenRouter fallo (%s).", str(e)[:150])
        res = await self._con_herramienta(self.m_ana, sistema, texto, herr)
        res["_meta"] = {"web_ok": False}
        return res
