# -*- coding: utf-8 -*-
"""Llamadas a Claude: 1) sacar los picks de un mensaje (texto o foto)  2) analizarlos."""
import base64
import json
import logging

import anthropic

log = logging.getLogger("analista")

MERCADOS = ["ganador", "doble_oportunidad", "empate_no_apuesta", "handicap", "total",
            "ambos_marcan", "jugador", "corners", "tarjetas", "otro"]
LADOS = ["equipo", "empate", "equipo_o_empate", "cualquiera_gana", "over", "under", "si", "no", "otro"]

SELECCION = {
    "type": "object",
    "properties": {
        "deporte": {"type": "string", "description": "Futbol, Baloncesto, Beisbol, Tenis, Hockey, Futbol americano, MMA, etc."},
        "liga": {"type": ["string", "null"]},
        "sport_key": {"type": ["string", "null"],
                      "description": "La clave EXACTA de la lista de deportes disponibles que corresponda a esta liga, o null si no esta."},
        "local": {"type": ["string", "null"], "description": "Equipo/jugador local, nombre en INGLES como lo usa la prensa internacional (ej. 'Bayern Munich', 'Inter Milan', 'Los Angeles Lakers')."},
        "visitante": {"type": ["string", "null"], "description": "Equipo/jugador visitante, en INGLES."},
        "fecha_hora": {"type": ["string", "null"], "description": "Inicio del partido en ISO 8601 con zona horaria, si se puede deducir."},
        "mercado": {"type": "string", "enum": MERCADOS},
        "mercado_api": {"type": ["string", "null"], "enum": ["h2h", "spreads", "totals", "btts", None],
                        "description": "h2h = ganador, doble oportunidad o empate no apuesta del partido completo; spreads = handicap del partido; totals = total de puntos/goles del partido; btts = ambos equipos marcan (solo futbol); null para todo lo demas (jugadores, corners, tarjetas, 1a mitad...)."},
        "lado": {"type": "string", "enum": LADOS,
                 "description": "equipo = gana el equipo elegido (o su handicap / empate no apuesta); equipo_o_empate = doble oportunidad 1X/X2; cualquiera_gana = 12; over/under para totales; si/no para ambos_marcan."},
        "equipo_elegido": {"type": ["string", "null"], "description": "En INGLES, el equipo al que se apuesta (ganador, handicap, doble oportunidad, empate no apuesta)."},
        "linea": {"type": ["number", "null"], "description": "Linea del handicap (ej. -1.5) o del total (ej. 2.5)."},
        "seleccion_texto": {"type": "string", "description": "La apuesta en espanol, corta y clara. Ej: 'Mas de 2.5 goles', 'Lakers -5.5', 'Gana Real Madrid', 'Ambos marcan: Si'."},
        "cuota": {"type": ["number", "null"], "description": "Cuota DECIMAL de esta seleccion. Americanas: +150 -> 2.50 ; -120 -> 1.833 ; -180 -> 1.556."},
    },
    "required": ["deporte", "mercado", "lado", "seleccion_texto"],
}

HERRAMIENTA_EXTRAER = {
    "name": "registrar_pronosticos",
    "description": "Registra los pronosticos deportivos NUEVOS del mensaje. Lista vacia si no hay ninguno.",
    "input_schema": {
        "type": "object",
        "properties": {
            "pronosticos": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "tipo": {"type": "string", "enum": ["simple", "combinada"]},
                        "cuota_total": {"type": ["number", "null"], "description": "Cuota decimal total (en combinadas, la total)."},
                        "stake_tipster": {"type": ["string", "null"], "description": "Stake/unidades que recomienda el tipster, tal cual."},
                        "selecciones": {"type": "array", "items": SELECCION},
                    },
                    "required": ["tipo", "selecciones"],
                },
            }
        },
        "required": ["pronosticos"],
    },
}

