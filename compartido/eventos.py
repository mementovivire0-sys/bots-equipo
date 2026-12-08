# -*- coding: utf-8 -*-
"""
Contrato de eventos v1 — cómo los bots le cuentan al dashboard lo que pasa.

    from compartido.eventos import crear_evento, publicar
    publicar(crear_evento("analista_apuestas", "1.0.0", "pick",
                          {"evento": "Real Madrid vs Atlético", "mercado": "h2h", "cuota": 2.1,
                           "veredicto": "BUENA", "ev": 0.05, "stake_u": 1.5}))

Por ahora cada bot escribe una línea JSON por evento en ~/.bots_equipo/eventos/<bot>.jsonl
y el dashboard lee esos archivos. Cuando los bots corran en PCs distintas, solo cambia
publicar()/leer() (ver cerebro/decisiones) — el formato del evento se queda igual.
Solo librería estándar (AVISOS A002).
"""
import datetime as dt
import json
import os
import re
import uuid

CONTRATO_VERSION = 1
BOTS = {"analista_apuestas", "copytrading", "dashboard", "otro"}
# Campos obligatorios dentro de "datos" para cada tipo. Se pueden añadir opcionales libremente.
TIPOS = {
    "estado": {"vivo": bool},
    "error": {"mensaje": str},
    "pick": {"evento": str, "mercado": str, "cuota": (int, float), "veredicto": str},
    "resultado": {"pick_id": str, "ganado": bool},
    "operacion": {"simbolo": str, "lado": str, "lote": (int, float)},
    "resumen": {"texto": str},
}
CARPETA = os.path.join(os.path.expanduser("~"), ".bots_equipo", "eventos")


def crear_evento(bot, version_bot, tipo, datos, ts=None):
    ts = ts or dt.datetime.now(dt.timezone.utc)
    ev = {
        "version_contrato": CONTRATO_VERSION,
        "id": "%s-%d-%s" % (bot, int(ts.timestamp() * 1000), uuid.uuid4().hex[:6]),
        "bot": bot,
        "version_bot": version_bot,
        "tipo": tipo,
        "ts": ts.isoformat(),
        "datos": datos,
    }
    validar(ev)
    return ev


def validar(ev):
    """Lanza ValueError con un mensaje claro si el evento no cumple el contrato."""
    if not isinstance(ev, dict):
        raise ValueError("el evento debe ser un dict")
    faltan = {"version_contrato", "id", "bot", "version_bot", "tipo", "ts", "datos"} - set(ev)
    if faltan:
        raise ValueError("faltan campos: %s" % ", ".join(sorted(faltan)))
    sobran = set(ev) - {"version_contrato", "id", "bot", "version_bot", "tipo", "ts", "datos"}
    if sobran:
        raise ValueError("campos no permitidos (van dentro de 'datos'): %s" % ", ".join(sorted(sobran)))
    if ev["version_contrato"] != CONTRATO_VERSION:
        raise ValueError("version_contrato debe ser %d" % CONTRATO_VERSION)
    if ev["bot"] not in BOTS:
        raise ValueError("bot desconocido: %r" % ev["bot"])
    if not re.fullmatch(r"\d+\.\d+\.\d+", str(ev["version_bot"])):
        raise ValueError("version_bot debe ser tipo 1.2.3")
    if ev["tipo"] not in TIPOS:
        raise ValueError("tipo desconocido: %r" % ev["tipo"])
    try:
        t = dt.datetime.fromisoformat(str(ev["ts"]).replace("Z", "+00:00"))
    except ValueError:
        raise ValueError("ts no es ISO 8601")
    if t.tzinfo is None:
        raise ValueError("ts debe llevar zona horaria (UTC)")
    if not isinstance(ev["datos"], dict):
        raise ValueError("datos debe ser un objeto")
    for campo, tipo_py in TIPOS[ev["tipo"]].items():
        if campo not in ev["datos"]:
            raise ValueError("a datos le falta '%s' (tipo %s)" % (campo, ev["tipo"]))
        v = ev["datos"][campo]
        if not isinstance(v, tipo_py) or (tipo_py is not bool and isinstance(v, bool)):
            raise ValueError("datos.%s tiene un tipo incorrecto" % campo)
    return True


def publicar(ev, carpeta=None):
    """Añade el evento al archivo del bot. Nunca rompe al bot: si falla, devuelve False."""
    try:
        validar(ev)
        carpeta = carpeta or CARPETA
        os.makedirs(carpeta, exist_ok=True)
        with open(os.path.join(carpeta, ev["bot"] + ".jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps(ev, ensure_ascii=False) + "\n")
        return True
    except Exception:
        return False


def leer(carpeta=None, bot=None, desde_ts=None):
    """Devuelve los eventos válidos (los inválidos se saltan), del más viejo al más nuevo."""
    carpeta = carpeta or CARPETA
    if not os.path.isdir(carpeta):
        return []
    res = []
    for nombre in sorted(os.listdir(carpeta)):
        if not nombre.endswith(".jsonl") or (bot and nombre != bot + ".jsonl"):
            continue
        with open(os.path.join(carpeta, nombre), encoding="utf-8") as f:
            for linea in f:
                try:
                    ev = json.loads(linea)
                    validar(ev)
                except (ValueError, json.JSONDecodeError):
                    continue
                if desde_ts and ev["ts"] < desde_ts:
                    continue
                res.append(ev)
    return sorted(res, key=lambda e: e["ts"])
