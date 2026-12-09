# -*- coding: utf-8 -*-
"""
Resultados de los picks que pasan tus GRUPOS: cuando termina el partido mira el
marcador final (The Odds API) y marca GANADA / PERDIDA / NULA.
Incluye ranking real de tipsters (con ROI), rendimiento de veredictos (con ROI)
y reporte de calibracion (/calibracion) con Brier Score.
"""
import datetime as dt
import json
import logging
import time

import formato
from propios import Propios

log = logging.getLogger("analista")
VERIFICABLES = {"ganador", "doble_oportunidad", "empate_no_apuesta", "handicap", "total", "ambos_marcan"}


def _ts(iso):
    try:
        return dt.datetime.fromisoformat(str(iso).replace("Z", "+00:00")).timestamp()
    except (TypeError, ValueError):
        return None


class ResultadosGrupos:
    def __init__(self, db, propios=None, cuotas=None, puente=None):
        self.db = db
        self.propios = propios
        self.cuotas = cuotas or (propios.cuotas if propios else None)
        self.puente = puente

    async def _marcador(self, sport_key, event_id):
        if self.propios:
            return await self.propios.marcador(sport_key, event_id)
        if not self.cuotas or not self.cuotas.activo or not sport_key or not event_id:
            return None
        if self.cuotas.restantes is not None and int(float(self.cuotas.restantes)) < 15:
            return None
        data = await self.cuotas._get("/sports/%s/scores" % sport_key, {"daysFrom": 3, "dateFormat": "iso"}, 12 * 3600)
        e = next((x for x in data or [] if x.get("id") == event_id), None)
        if not e or not e.get("completed"):
            return None
        sc = {s_["name"]: s_.get("score") for s_ in e.get("scores") or []}
        return {"local": e["home_team"], "visitante": e["away_team"],
                "gl": sc.get(e["home_team"]), "gv": sc.get(e["away_team"])}

    async def revisar(self, responder_fn, ganada_fn):
        ahora = time.time()
        filas = self.db.c.execute(
            "SELECT * FROM picks WHERE resultado IS NULL AND prob IS NOT NULL AND veredicto != 'CADUCADA' AND creado > ?",
            (ahora - 6 * 86400,)).fetchall()
        for f in filas:
            try:
                await self._revisar_uno(f, ahora, responder_fn, ganada_fn)
            except Exception as e:
                log.warning("resultado pick %s: %s", f["id"], e)

    async def _revisar_uno(self, f, ahora, responder_fn, ganada_fn):
        datos = json.loads(f["datos"] or "{}")
        pick, mercados = datos.get("pick") or {}, datos.get("mercados") or []
        sels = pick.get("selecciones") or []
        if not sels:
            return
        resultados, marcadores = [], []
        for i, sel in enumerate(sels):
            m = mercados[i] if i < len(mercados) else None
            verificable = (sel.get("mercado") in VERIFICABLES and m and m.get("evento_id")
                           and sel.get("sport_key")
                           and (sel.get("mercado_api") or sel.get("mercado") in ("ambos_marcan", "empate_no_apuesta")))
            if not verificable:
                resultados.append(None)
                continue
            ini = _ts(m.get("inicio_utc"))
            if not ini or ini > ahora - 2.5 * 3600:
                return   # aun no termina alguna pata
            sc = await self._marcador(sel["sport_key"], m["evento_id"])
            if not sc:
                resultados.append("ESPERA")
                continue
            fila = {"equipo": sel.get("equipo_elegido"), "mercado": sel.get("mercado"),
                    "lado": sel.get("lado"), "linea": sel.get("linea")}
            resultados.append(Propios.resolver(fila, sc["gl"], sc["gv"], sc["local"], sc["visitante"]))
            marcadores.append("%s %s-%s %s" % (sc["local"], sc["gl"], sc["gv"], sc["visitante"]))

        if "PERDIDA" in resultados:
            res = "PERDIDA"
        elif None in resultados:
            if ahora - f["creado"] > 4 * 86400:
                self._guardar(f["id"], "SIN VERIFICAR", "; ".join(marcadores))
            return
        elif "ESPERA" in resultados:
            return
        elif all(r == "NULA" for r in resultados):
            res = "NULA"
        else:
            res = "GANADA"
        marcador = "; ".join(marcadores)
        self._guardar(f["id"], res, marcador)
        if self.puente and self.puente.activo:
            try:
                self.puente.actualizar_resultado(f["clave"], res, marcador)
            except Exception as ex:
                log.warning("HQ actualizar_resultado: %s", ex)
        emoji = {"GANADA": "✅", "PERDIDA": "❌", "NULA": "↩️"}[res]
        acerto = ""
        if f["veredicto"] in ("BUENA", "NO") and res != "NULA":
            ok = (f["veredicto"] == "BUENA") == (res == "GANADA")
            acerto = "\nEl bot había dicho %s → %s" % (formato.CORTO.get(f["veredicto"], ""),
                                                       "acertó 👍" if ok else "falló 👎")
        await responder_fn("%s <b>%s</b> — %s\n%s%s" % (emoji, res, formato.e(f["seleccion"]),
                                                       formato.e(marcador), acerto), f["canal_msg_id"])
        if res == "GANADA":
            cuota = " @%.2f" % f["cuota"] if f["cuota"] else ""
            await ganada_fn("✅ <b>GANADA</b> · 👤 %s · 📢 %s\n%s\n🎯 %s%s\n📋 %s\nVeredicto del bot: %s" % (
                formato.e(f["tipster"]), formato.e(f["chat_nombre"]), formato.e(f["evento"]),
                formato.e(f["seleccion"]), cuota, formato.e(marcador),
                formato.CORTO.get(f["veredicto"], "") + " " + (f["veredicto"] or "")))

    def _guardar(self, pid, res, marcador):
        self.db.c.execute("UPDATE picks SET resultado=?, marcador=? WHERE id=?", (res, marcador, pid))
        self.db.c.commit()

    # ------------------------------------------------------------ estadisticas
    def texto_tipsters(self, minimo=3):
        filas = self.db.c.execute(
            "SELECT tipster, chat_nombre, resultado, cuota FROM picks WHERE resultado IN ('GANADA','PERDIDA','NULA')").fetchall()
        st = {}
        for f in filas:
            k = (f["tipster"], f["chat_nombre"])
            d = st.setdefault(k, {"g": 0, "p": 0, "u": 0.0})
            if f["resultado"] == "GANADA":
                d["g"] += 1
                cuota = float(f["cuota"]) if (f["cuota"] and float(f["cuota"]) > 1) else 1.9
                d["u"] += cuota - 1.0
            elif f["resultado"] == "PERDIDA":
                d["p"] += 1
                d["u"] -= 1.0
        lista = [(k, d) for k, d in st.items() if d["g"] + d["p"] >= minimo]
        if not lista:
            return "👤 <b>Tipsters</b>\nTodavía no hay suficientes resultados (mínimo %d por tipster)." % minimo
        lista.sort(key=lambda x: x[1]["u"], reverse=True)
        out = ["👤 <b>Ranking de tipsters</b> (1u plana por pick)"]
        for i, ((t, g), d) in enumerate(lista[:15], 1):
            n = d["g"] + d["p"]
            roi = 100.0 * d["u"] / n if n else 0.0
            out.append("%d. %s (%s): %d✅ %d❌ · %d%% · %+.1fu (ROI %+.0f%%)" % (
                i, formato.e(t), formato.e(g), d["g"], d["p"], round(100 * d["g"] / n), d["u"], roi))
        return "\n".join(out)

    def texto_veredictos(self):
        cal = self.db.estadisticas_calibracion()
        vd = cal.get("veredictos") or {}
        out = ["🤖 <b>Rendimiento de los veredictos del bot (picks de grupos)</b>"]
        for v, nombre in (("BUENA", "🟢 Buena apuesta"), ("JUSTA", "🟡 Sin valor claro"), ("NO", "🔴 No apostar")):
            d = vd.get(v) or {"g": 0, "p": 0, "n": 0}
            if not d["n"]:
                out.append("%s: 0✅ 0❌ (-)" % nombre)
                continue
            extra_stake = (" · Kelly %+.1fu (%+.0f%%)" % (d["uds_stake"], d["roi_stake"])
                           if v == "BUENA" and d.get("roi_stake") is not None else "")
            out.append("%s: %d✅ %d❌ (%g%%) · 1u: %+.1fu (ROI %+.0f%%)%s" % (
                nombre, d["g"], d["p"], d["acierto_pct"], d["uds_plana"], d["roi_plana"], extra_stake))
        return "\n".join(out)

    def texto_calibracion(self, dias=None):
        cal = self.db.estadisticas_calibracion(dias=dias)
        titulo = "📐 <b>Calibración del analista</b>" + (" (últimos %d días)" % dias if dias else " (histórico)")
        if cal["n"] == 0:
            return titulo + "\n\nTodavía no hay suficientes picks resueltos para medir calibración."
        out = [titulo, ""]
        sesgo = cal["sesgo_pct"]
        diag = "bien calibrado"
        if sesgo <= -4.0:
            diag = "sobreestima probabilidades (demasiado optimista)"
        elif sesgo >= 4.0:
            diag = "subestima probabilidades (muy conservador)"
        out.append("Muestra: <b>%d</b> picks resueltos" % cal["n"])
        out.append("Prob. media estimada: <b>%g%%</b> vs acierto real: <b>%g%%</b> (sesgo %+.1f%% → %s)" % (
            cal["prob_media_pct"], cal["acierto_real_pct"], sesgo, diag))
        out.append("Brier Score: <b>%.4f</b> (menor es mejor; 0.25 = azar 50/50)" % cal["brier"])
        if cal["buckets"]:
            out.append("")
            out.append("<b>Por rango de probabilidad:</b>")
            for b in cal["buckets"]:
                out.append("• %s (%d): est. %g%% → real %g%% (%+.1f%%)" % (
                    b["rango"], b["n"], b["esperado_pct"], b["real_pct"], b["sesgo_pct"]))
        out.append("")
        out.append(self.texto_veredictos())
        return "\n".join(out)[:4000]