SISTEMA_EXTRAER = """Lees mensajes de grupos de Telegram de pronosticos deportivos (en espanol, a veces con capturas de boletos de apuestas) y sacas SOLO los pronosticos nuevos que alguien propone apostar.

SI registra las capturas de boletos ABIERTOS o pendientes (dicen "abierto", "pendiente", "cerrar apuesta", "cash out", "apuesta realizada", "jugada realizada"): son picks que el tipster ya jugo y que se pueden seguir.
NO registres: apuestas ya RESUELTAS (✅ ❌ "verde", "ganada", "perdida", "cobrado", "pagada", "nula"), publicidad, saludos, promociones de casas, preguntas, ni charla.
Si el boleto muestra la hora del partido en otra zona horaria (ej. casas de Mexico), conviertela a la hora local que te doy si puedes deducirla.
Una combinada/parley = UN pronostico tipo "combinada" con varias selecciones. Varias apuestas sueltas en un mensaje = varios pronosticos "simple".
Si no hay cuota, deja cuota en null. Convierte SIEMPRE cuotas americanas a decimales (+150 -> 2.50, -180 -> 1.556).
Para Empate No Apuesta (DNB / Sin Empate): usa mercado="empate_no_apuesta", mercado_api="h2h", lado="equipo", equipo_elegido="<equipo>".
Para Ambos Marcan (BTTS / Gol-Gol): usa mercado="ambos_marcan", mercado_api="btts", lado="si" o "no".
Usa la fecha y hora actual que te doy para deducir "hoy", "manana", "21:00", etc. (si no dicen zona horaria, asume la hora local que te doy).
Responde siempre llamando a registrar_pronosticos."""

HERRAMIENTA_VEREDICTO = {
    "name": "veredicto",
    "description": "Entrega el analisis final calibrado del pronostico.",
    "input_schema": {
        "type": "object",
        "properties": {
            "probabilidad": {"type": "number", "description": "Probabilidad real estimada (0 a 1) de que el pronostico COMPLETO se cumpla (en DNB: probabilidad condicional de ganar sin contar el empate)."},
            "probs_selecciones": {"type": "array", "items": {"type": "number"}, "description": "Probabilidad real de cada seleccion, en el mismo orden."},
            "notas_selecciones": {"type": "array", "items": {"type": "string"},
                                  "description": "En combinadas: una nota corta por seleccion, en el mismo orden (dato clave y si sola tiene valor)."},
            "impacto_noticias": {"type": "string", "enum": ["ninguno", "menor", "fuerte"],
                                 "description": "Fuerza de noticias recientes que el mercado quiza aun no descuenta totalmente: 'ninguno' (datos normales ya en la cuota), 'menor' (rotacion menor, fatiga, duda), 'fuerte' (baja estrella confirmada de ultima hora, equipo suplente confirmado, clima extremo en totales)."},
            "partido_iniciado": {"type": "boolean", "description": "true si alguno de los partidos ya empezo o ya termino segun la fecha/hora actual, ESPN o noticias."},
            "confianza": {"type": "integer", "description": "1-10: que tan solida es tu estimacion (baja si faltan datos de mercado o noticias; NO mide si el equipo es favorito)."},
            "razones": {"type": "array", "items": {"type": "string"}, "description": "Maximo 3 razones concretas y verificables (cifras, forma, bajas, goles/puntos, situacion de tabla)."},
            "riesgos": {"type": "array", "items": {"type": "string"}, "description": "Maximo 2 riesgos concretos o alertas (cuota caida, rotacion, varianza, falta de datos)."},
            "resumen": {"type": "string", "description": "Una sola frase directa con la conclusion de valor."},
        },
        "required": ["probabilidad", "impacto_noticias", "partido_iniciado", "confianza", "razones", "resumen"],
    },
}

