# -*- coding: utf-8 -*-
"""Base de datos local (SQLite) con todos los picks recopilados, su analisis y metricas."""
import json
import sqlite3
import time

from cuotas import sim


class DB:
    def __init__(self, ruta):
        self.c = sqlite3.connect(ruta, check_same_thread=False)
        self.c.row_factory = sqlite3.Row
        self.c.executescript("""
        CREATE TABLE IF NOT EXISTS picks(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            creado REAL, chat_id INTEGER, chat_nombre TEXT, msg_id INTEGER, tipster TEXT,
            texto TEXT, clave TEXT, evento TEXT, inicio REAL, deporte TEXT, tipo TEXT,
            seleccion TEXT, cuota REAL, prob REAL, prob_mercado REAL, ev REAL,
            confianza INTEGER, veredicto TEXT, stake REAL, datos TEXT,
            repeticiones INTEGER DEFAULT 1, fuentes TEXT, link TEXT, canal_msg_id INTEGER);
        CREATE INDEX IF NOT EXISTS ix_clave ON picks(clave);
        CREATE INDEX IF NOT EXISTS ix_creado ON picks(creado);
        CREATE TABLE IF NOT EXISTS vistos(chat_id INTEGER, msg_id INTEGER, PRIMARY KEY(chat_id, msg_id));
        """)
        cols = {r[1] for r in self.c.execute("PRAGMA table_info(picks)")}
        for col, tipo in (("resultado", "TEXT"), ("marcador", "TEXT"),
                          ("p_ia_cruda", "REAL"), ("tuvo_web", "INTEGER")):
            if col not in cols:
                self.c.execute("ALTER TABLE picks ADD COLUMN %s %s" % (col, tipo))
        self.c.commit()

    # --- mensajes ya procesados
    def marcar_visto(self, chat_id, msg_id):
        """Devuelve True si es nuevo (y lo marca), False si ya se habia visto."""
        try:
            self.c.execute("INSERT INTO vistos VALUES(?,?)", (chat_id, msg_id))
            self.c.commit()
            return True
        except sqlite3.IntegrityError:
            return False

    def visto(self, chat_id, msg_id):
        return self.c.execute("SELECT 1 FROM vistos WHERE chat_id=? AND msg_id=?", (chat_id, msg_id)).fetchone() is not None

    def desmarcar_visto(self, chat_id, msg_id):
        self.c.execute("DELETE FROM vistos WHERE chat_id=? AND msg_id=?", (chat_id, msg_id))
        self.c.commit()

    # --- picks
    def buscar_clave(self, clave, horas=36):
        return self.c.execute(
            "SELECT * FROM picks WHERE clave=? AND creado>? ORDER BY id DESC LIMIT 1",
            (clave, time.time() - horas * 3600)).fetchone()

    def sumar_repeticion(self, pick_id, fuente):
        r = self.c.execute("SELECT repeticiones, fuentes FROM picks WHERE id=?", (pick_id,)).fetchone()
        fuentes = json.loads(r["fuentes"] or "[]")
        if fuente not in fuentes:
            fuentes.append(fuente)
        self.c.execute("UPDATE picks SET repeticiones=?, fuentes=? WHERE id=?",
                       ((r["repeticiones"] or 1) + 1, json.dumps(fuentes, ensure_ascii=False), pick_id))
        self.c.commit()
        return (r["repeticiones"] or 1) + 1, fuentes

    def guardar(self, d):
        d = dict(d)
        d.setdefault("creado", time.time())
        d["datos"] = json.dumps(d.get("datos") or {}, ensure_ascii=False)
        d["fuentes"] = json.dumps(d.get("fuentes") or [], ensure_ascii=False)
        cols = ",".join(d.keys())
        q = ",".join("?" for _ in d)
        cur = self.c.execute("INSERT INTO picks(%s) VALUES(%s)" % (cols, q), list(d.values()))
        self.c.commit()
        return cur.lastrowid

    def poner_canal_msg(self, pick_id, canal_msg_id):
        self.c.execute("UPDATE picks SET canal_msg_id=? WHERE id=?", (canal_msg_id, pick_id))
        self.c.commit()

    def analizados_hoy(self, desde_ts):
        return self.c.execute("SELECT COUNT(*) FROM picks WHERE creado>=? AND prob IS NOT NULL",
                              (desde_ts,)).fetchone()[0]

    def pendientes(self, ahora=None, horas_sin_fecha=18):
        """Picks que aun no empezaron (o sin hora conocida, de las ultimas horas)."""
        ahora = ahora or time.time()
        return self.c.execute(
            """SELECT * FROM picks WHERE prob IS NOT NULL AND veredicto != 'CADUCADA' AND (
                   (inicio IS NOT NULL AND inicio > ?) OR
                   (inicio IS NULL AND creado > ?))""",
            (ahora - 600, ahora - horas_sin_fecha * 3600)).fetchall()

    def total(self):
        return self.c.execute("SELECT COUNT(*) FROM picks").fetchone()[0]

    # --- inteligencia historica de tipsters y grupos
    def stats_tipster(self, tipster, chat_nombre=None):
        """Devuelve rendimiento historico real del tipster (1u plana por pick) y totales."""
        total_picks = self.c.execute("SELECT COUNT(*) FROM picks WHERE tipster=?", (tipster,)).fetchone()[0]
        filas = self.c.execute(
            """SELECT resultado, cuota FROM picks
               WHERE tipster=? AND resultado IN ('GANADA','PERDIDA','NULA')
               ORDER BY id DESC""", (tipster,)).fetchall()
        g = p = n = 0
        uds = 0.0
        ult5 = []
        for f in filas:
            res = f["resultado"]
            if len(ult5) < 5:
                ult5.append("G" if res == "GANADA" else ("P" if res == "PERDIDA" else "N"))
            if res == "GANADA":
                g += 1
                cuota = float(f["cuota"]) if (f["cuota"] and float(f["cuota"]) > 1) else 1.9
                uds += cuota - 1.0
            elif res == "PERDIDA":
                p += 1
                uds -= 1.0
            else:
                n += 1
        decididos = g + p
        info = {
            "total_picks": total_picks,
            "resueltos": decididos,
            "ganadas": g,
            "perdidas": p,
            "nulas": n,
            "acierto_pct": round(100.0 * g / decididos, 1) if decididos else None,
            "unidades": round(uds, 2) if decididos else 0.0,
            "roi_pct": round(100.0 * uds / decididos, 1) if decididos else None,
            "ultimos_5": "".join(ult5) if ult5 else None,
        }
        if chat_nombre:
            fg = self.c.execute(
                """SELECT resultado, cuota FROM picks
                   WHERE chat_nombre=? AND resultado IN ('GANADA','PERDIDA')""", (chat_nombre,)).fetchall()
            gg = sum(1 for x in fg if x["resultado"] == "GANADA")
            pg = sum(1 for x in fg if x["resultado"] == "PERDIDA")
            ug = sum(((float(x["cuota"]) if (x["cuota"] and float(x["cuota"]) > 1) else 1.9) - 1.0)
                     if x["resultado"] == "GANADA" else -1.0 for x in fg)
            if gg + pg:
                info["grupo_resueltos"] = gg + pg
                info["grupo_acierto_pct"] = round(100.0 * gg / (gg + pg), 1)
                info["grupo_roi_pct"] = round(100.0 * ug / (gg + pg), 1)
        return info

    # --- deteccion de exposicion repetida y conflictos entre grupos
    @staticmethod
    def _es_conflicto(sel_nueva, sel_previa):
        """Detecta si dos selecciones sobre el mismo partido se contradicen directamente."""
        m1, m2 = sel_nueva.get("mercado"), sel_previa.get("mercado")
        l1, l2 = sel_nueva.get("lado"), sel_previa.get("lado")
        if m1 == "total" and m2 == "total" and {l1, l2} == {"over", "under"}:
            ln1, ln2 = sel_nueva.get("linea"), sel_previa.get("linea")
            if ln1 is None or ln2 is None or abs(float(ln1) - float(ln2)) <= 0.5:
                return True
        if m1 == "ambos_marcan" and m2 == "ambos_marcan" and {l1, l2} == {"si", "no"}:
            return True
        if m1 == "ganador" and m2 == "ganador":
            if l1 == "equipo" and l2 == "equipo":
                e1, e2 = sel_nueva.get("equipo_elegido"), sel_previa.get("equipo_elegido")
                if e1 and e2 and sim(e1, e2) < 0.65:
                    return True
            elif (l1 == "empate") != (l2 == "empate"):
                return True
        if m1 == "handicap" and m2 == "handicap":
            e1, e2 = sel_nueva.get("equipo_elegido"), sel_previa.get("equipo_elegido")
            if e1 and e2 and sim(e1, e2) < 0.65:
                return True
        return False

    def picks_mismo_partido(self, pick, excluir_clave=None, horas=36):
        """
        Busca picks recientes de otros grupos sobre el mismo partido.
        Devuelve {'relacionados': [...], 'conflictos': [...]}.
        """
        sels_nuevas = pick.get("selecciones") or []
        if not sels_nuevas:
            return {"relacionados": [], "conflictos": []}
        filas = self.c.execute(
            """SELECT id, tipster, chat_nombre, clave, evento, seleccion, veredicto, prob, cuota, datos
               FROM picks WHERE creado > ? AND veredicto != 'CADUCADA' ORDER BY id DESC LIMIT 150""",
            (time.time() - horas * 3600,)).fetchall()
        relacionados, conflictos = [], []
        vistos_ids = set()
        for f in filas:
            if excluir_clave and f["clave"] == excluir_clave:
                continue
            try:
                datos = json.loads(f["datos"] or "{}")
                sels_prev = (datos.get("pick") or {}).get("selecciones") or []
            except Exception:
                sels_prev = []
            for sn in sels_nuevas:
                ln, vn = sn.get("local"), sn.get("visitante")
                if not (ln and vn):
                    continue
                for sp in sels_prev:
                    lp, vp = sp.get("local"), sp.get("visitante")
                    if not (lp and vp):
                        continue
                    match_score = max(
                        (sim(ln, lp) + sim(vn, vp)) / 2.0,
                        (sim(ln, vp) + sim(vn, lp)) / 2.0,
                    )
                    if match_score < 0.78:
                        continue
                    item = {
                        "id": f["id"],
                        "tipster": f["tipster"],
                        "grupo": f["chat_nombre"],
                        "seleccion": f["seleccion"],
                        "veredicto": f["veredicto"],
                        "prob": f["prob"],
                        "cuota": f["cuota"],
                    }
                    if self._es_conflicto(sn, sp):
                        if f["id"] not in {x["id"] for x in conflictos}:
                            conflictos.append(item)
                    elif f["id"] not in vistos_ids:
                        relacionados.append(item)
                    vistos_ids.add(f["id"])
        return {"relacionados": relacionados[:5], "conflictos": conflictos[:5]}

    # --- calibracion del bot
    def estadisticas_calibracion(self, dias=None):
        """Calcula Brier score, sesgo real vs estimado, buckets de probabilidad y ROI por veredicto."""
        q = """SELECT prob, p_ia_cruda, prob_mercado, cuota, stake, veredicto, resultado, deporte
               FROM picks WHERE resultado IN ('GANADA','PERDIDA') AND prob IS NOT NULL"""
        args = []
        if dias:
            q += " AND creado > ?"
            args.append(time.time() - dias * 86400)
        filas = self.c.execute(q, args).fetchall()
        if not filas:
            return {"n": 0, "buckets": [], "veredictos": {}}

        n = len(filas)
        brier = sum(((f["prob"] - (1.0 if f["resultado"] == "GANADA" else 0.0)) ** 2) for f in filas) / n
        prob_media = sum(f["prob"] for f in filas) / n
        acierto_real = sum(1.0 for f in filas if f["resultado"] == "GANADA") / n

        rangos = [("<40%", 0.0, 0.40), ("40-55%", 0.40, 0.55), ("55-70%", 0.55, 0.70), ("70%+", 0.70, 1.01)]
        buckets = []
        for etiq, lo, hi in rangos:
            sub = [f for f in filas if lo <= f["prob"] < hi]
            if not sub:
                continue
            pm = sum(f["prob"] for f in sub) / len(sub)
            ar = sum(1.0 for f in sub if f["resultado"] == "GANADA") / len(sub)
            buckets.append({
                "rango": etiq,
                "n": len(sub),
                "esperado_pct": round(pm * 100, 1),
                "real_pct": round(ar * 100, 1),
                "sesgo_pct": round((ar - pm) * 100, 1),
            })

        veredictos = {}
        for v in ("BUENA", "JUSTA", "NO"):
            sub = [f for f in filas if f["veredicto"] == v]
            g = sum(1 for f in sub if f["resultado"] == "GANADA")
            p = len(sub) - g
            uds_plana = 0.0
            uds_stake = 0.0
            apostado_stake = 0.0
            for f in sub:
                cuota = float(f["cuota"]) if (f["cuota"] and float(f["cuota"]) > 1) else 1.9
                st = float(f["stake"]) if (f["stake"] and float(f["stake"]) > 0) else 1.0
                if f["resultado"] == "GANADA":
                    uds_plana += cuota - 1.0
                    uds_stake += st * (cuota - 1.0)
                else:
                    uds_plana -= 1.0
                    uds_stake -= st
                apostado_stake += st
            veredictos[v] = {
                "g": g, "p": p, "n": len(sub),
                "acierto_pct": round(100.0 * g / len(sub), 1) if sub else None,
                "uds_plana": round(uds_plana, 2),
                "roi_plana": round(100.0 * uds_plana / len(sub), 1) if sub else None,
                "uds_stake": round(uds_stake, 2),
                "roi_stake": round(100.0 * uds_stake / apostado_stake, 1) if apostado_stake else None,
            }

        return {
            "n": n,
            "brier": round(brier, 4),
            "prob_media_pct": round(prob_media * 100, 1),
            "acierto_real_pct": round(acierto_real * 100, 1),
            "sesgo_pct": round((acierto_real - prob_media) * 100, 1),
            "buckets": buckets,
            "veredictos": veredictos,
        }

    def sesgo_reciente(self, deporte=None, min_muestra=20):
        """Devuelve el sesgo historico del bot (real - estimado) si hay muestra suficiente."""
        q = "SELECT prob, resultado FROM picks WHERE resultado IN ('GANADA','PERDIDA') AND prob IS NOT NULL"
        args = []
        if deporte:
            q += " AND LOWER(deporte) = LOWER(?)"
            args.append(deporte)
        filas = self.c.execute(q, args).fetchall()
        if len(filas) < min_muestra:
            return None
        pm = sum(f["prob"] for f in filas) / len(filas)
        ar = sum(1.0 for f in filas if f["resultado"] == "GANADA") / len(filas)
        return {"muestra": len(filas), "sesgo_pct": round((ar - pm) * 100, 1)}
