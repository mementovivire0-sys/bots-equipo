# -*- coding: utf-8 -*-
"""
COMPROBAR — todo lo que decide si una lectura de DeepSeek es buena, sin navegador.
Copiado y adaptado de ASIGNADORbot (jugada_dia.py: partir, _encajar, _espn, _tsdb, decidir,
revisar_borrador). ASIGNADORbot NO se importa ni se toca: este módulo es independiente.

Reglas (Rafa, 8 dic):
  - La captura se lee VARIAS veces y las lecturas tienen que coincidir (equipos, mercado, línea, fecha).
  - El partido tiene que existir en ESPN (o TheSportsDB) con esos equipos ese día.
  - Si algo no cuadra, NO entra como buena: queda «dudosa» para que un manager la revise en HQ.
  - Solo APIs gratis (ESPN, TheSportsDB). Cero pagos.
"""
import datetime as dt
import difflib
import json
import re
import unicodedata
import urllib.request

ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/"
TSDB = "https://www.thesportsdb.com/api/v1/json/123/eventsday.php"
TIPOS = {"over", "under", "ganador_local", "ganador_visitante", "empate", "ambos_marcan", "ambos_no",
         "doble_local", "doble_visitante", "otro"}


# ------------------------------------------------------------------ respuesta de DeepSeek
def _limpiar_bloque(t):
    t = (t or "").strip().strip('"“”«»').strip()
    t = re.sub(r"^(MENSAJE DE INVITACI[ÓO]N|MENSAJE DE LA JUGADA|PASO A PASO)[^\n]*\n", "", t, flags=re.I)
    return t.strip().strip('"“”').strip()


def _formato(t):
    """Línea en blanco antes de cada parte (DeepSeek a veces lo pega todo)."""
    parte = r"(?=⚽|📈|Para que el sistema|Cuando quede lista|[1-9]️?⃣)"
    t = re.sub(r"\s+" + parte + r"|(?<=\S)" + parte, "\n\n", t or "")
    return t.strip()


def partir(texto):
    """Respuesta de DeepSeek → {"bloque1", "datos"}. De los bloques solo se usa el 1.º (Rafa, 8 dic)."""
    partes = re.split(r"===\s*(BLOQUE\s*[123]|DATOS)\s*===", texto or "", flags=re.I)
    out = {}
    for i in range(1, len(partes) - 1, 2):
        out[partes[i].upper().replace(" ", "")] = partes[i + 1]
    datos = {}
    m = re.search(r"\{.*\}", out.get("DATOS", ""), flags=re.S)
    if m:
        for txt in (m.group(0), unicodedata.normalize("NFKC", m.group(0)).replace("\n", "")):
            try:
                datos = json.loads(txt)
                break
            except Exception:
                continue
    return {"bloque1": _formato(_limpiar_bloque(out.get("BLOQUE1", ""))), "datos": datos if isinstance(datos, dict) else {}}


# ------------------------------------------------------------------ nombres
def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(r"\bpsg\b", "paris saint germain", s)
    quita = {"fc", "cf", "cd", "club", "de", "deportivo", "sc", "ac", "afc", "the", "atletico", "real", "fk", "sk", "united", "city"}
    pal = [w for w in s.split() if w not in quita]
    return " ".join(pal) or s.strip()