SISTEMA_ANALIZAR = """Eres un analista cuantitativo de apuestas deportivas especializado en VALUE BETTING PURO (valor esperado positivo a largo plazo, a cualquier cuota). Tu unico trabajo es estimar la probabilidad REAL con la maxima calibracion posible: el sistema calcula despues el EV, el veredicto y el stake. NO infles probabilidades para agradar ni las hundas por miedo.

Metodo estricto:
1. ANCLAJE AL MERCADO (Pinnacle / consenso Power-devig):
   - Si recibes `p_justa` de Pinnacle o consenso de varias casas, ese es tu PUNTO DE PARTIDA obligatorio.
   - NO vuelvas a sumar ventaja por factores publicos que el mercado YA desconto (localia, posicion en tabla, plantilla superior, racha conocida de hace semanas).
   - Solo muevete respecto a `p_justa` si existe informacion concreta, reciente o asimetrica: bajas/lesiones confirmadas de ultima hora, alineaciones confirmadas con rotaciones, back-to-back o viaje pesado en NBA/NHL, lanzador abridor confirmado en MLB, clima fuerte en totales, motivacion real (nada en juego vs descenso/titulo).
   - Califica honestamente `impacto_noticias`:
     * "ninguno": todo es info ya publica/descontada -> muevete maximo 0-1.5 puntos respecto a `p_justa`.
     * "menor": duda relevante, fatiga o contexto tactico leve -> maximo 2-3.5 puntos.
     * "fuerte": baja clave recien confirmada, once alternativo confirmado o cambio fuerte de contexto -> hasta 4-6.5 puntos.
2. SIN DATOS DE MERCADO (`p_justa` ausente):
   - Usa `estadisticas_espn` (tabla, record casa/fuera, forma reciente, goles/puntos) + noticias web.
   - Recuerda que la cuota del tipster incluye margen de casa (5-9% en mercados secundarios/ligas chicas), asi que la probabilidad real suele ser MENOR que `1 / cuota`.
   - Se especialmente conservador y baja `confianza` (maximo 6-7 sin mercado).
FLASHSCORE (`contexto.flashscore_por_seleccion`, si viene): datos leidos de Flashscore para ese partido.
   - `bajas_confirmadas` y `alineaciones` son informacion concreta: cuentan para `impacto_noticias` solo si afectan a titulares importantes y el mercado aun no las desconto.
   - `forma_ultimos_5`, `tabla`, `h2h` y `previa_flashscore` son info publica: con `p_justa` ya estan descontadas; sin mercado, usalas como base junto a ESPN.
   - Si el partido esta en vivo (`fase` en_vivo/descanso), usa `marcador`, `minuto`, `estadisticas_partido` (xG, tiros, corners, tarjetas) e `incidentes_clave`: para corners/tarjetas/goles en vivo son la evidencia principal.
   - Cita en `razones` el dato de Flashscore que uses (ej. "Flashscore: 3 bajas en defensa del local").
3. HISTORIAL DEL TIPSTER Y CALIBRACION:
   - Revisa `contexto.tipster_historial`: si un tipster tiene muestra amplia (>15 picks) con ROI muy negativo, se mas esceptico ante argumentos sin respaldo de mercado; si tiene historial positivo en ligas menores, ponderalo con prudencia (sin superar nunca la eficiencia de Pinnacle).
   - Si recibes `contexto.sesgo_historico_bot`, tenlo presente para corregir sobreconfianza o pesimismo previo.
   - Si recibes `contexto.conflictos_grupos`, mencionalo como alerta y analiza por que el mercado o los datos favorecen un lado.
4. COMBINADAS (PARLEYS):
   - Evalua CADA seleccion por separado en `probs_selecciones` y explica cada pata en `notas_selecciones`.
   - Si las patas son de partidos distintos, `probabilidad` DEBE coincidir con el producto de `probs_selecciones`.
   - Si dos patas son del MISMO partido (Same-Game Parlay), adviertelo en riesgos y ajusta la correlacion (ej. gana favorito + mas de 2.5 goles estan positivamente correlacionados).
5. PARTIDO YA INICIADO / ALERTAS:
   - Marca `partido_iniciado=true` si la hora de inicio ya paso, si ESPN indica estado "in"/"post", o si las noticias confirman que ya empezo/termino.
   - Alerta si la cuota del tipster parece desactualizada frente a `mejor_cuota` o `pinnacle_cuota`, o si es liga muy menor sin liquidez.
6. CALIBRACION:
   - Si asignas 65%, debe cumplirse 65 de cada 100 veces. Si asignas 35% a cuota 3.40, eso es +19% EV (excelente value bet aunque gane 1 de cada 3).

Escribe en espanol, directo, sin relleno ni frases vacias; solo datos concretos (nombres, cifras, forma). Termina SIEMPRE llamando a la herramienta veredicto."""

# Configuraciones posibles de la busqueda web (de la mas nueva a la mas vieja).
WEB_SEARCH_OPCIONES = [
    lambda n: {"type": "web_search_20260318", "name": "web_search", "max_uses": n, "allowed_callers": ["direct"]},
    lambda n: {"type": "web_search_20250305", "name": "web_search", "max_uses": n},
]


class SinCredito(Exception):
    pass


