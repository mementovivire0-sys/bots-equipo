# -*- coding: utf-8 -*-
"""
Datos de Flashscore para el análisis (v1.6.0), vía el Espejo en vivo de HQ.

Cómo llegan: la extensión de Chrome «HQ Espejo» (dashboard/extension_espejo) lee Flashscore en el
navegador de Rafa y lo guarda en Supabase (tabla espejo_partidos). Cuando entra un pick de fútbol:
  1. Si ese partido ya está fresco en espejo_partidos, se usa tal cual.
  2. Si no, se deja un pedido en espejo_pedidos; la extensión lo busca en una pestaña de fondo, lo lee
     y lo marca «listo». Se espera como mucho `espejo_espera_seg` (90 s por defecto).
  3. Si Chrome está cerrado o no lo encuentra, el análisis sigue igual que antes (sin Flashscore).

Se usa la misma conexión que el puente con HQ (SUPABASE_URL + service_role). Nunca lanza error.
"""
import asyncio
import datetime as dt
import json
import logging
import re
import time
import unicodedata
import urllib.parse

log = logging.getLogger("analista")

_RELLENO = {"fc", "cf", "sc", "ac", "afc", "cd", "ud", "sd", "club", "de", "del", "la", "el", "the",
            "royale", "royal", "fk", "sk", "bk", "if", "ff", "calcio", "sporting", "ca", "cs", "sv",
            "vfb", "vfl", "tsg", "1", "04", "05"}


def palabras(s):
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return [w for w in re.sub(r"[^a-z0-9]+", " ", s).split() if w not in _RELLENO]


def parecido_equipo(a, b):
    """0..1. Igual que parecidoEquipo() de la extensión (comun.js): entiende iniciales («SG»)."""
    A, B = palabras(a), palabras(b)
    if not A or not B:
        return 0.0
    if A == B:
        return 1.0

    def cubre(X, Y):
        """Índices cubiertos en X y en Y (palabra igual, prefijo de 4+ letras o iniciales)."""
        cx, cy = set(), set()
        for n, w in enumerate(X):
            i = next((k for k, y in enumerate(Y) if k not in cy and (
                y == w or (min(len(y), len(w)) >= 4 and (y.startswith(w) or w.startswith(y))))), None)
            if i is not None:
                cx.add(n)
                cy.add(i)
                continue
            if 2 <= len(w) <= 4:
                for k in range(0, len(Y) - len(w) + 1):
                    if "".join(y[0] for y in Y[k:k + len(w)]) == w:
                        cx.add(n)
                        cy.update(range(k, k + len(w)))
                        break
        return cx, cy

    ax, by = cubre(A, B)
    bx, ay = cubre(B, A)
    return min(1.0, (len(ax | ay) / len(A) + len(by | bx) / len(B)) / 2)


def parecido_partido(local, visitante, L, V):
    directo = min(parecido_equipo(local, L), parecido_equipo(visitante, V))
    reves = min(parecido_equipo(local, V), parecido_equipo(visitante, L)) * 0.9
    return max(directo, reves)


def es_futbol(sel):
    t = " ".join(str(sel.get(k) or "") for k in ("deporte", "sport_key", "liga")).lower()
    t = "".join(c for c in unicodedata.normalize("NFKD", t) if not unicodedata.combining(c))
    return any(x in t for x in ("futbol", "soccer", "football")) and "american" not in t


def _iso(ts):
    return dt.datetime.fromtimestamp(ts, dt.timezone.utc).isoformat()


def _ts(iso):
    try:
        return dt.datetime.fromisoformat(str(iso).replace("Z", "+00:00")).timestamp()
    except Exception:
        return None


def _inicio_sel(sel):
    for k in ("inicio_ts", "commence_ts"):
        if isinstance(sel.get(k), (int, float)):
            return float(sel[k])
    for k in ("inicio", "commence_time", "fecha_hora"):
        if sel.get(k):
            t = _ts(sel[k])
            if t:
                return t
    return None