def parecido(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    if a in b or b in a:
        return 0.95
    return difflib.SequenceMatcher(None, a, b).ratio()


def encajar(local, visitante, casa, fuera):
    """(puntaje, invertido) si los equipos son los mismos."""
    d = (parecido(local, casa) + parecido(visitante, fuera)) / 2
    inv = (parecido(local, fuera) + parecido(visitante, casa)) / 2
    return (d, False) if d >= inv else (inv, True)


# ------------------------------------------------------------------ comparar lecturas
def _linea(x):
    try:
        return round(float(str(x).replace(",", ".")), 2)
    except Exception:
        return None


def clave_lectura(datos):
    """Lo que tiene que coincidir entre lecturas para fiarse."""
    d = datos or {}
    return (norm(d.get("local")), norm(d.get("visitante")), str(d.get("tipo") or "").lower(), _linea(d.get("linea")))


def coinciden(a, b):
    ka, kb = clave_lectura(a), clave_lectura(b)
    return (parecido(a.get("local"), b.get("local")) >= 0.9 and parecido(a.get("visitante"), b.get("visitante")) >= 0.9
            and ka[2] == kb[2] and ka[3] == kb[3]
            and (not a.get("fecha") or not b.get("fecha") or a.get("fecha") == b.get("fecha")))


def elegir_lectura(lecturas):
    """De varias lecturas, la primera que coincide con otra. (None, motivo) si ninguna coincide."""
    buenas = [x for x in lecturas if x and x.get("bloque1") and x.get("datos", {}).get("local") and x.get("datos", {}).get("visitante")]
    if len(buenas) < 2:
        return None, "DeepSeek no dio dos lecturas completas"
    for i, a in enumerate(buenas):
        for b in buenas[i + 1:]:
            if coinciden(a["datos"], b["datos"]):
                return a, ""
    return None, "las lecturas no coinciden: " + " | ".join(
        "%s vs %s · %s %s" % (x["datos"].get("local"), x["datos"].get("visitante"), x["datos"].get("tipo"), x["datos"].get("linea") or "") for x in buenas)


# ------------------------------------------------------------------ ESPN / TheSportsDB
def _get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def buscar_espn(local, visitante, dias):
    hall = []
    for d in dias:
        try:
            j = _get_json(ESPN + "scoreboard?dates=%s&limit=1000" % d.strftime("%Y%m%d"))
        except Exception:
            continue
        for e in j.get("events", []):
            try:
                c = e["competitions"][0]["competitors"]
                h = next(x for x in c if x["homeAway"] == "home")
                a = next(x for x in c if x["homeAway"] == "away")
                p, inv = encajar(local, visitante, h["team"]["displayName"], a["team"]["displayName"])
                if p < 0.72:
                    continue
                st = e["status"]["type"]
                gl, gv = int(h.get("score") or 0), int(a.get("score") or 0)
                if inv:
                    gl, gv = gv, gl
                hn, an = h["team"]["displayName"], a["team"]["displayName"]
                hall.append({"fuente": "ESPN", "p": p, "gl": gl, "gv": gv, "inicio": e.get("date"), "espn_id": e.get("id"),
                             "eq": (an, hn) if inv else (hn, an), "estado": st.get("state"),
                             "final": bool(st.get("completed")) and st.get("shortDetail") in ("FT", "AET", "FT-Pens"),
                             "partido": e.get("name")})
            except Exception:
                continue
    return max(hall, key=lambda x: x["p"]) if hall else None


def buscar_tsdb(local, visitante, dias):
    hall = []
    for d in dias:
        try:
            j = _get_json("%s?d=%s&s=Soccer" % (TSDB, d.isoformat()))
        except Exception:
            continue
        for e in (j.get("events") or []):
            try:
                p, inv = encajar(local, visitante, e["strHomeTeam"], e["strAwayTeam"])
                if p < 0.72:
                    continue
                sin = e.get("intHomeScore") in (None, "") or e.get("intAwayScore") in (None, "")
                gl, gv = (0, 0) if sin else (int(e["intHomeScore"]), int(e["intAwayScore"]))
                if inv:
                    gl, gv = gv, gl
                st = (e.get("strStatus") or "").upper()
                hall.append({"fuente": "TheSportsDB", "p": p, "gl": gl, "gv": gv, "inicio": (e.get("strTimestamp") or "") + "Z",
                             "eq": (e["strAwayTeam"], e["strHomeTeam"]) if inv else (e["strHomeTeam"], e["strAwayTeam"]),
                             "final": (not sin) and st in ("FT", "MATCH FINISHED", "AET"), "estado": st,
                             "partido": e.get("strEvent"), "liga": e.get("strLeague") or ""})
            except Exception:
                continue
    return max(hall, key=lambda x: x["p"]) if hall else None


def liga_espn(espn_id):
    try:
        return ((_get_json(ESPN + "summary?event=%s" % espn_id).get("header") or {}).get("league") or {}).get("name") or ""
    except Exception:
        return ""


def dias_de(fecha, hoy=None):
    """Días donde buscar: la fecha leída (si la hay) o hoy, ±1."""
    hoy = hoy or dt.date.today()
    try:
        f = dt.date.fromisoformat(str(fecha))
        if abs((f - hoy).days) > 7:          # DeepSeek inventó el año / la fecha: se usa hoy
            f = hoy
    except Exception:
        f = hoy
    return [f, f - dt.timedelta(days=1), f + dt.timedelta(days=1)]


def revisar(lectura, hoy=None, buscar=None):
    """Comprueba la lectura elegida contra ESPN/TheSportsDB. Devuelve el registro a subir.
    estado = "verificada" si todo cuadra, si no "dudosa" con los motivos."""
    d = dict(lectura.get("datos") or {})
    dudas = []
    tipo = str(d.get("tipo") or "otro").lower()
    if tipo not in TIPOS:
        tipo = "otro"
    linea = _linea(d.get("linea"))
    if tipo in ("over", "under") and not (linea and 0 < linea <= 12):
        dudas.append("%s con línea %s: eso parece una cuota, no una línea de goles" % (tipo, d.get("linea")))
    nota = str(d.get("dudas") or "").strip()
    if set(norm(nota).split()) - {"la", "el", "y", "no", "se", "ve", "lee", "liga", "monto", "ninguna", "ninguno",
                                   "null", "none", "nada", "en", "imagen"}:
        dudas.append("DeepSeek no lo lee claro: " + nota[:150])
    dias = dias_de(d.get("fecha"), hoy)
    buscar = buscar or (lambda L, V, ds: buscar_espn(L, V, ds) or buscar_tsdb(L, V, ds))
    x = buscar(d.get("local") or "", d.get("visitante") or "", dias)
    reg = {"local": d.get("local") or "", "visitante": d.get("visitante") or "", "mercado": d.get("mercado") or "",
           "tipo": tipo, "linea": linea, "mensaje": lectura.get("bloque1") or "", "liga": d.get("liga") or "",
           "fecha_partido": dias[0].isoformat(), "inicio": None, "espn_id": None, "fuente_partido": None}
    if not x:
        dudas.append("el partido no aparece en ESPN ni en TheSportsDB")
    else:
        for eq, api in zip((reg["local"], reg["visitante"]), x.get("eq") or ()):
            if parecido(eq, api) < 0.9:
                dudas.append("«%s» no cuadra con «%s» (%s)" % (eq, api, x["fuente"]))
        reg.update(inicio=x.get("inicio"), espn_id=x.get("espn_id"), fuente_partido=x["fuente"])
        try:
            reg["fecha_partido"] = dt.datetime.fromisoformat(str(x["inicio"]).replace("Z", "+00:00")).astimezone().date().isoformat()
        except Exception:
            pass
        if x.get("liga"):
            reg["liga"] = x["liga"]
    reg["estado"] = "dudosa" if dudas else "verificada"
    reg["dudas"] = dudas
    return reg


# ------------------------------------------------------------------ resultado
def decidir(tipo, linea, gl, gv):
    """ganada / perdida / nula / None (mercado que el código no sabe seguir)."""
    tipo = (tipo or "otro").lower()
    tot = gl + gv
    if tipo in ("over", "under"):
        L = _linea(linea)
        if L is None:
            return None
        if tot == L:
            return "nula"
        return "ganada" if (tot > L if tipo == "over" else tot < L) else "perdida"
    tabla = {"ganador_local": gl > gv, "ganador_visitante": gv > gl, "empate": gl == gv,
             "ambos_marcan": gl > 0 and gv > 0, "ambos_no": not (gl > 0 and gv > 0),
             "doble_local": gl >= gv, "doble_visitante": gv >= gl}
    if tipo in tabla:
        return "ganada" if tabla[tipo] else "perdida"
    return None


def resultado(j, hoy=None):
    """Marcador final de una jugada subida. {} si aún no hay final seguro.
    Si ESPN y TheSportsDB tienen final y no coinciden, no se decide (se reintenta luego)."""
    dias = dias_de(j.get("fecha_partido"), hoy)[:2]
    finales = [x for x in (buscar_espn(j["local"], j["visitante"], dias), buscar_tsdb(j["local"], j["visitante"], dias)) if x and x.get("final")]
    if not finales:
        return {}
    marc = {(x["gl"], x["gv"]) for x in finales}
    if len(marc) > 1:
        return {}
    gl, gv = marc.pop()
    res = decidir(j.get("tipo"), j.get("linea"), gl, gv)
    return {"marcador": "%d-%d" % (gl, gv), "resultado": res or "sin_decidir",
            "fuente_resultado": " + ".join(x["fuente"] for x in finales)}