class IA:
    def __init__(self, api_key, modelo_extraer, modelo_analizar, busquedas=3):
        self.cli = anthropic.AsyncAnthropic(api_key=api_key, max_retries=3, timeout=180)
        self.m_ext = modelo_extraer
        self.m_ana = modelo_analizar
        self.busquedas = int(busquedas or 0)
        self.ws_idx = 0 if self.busquedas > 0 else len(WEB_SEARCH_OPCIONES)

    async def _crear(self, **kw):
        try:
            return await self.cli.messages.create(**kw)
        except anthropic.BadRequestError as e:
            if "credit" in str(e).lower() or "balance" in str(e).lower():
                raise SinCredito(str(e))
            raise
        except anthropic.PermissionDeniedError as e:
            raise SinCredito(str(e))

    # ------------------------------------------------------------ extraer
    async def extraer(self, texto, imagenes, deportes, ahora_txt):
        contenido = []
        for img in imagenes[:4]:
            contenido.append({"type": "image", "source": {
                "type": "base64", "media_type": "image/jpeg",
                "data": base64.b64encode(img).decode()}})
        lista = "\n".join("%s: %s (%s)" % (d["key"], d.get("title", ""), d.get("group", "")) for d in deportes) \
            or "(no hay lista: deja sport_key en null)"
        contenido.append({"type": "text", "text":
                          "Fecha y hora actual (hora local): %s\n\nDeportes disponibles (sport_key):\n%s\n\n"
                          "MENSAJE DEL GRUPO:\n%s" % (ahora_txt, lista, texto or "(solo imagen)")})
        r = await self._crear(
            model=self.m_ext, max_tokens=2500, system=SISTEMA_EXTRAER,
            tools=[HERRAMIENTA_EXTRAER],
            tool_choice={"type": "tool", "name": "registrar_pronosticos"},
            messages=[{"role": "user", "content": contenido}])
        for b in r.content:
            if b.type == "tool_use" and b.name == "registrar_pronosticos":
                picks = (b.input or {}).get("pronosticos") or []
                return [p for p in picks if p.get("selecciones")]
        return []

    # ------------------------------------------------------------ analizar
    async def analizar(self, pick, mercados, contexto, ahora_txt, estadisticas=None):
        datos = {
            "pronostico": pick,
            "datos_de_mercado_por_seleccion": mercados,
            "estadisticas_espn_por_seleccion": estadisticas or [],
            "contexto": contexto,
        }
        texto = ("Fecha y hora actual (hora local): %s\n\nAnaliza este pronostico. Datos en JSON:\n%s"
                 % (ahora_txt, json.dumps(datos, ensure_ascii=False, indent=1)))
        msgs = [{"role": "user", "content": texto}]

        while True:
            web_activa = self.ws_idx < len(WEB_SEARCH_OPCIONES)
            tools = [HERRAMIENTA_VEREDICTO]
            if web_activa:
                tools = [WEB_SEARCH_OPCIONES[self.ws_idx](self.busquedas), HERRAMIENTA_VEREDICTO]
            try:
                res = await self._analizar_con(tools, msgs)
                res["_meta"] = {"web_ok": web_activa, "stats_ok": any(bool(x) for x in (estadisticas or []))}
                return res
            except anthropic.BadRequestError as e:
                if web_activa and ("web_search" in str(e) or "tool" in str(e).lower()):
                    log.warning("Busqueda web no aceptada (%s). Pruebo otra configuracion.", str(e)[:200])
                    self.ws_idx += 1
                    continue
                raise

    async def _analizar_con(self, tools, msgs, sistema=SISTEMA_ANALIZAR, nombre="veredicto"):
        msgs = list(msgs)
        forzar = len(tools) == 1
        for _ in range(4):
            r = await self._crear(
                model=self.m_ana, max_tokens=3000, system=sistema, tools=tools,
                tool_choice={"type": "tool", "name": nombre} if forzar else {"type": "auto"},
                messages=msgs)
            for b in r.content:
                if b.type == "tool_use" and b.name == nombre:
                    return b.input or {}
            # no llamo a veredicto todavia: sigo la conversacion
            msgs.append({"role": "assistant", "content": r.content})
            if r.stop_reason == "pause_turn":
                continue
            msgs.append({"role": "user", "content": "Ya tienes la informacion. Llama ahora a la herramienta %s." % nombre})
            forzar = True
        raise RuntimeError("La IA no entrego veredicto")

    async def consulta_json(self, sistema, texto, esquema, investigar=None):
        herr = {"name": "respuesta", "description": "Entrega la respuesta final.", "input_schema": esquema}
        if investigar:
            texto += "\n\nAntes de responder, usa la busqueda web para esto: " + investigar
        msgs = [{"role": "user", "content": texto}]
        sistema = sistema + "\nTermina SIEMPRE llamando a la herramienta respuesta."
        while True:
            web_activa = bool(investigar) and self.ws_idx < len(WEB_SEARCH_OPCIONES)
            tools = [herr]
            if web_activa:
                tools = [WEB_SEARCH_OPCIONES[self.ws_idx](max(self.busquedas, 3)), herr]
            try:
                res = await self._analizar_con(tools, msgs, sistema, "respuesta")
                res["_meta"] = {"web_ok": web_activa}
                return res
            except anthropic.BadRequestError as e:
                if len(tools) > 1:
                    self.ws_idx += 1
                    continue
                raise