def resumir(fila, max_chars=9000):
    """Fila de espejo_partidos → lo que de verdad sirve a la IA, compacto."""
    if not fila:
        return None
    d = fila.get("datos") or {}
    fase = fila.get("fase") or ""
    r = {
        "fuente": "Flashscore (leído del navegador por HQ Espejo)",
        "partido": "%s vs %s" % (fila.get("local", ""), fila.get("visitante", "")),
        "liga": fila.get("liga", ""),
        "inicio": fila.get("inicio"),
        "fase": fase,
        "actualizado": fila.get("actualizado"),
    }
    if fila.get("goles_local") is not None:
        r["marcador"] = "%s-%s" % (fila.get("goles_local"), fila.get("goles_visitante"))
    if fila.get("minuto"):
        r["minuto"] = fila["minuto"]
    pv = d.get("previa") or {}
    if pv.get("texto"):
        r["previa_flashscore"] = pv["texto"][:2500]
    if pv.get("no_juegan"):
        bajas = {"local": [], "visitante": []}
        for x in pv["no_juegan"][:40]:
            bajas.get(x.get("lado"), bajas["local"]).append(
                ("%s (%s)" % (x.get("jugador"), x.get("motivo"))) if x.get("motivo") else x.get("jugador"))
        r["bajas_confirmadas"] = bajas
    if pv.get("forma"):
        r["forma_ultimos_5"] = pv["forma"][:2]
    if pv.get("tabla"):
        r["tabla"] = pv["tabla"][:2]
    if d.get("h2h"):
        r["h2h"] = [{"titulo": s.get("titulo", ""),
                     "partidos": [{k: p.get(k, "") for k in ("fecha", "local", "visitante", "resultado", "forma")}
                                  for p in (s.get("partidos") or [])[:6]]}
                    for s in d["h2h"][:3]]
    al = d.get("alineaciones")
    if al:
        r["alineaciones"] = {lado: {"formacion": (al.get(lado) or {}).get("formacion", ""),
                                    "titulares": [p.get("nombre") for p in ((al.get(lado) or {}).get("titulares") or [])][:11]}
                             for lado in ("local", "visitante")}
    if fase in ("en_vivo", "descanso", "final"):
        est = d.get("estadisticas_resumen") or d.get("estadisticas") or []
        filas = [f for g in est for f in (g.get("filas") or [])][:30]
        if filas:
            r["estadisticas_partido"] = [{"dato": f.get("nombre"), "local": f.get("local"), "visitante": f.get("visitante")} for f in filas]
        inc = [i for i in (d.get("incidentes") or []) if i.get("tipo") in ("gol", "roja", "doble_amarilla", "penal_fallado", "autogol")]
        if inc:
            r["incidentes_clave"] = [{k: i.get(k, "") for k in ("min", "lado", "tipo", "jugador")} for i in inc[:20]]
    if d.get("info"):
        r["info"] = d["info"]
    # Tope de tamaño: se recorta lo menos importante primero.
    for k in ("h2h", "alineaciones", "estadisticas_partido", "previa_flashscore"):
        if len(json.dumps(r, ensure_ascii=False)) <= max_chars:
            break
        r.pop(k, None)
    return r


class EspejoFlashscore:
    def __init__(self, puente, cfg=None):
        cfg = cfg or {}
        self.puente = puente
        self.activo = bool(getattr(puente, "activo", False)) and cfg.get("usar_flashscore", True) is not False
        self.espera = max(10, min(240, int(cfg.get("espejo_espera_seg", 90) or 90)))
        self._pedidos = {}  # clave equipos → (id, ms) para no pedir dos veces lo mismo

    # ------------------------------------------------------------ Supabase
    def _get(self, ruta):
        return self.puente._pedir("GET", ruta)

    def _buscar_fresco(self, local, visitante, inicio_ts):
        desde = urllib.parse.quote(_iso(time.time() - 12 * 3600))
        filas = self._get("/rest/v1/espejo_partidos?fuente=eq.flashscore&actualizado=gte.%s"
                          "&select=id,local,visitante,inicio,fase,actualizado&order=actualizado.desc&limit=300" % desde) or []
        mejor = None
        for f in filas:
            s = parecido_partido(local, visitante, f.get("local"), f.get("visitante"))
            ini = _ts(f.get("inicio"))
            if inicio_ts and ini and abs(ini - inicio_ts) > 36 * 3600:
                continue   # mismos equipos, otro partido
            if s >= 0.5 and (not mejor or s > mejor[0]):
                mejor = (s, f)
        if not mejor:
            return None
        f = mejor[1]
        edad = time.time() - (_ts(f.get("actualizado")) or 0)
        vivo = f.get("fase") in ("en_vivo", "descanso")
        if (vivo and edad > 180) or (not vivo and edad > 6 * 3600):
            return None   # viejo: mejor pedirlo de nuevo
        return f["id"]

    def _fila(self, pid):
        r = self._get("/rest/v1/espejo_partidos?id=eq.%s&select=*" % urllib.parse.quote(pid))
        return r[0] if r else None

    def _pedir(self, sel, inicio_ts):
        clave = "%s|%s" % (" ".join(palabras(sel.get("local"))), " ".join(palabras(sel.get("visitante"))))
        viejo = self._pedidos.get(clave)
        if viejo and time.time() - viejo[1] < 600:
            return viejo[0]
        cuerpo = {"local": (sel.get("local") or "")[:120], "visitante": (sel.get("visitante") or "")[:120],
                  "liga": (sel.get("liga") or "")[:200], "pedido_por": "analista_apuestas"}
        if inicio_ts:
            cuerpo["inicio"] = _iso(inicio_ts)
        r = self.puente._pedir("POST", "/rest/v1/espejo_pedidos", cuerpo, extra={"Prefer": "return=representation"})
        pid = r[0]["id"] if r else None
        if pid:
            self._pedidos[clave] = (pid, time.time())
        return pid

    def _estado_pedido(self, pid):
        r = self._get("/rest/v1/espejo_pedidos?id=eq.%s&select=estado,partido,nota" % pid)
        return r[0] if r else None

    # ------------------------------------------------------------ uso desde bot.py
    async def contexto(self, sel, inicio_ts=None):
        """Resumen de Flashscore para una selección, o None. Nunca lanza error."""
        if not self.activo or not sel or not es_futbol(sel) or not sel.get("local") or not sel.get("visitante"):
            return None
        try:
            inicio_ts = inicio_ts or _inicio_sel(sel)
            pid = await asyncio.to_thread(self._buscar_fresco, sel["local"], sel["visitante"], inicio_ts)
            if not pid:
                pedido = await asyncio.to_thread(self._pedir, sel, inicio_ts)
                if not pedido:
                    return None
                fin = time.time() + self.espera
                while time.time() < fin:
                    await asyncio.sleep(4)
                    e = await asyncio.to_thread(self._estado_pedido, pedido)
                    if not e or e.get("estado") in ("pendiente", "buscando"):
                        continue
                    if e.get("estado") == "listo" and e.get("partido"):
                        pid = e["partido"]
                    else:
                        log.info("Flashscore: %s vs %s → %s (%s)", sel["local"], sel["visitante"], e.get("estado"), e.get("nota"))
                    break
                if not pid:
                    if time.time() >= fin:
                        log.info("Flashscore: sin respuesta en %ds (¿Chrome con HQ Espejo cerrado?)", self.espera)
                    return None
            res = resumir(await asyncio.to_thread(self._fila, pid))
            if res:
                log.info("Flashscore OK: %s (%s)", res.get("partido"), pid)
            return res
        except Exception as ex:   # nunca tumbar el análisis por esto
            log.warning("Flashscore (espejo) falló: %s", ex)
            return None
