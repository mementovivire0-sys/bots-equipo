# -*- coding: utf-8 -*-
"""Calculo de valor/veredicto/stake (value betting puro, cuotas decimales) y textos para Telegram."""
import datetime as dt
import html
import re
import time
import unicodedata

from cuotas import sim

EMOJI_DEPORTE = [("futbol americano", "🏈"), ("nfl", "🏈"), ("futbol", "⚽"), ("soccer", "⚽"),
                 ("balon", "🏀"), ("basket", "🏀"), ("nba", "🏀"), ("beisbol", "⚾"), ("mlb", "⚾"),
                 ("tenis", "🎾"), ("hockey", "🏒"), ("nhl", "🏒"), ("mma", "🥊"), ("ufc", "🥊"),
                 ("boxeo", "🥊"), ("volei", "🏐"), ("esport", "🎮"), ("rugby", "🏉"), ("cricket", "🏏")]

VEREDICTOS = {
    "BUENA": "🟢 <b>BUENA APUESTA</b>",
    "JUSTA": "🟡 <b>SIN VALOR CLARO</b>",
    "NO": "🔴 <b>NO APOSTAR</b>",
    "REVISAR": "🔵 <b>FALTA LA CUOTA</b>",
    "CADUCADA": "⏱️ <b>PARTIDO YA INICIADO</b>",
}
CORTO = {"BUENA": "🟢", "JUSTA": "🟡", "NO": "🔴", "REVISAR": "🔵", "CADUCADA": "⏱️"}
DIAS = ["lun", "mar", "mie", "jue", "vie", "sab", "dom"]


def _sin_acentos(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower()


def emoji_deporte(nombre):
    n = _sin_acentos(nombre)
    for k, e in EMOJI_DEPORTE:
        if k in n:
            return e
    return "🏆"


def e(s):
    return html.escape(str(s if s is not None else ""), quote=False)


def clamp(x, lo, hi):
    try:
        return max(lo, min(hi, float(x)))
    except (TypeError, ValueError):
        return None


def clave_pick(pick):
    """Identifica el mismo pick aunque lo pasen en otro grupo."""
    partes = []
    for s in pick.get("selecciones", []):
        equipos = sorted(_sin_acentos(x) for x in (s.get("local"), s.get("visitante")) if x)
        partes.append("|".join(equipos + [s.get("mercado") or "", s.get("lado") or "",
                                          _sin_acentos(s.get("equipo_elegido") or ""),
                                          "" if s.get("linea") is None else "%g" % s["linea"]]))
    return re.sub(r"\s+", " ", " || ".join(sorted(partes)))


def nombre_evento(s, m=None):
    if m and m.get("evento_encontrado"):
        return "%s vs %s" % (m["local"], m["visitante"])
    if s.get("local") and s.get("visitante"):
        return "%s vs %s" % (s["local"], s["visitante"])
    return s.get("local") or s.get("visitante") or s.get("liga") or s.get("deporte") or "Evento"


def inicio_ts(s, m=None, est=None):
    for v in ((m or {}).get("inicio_utc"), (est or {}).get("inicio_utc"), s.get("fecha_hora")):
        if not v:
            continue
        try:
            t = dt.datetime.fromisoformat(str(v).replace("Z", "+00:00"))
            if t.tzinfo is None:
                continue
            return t.timestamp()
        except ValueError:
            continue
    return None


def hora_local(ts, tz):
    if not ts:
        return None
    t = dt.datetime.fromtimestamp(ts, tz)
    return "%s %s" % (DIAS[t.weekday()], t.strftime("%d/%m %H:%M"))


def _mismo_partido_en_combinada(sels, mercados):
    """Detecta si una combinada tiene dos o mas selecciones del mismo partido (Same-Game Parlay)."""
    if len(sels) < 2:
        return False
    for i in range(len(sels)):
        mi = mercados[i] if i < len(mercados) else None
        for j in range(i + 1, len(sels)):
            mj = mercados[j] if j < len(mercados) else None
            if mi and mj and mi.get("evento_id") and mi.get("evento_id") == mj.get("evento_id"):
                return True
            li, vi = sels[i].get("local"), sels[i].get("visitante")
            lj, vj = sels[j].get("local"), sels[j].get("visitante")
            if li and vi and lj and vj:
                sc = max((sim(li, lj) + sim(vi, vj)) / 2.0, (sim(li, vj) + sim(vi, lj)) / 2.0)
                if sc >= 0.78:
                    return True
    return False


def _anclar(p_ia, p_justa, impacto, web_ok, cfg):
    """Acota el desvio maximo de la IA respecto a Pinnacle/mercado segun fuerza real de las noticias."""
    if not p_justa:
        return p_ia, False
    if not web_ok:
        delta = float(cfg.get("desvio_max_sin_web", 0.015))
    elif impacto == "fuerte":
        delta = float(cfg.get("desvio_max_fuerte", 0.065))
    elif impacto == "menor":
        delta = float(cfg.get("desvio_max_menor", 0.035))
    else:
        delta = float(cfg.get("desvio_max_ninguno", 0.02))
    p_anc = max(0.005, min(0.995, max(p_justa - delta, min(p_justa + delta, p_ia))))
    return p_anc, abs(p_anc - p_ia) > 0.005


def calcular_stake(p, cuota, conf, cfg):
    """1/4 de Kelly con escalado por confianza y control de varianza en cuotas altas."""
    if not cuota or cuota <= 1 or p <= 0:
        return 0.0
    ev_base = p * cuota - 1.0
    if ev_base <= 0:
        return 0.0
    kelly = ev_base / (cuota - 1.0)
    tope = float(cfg.get("stake_max_unidades", 3))
    if cuota > 4.0:
        tope = min(tope, float(cfg.get("stake_max_cuota_alta", 1.5)))
    stake = min(tope, kelly * 0.25 * 100.0)
    if conf <= 5:
        stake *= 0.5
    elif conf == 6:
        stake *= 0.75
    return max(0.5, min(tope, round(stake * 2.0) / 2.0))


def calcular(pick, mercados, an, cfg, estadisticas=None, ahora_ts=None):
    sels = pick["selecciones"]
    estadisticas = estadisticas or [None] * len(sels)
    ahora = ahora_ts if ahora_ts is not None else time.time()
    meta = an.get("_meta") or {}
    web_ok = bool(meta.get("web_ok", True))
    impacto = (an.get("impacto_noticias") or "menor").lower()
    if impacto not in ("ninguno", "menor", "fuerte"):
        impacto = "menor"

    p_ia_cruda = clamp(an.get("probabilidad"), 0.005, 0.995) or 0.5
    conf = int(clamp(an.get("confianza"), 1, 10) or 5)

    # Cuota disponible
    cuota, fuente = None, None
    if pick.get("cuota_total") and float(pick["cuota_total"]) > 1:
        cuota, fuente = float(pick["cuota_total"]), "tipster"
    elif all(s.get("cuota") and float(s["cuota"]) > 1 for s in sels):
        cuota, fuente = 1.0, "tipster"
        for s in sels:
            cuota *= float(s["cuota"])
    elif len(sels) == 1 and mercados[0] and mercados[0].get("mejor_cuota"):
        cuota, fuente = float(mercados[0]["mejor_cuota"]), "mercado"

    # Deteccion de combinada del mismo partido (correlacionada)
    sgp = _mismo_partido_en_combinada(sels, mercados)

    # Probabilidad justa del mercado (solo multiplicamos si son partidos independientes)
    p_merc = None
    if not sgp and all(m and m.get("p_justa") for m in mercados):
        p_merc = 1.0
        for m in mercados:
            p_merc *= m["p_justa"]

    # Anclaje y consistencia de combinadas
    anclada = False
    patas = []
    ev_min_base = float(cfg.get("ev_minimo_buena", 0.03))
    ev_min_sin_merc = float(cfg.get("ev_minimo_sin_mercado", 0.05))
    ev_min = ev_min_base if p_merc is not None else ev_min_sin_merc

    if len(sels) == 1:
        p, anclada = _anclar(p_ia_cruda, p_merc, impacto, web_ok, cfg)
    else:
        probs = an.get("probs_selecciones") or []
        notas = an.get("notas_selecciones") or []
        probs_ancladas = []
        for i, (s, m) in enumerate(zip(sels, mercados)):
            pi_cruda = clamp(probs[i], 0.005, 0.995) if i < len(probs) else None
            pm_i = m.get("p_justa") if m else None
            if pi_cruda is not None:
                pi, anc_i = _anclar(pi_cruda, pm_i, impacto, web_ok, cfg)
                if anc_i:
                    anclada = True
            else:
                pi = pm_i
            if pi is not None:
                probs_ancladas.append(pi)
            ci = float(s["cuota"]) if s.get("cuota") and float(s["cuota"]) > 1 else (
                float(m["mejor_cuota"]) if m and m.get("mejor_cuota") else None)
            p_push_i = float(m.get("p_push") or 0.0) if m else 0.0
            ev_min_i = ev_min_base if pm_i else ev_min_sin_merc
            evi = ((1.0 - p_push_i) * (pi * ci - 1.0)) if (pi and ci) else None
            if evi is None:
                vi = "REVISAR"
            elif evi >= ev_min_i and conf >= 5:
                vi = "BUENA"
            elif evi >= -0.02:
                vi = "JUSTA"
            else:
                vi = "NO"
            cmin_i = ((1.0 + ev_min_i / max(0.05, 1.0 - p_push_i)) / pi) if pi else None
            patas.append({"p": pi, "cuota": ci, "ev": evi, "veredicto": vi,
                          "nota": notas[i] if i < len(notas) else None,
                          "cuota_minima": cmin_i})
        if not sgp and len(probs_ancladas) == len(sels):
            # Reconciliar probabilidad total con el producto exacto de las patas independientes
            prod = 1.0
            for pi in probs_ancladas:
                prod *= pi
            p = max(0.005, min(0.995, prod))
            if abs(p - p_ia_cruda) > 0.005:
                anclada = True
        else:
            p, anclada = _anclar(p_ia_cruda, p_merc, impacto, web_ok, cfg)

    # Penalizar confianza si faltan fuentes criticas
    alertas = []
    if not web_ok:
        conf = min(conf, 7)
        alertas.append("Sin noticias web en vivo en este analisis (confianza acotada).")
    if p_merc is None:
        conf = min(conf, 7 if web_ok else 6)
        alertas.append("Sin cuota de referencia (Pinnacle/mercado): se exige +%g%% EV minimo." % (ev_min * 100))
    if sgp:
        alertas.append("Combinada del mismo partido (patas correlacionadas).")

    # Deteccion de partido ya iniciado o finalizado
    partido_iniciado = bool(an.get("partido_iniciado"))
    for i, s in enumerate(sels):
        m = mercados[i] if i < len(mercados) else None
        est = estadisticas[i] if i < len(estadisticas) else None
        if est and est.get("estado") in ("in", "post"):
            partido_iniciado = True
        ts_ini = inicio_ts(s, m, est)
        if ts_ini and ts_ini < ahora - 120:
            partido_iniciado = True

    # EV exacto (incluyendo factor de devolucion en DNB si aplica)
    p_push = float((mercados[0] or {}).get("p_push") or 0.0) if len(sels) == 1 else 0.0
    factor_activo = max(0.05, 1.0 - p_push)
    ev = (factor_activo * (p * cuota - 1.0)) if cuota else None
    cuota_minima = (1.0 + ev_min / factor_activo) / p

    # Deteccion de cuota caida (stale line) frente al mercado real actual
    cuota_caida = False
    ev_mercado = None
    if (len(sels) == 1 and fuente == "tipster" and cuota and mercados[0]
            and mercados[0].get("mejor_cuota") and (mercados[0].get("n_casas") or 0) >= 3):
        c_mkt = float(mercados[0]["mejor_cuota"])
        ev_mercado = factor_activo * (p * c_mkt - 1.0)
        if cuota > c_mkt * 1.05:
            cuota_caida = True
            alertas.append("Cuota caida: el tipster paso @%.2f pero el mercado actual paga max @%.2f." % (cuota, c_mkt))

    # Veredicto final (value betting puro)
    conf_min = int(cfg.get("confianza_minima_buena", 5))
    if partido_iniciado:
        ver = "CADUCADA"
    elif ev is None:
        ver = "REVISAR"
    elif ev >= ev_min and conf >= conf_min:
        if cuota_caida and ev_mercado is not None and ev_mercado < ev_min:
            ver = "JUSTA"
            alertas.append("La cuota del tipster tenia valor, pero a la cuota real actual ya no alcanza el minimo.")
        else:
            ver = "BUENA"
    elif ev >= -0.02:
        ver = "JUSTA"
    else:
        ver = "NO"

    stake = calcular_stake(p, cuota, conf, cfg) if ver == "BUENA" else 0.0

    return {
        "p": p,
        "p_ia_cruda": p_ia_cruda,
        "anclada": anclada,
        "conf": conf,
        "cuota": cuota,
        "fuente_cuota": fuente,
        "p_mercado": p_merc,
        "p_push": p_push,
        "ev": ev,
        "ev_mercado": ev_mercado,
        "ev_min": ev_min,
        "cuota_caida": cuota_caida,
        "partido_iniciado": partido_iniciado,
        "web_ok": web_ok,
        "veredicto": ver,
        "stake": stake,
        "cuota_minima": cuota_minima,
        "patas": patas,
        "alertas": alertas,
    }


def mensaje(pick, mercados, an, c, origen, tz, estadisticas=None):
    sels = pick["selecciones"]
    estadisticas = estadisticas or [None] * len(sels)
    s0, m0, e0 = sels[0], mercados[0], estadisticas[0]
    lin = [VEREDICTOS[c["veredicto"]]]
    if c["veredicto"] == "BUENA" and c["p"] < 0.35:
        lin[0] += "  ·  🎯 cuota alta (mayor varianza)"

    if len(sels) == 1:
        liga = " — %s" % e(s0["liga"]) if s0.get("liga") else ""
        lin.append("%s <b>%s</b>%s" % (emoji_deporte(s0.get("deporte")), e(nombre_evento(s0, m0)), liga))
        h = hora_local(inicio_ts(s0, m0, e0), tz)
        if h:
            lin.append("🕒 %s" % h)
        cuota_txt = " @%.2f" % c["cuota"] if c["cuota"] else ""
        lin.append("🎯 <b>%s</b>%s" % (e(s0.get("seleccion_texto")), cuota_txt))
    else:
        lin.append("🧩 <b>Combinada de %d</b>%s — pata por pata:" % (len(sels), " @%.2f" % c["cuota"] if c["cuota"] else ""))
        patas = c.get("patas") or []
        for i, (s, m) in enumerate(zip(sels, mercados)):
            pt = patas[i] if i < len(patas) else {}
            est_i = estadisticas[i] if i < len(estadisticas) else None
            h = hora_local(inicio_ts(s, m, est_i), tz)
            datos_p = []
            if pt.get("cuota"):
                datos_p.append("@%.2f" % pt["cuota"])
            if pt.get("p"):
                datos_p.append("%d%%" % round(pt["p"] * 100))
            if pt.get("ev") is not None:
                datos_p.append("valor %+.0f%%" % (pt["ev"] * 100))
            lin.append("%s %s %s: <b>%s</b> %s%s" % (
                CORTO.get(pt.get("veredicto"), "•"), emoji_deporte(s.get("deporte")), e(nombre_evento(s, m)),
                e(s.get("seleccion_texto")), " · ".join(datos_p), " (%s)" % h if h else ""))
            if pt.get("nota"):
                lin.append("      <i>%s</i>" % e(pt["nota"]))
        buenas = [(s, pt) for s, pt in zip(sels, patas) if pt.get("veredicto") == "BUENA"]
        if buenas:
            lin.append("💡 <b>Para jugar individual:</b> " + "; ".join(
                "%s (mín. %.2f)" % (e(s.get("seleccion_texto")), pt["cuota_minima"]) for s, pt in buenas))
        elif patas:
            lin.append("💡 Ninguna pata tiene valor claro como individual.")

    quien = "👤 %s · 📢 %s" % (e(origen["tipster"]), e(origen["grupo"]))
    if pick.get("stake_tipster"):
        quien += " · stake tipster: %s" % e(pick["stake_tipster"])
    lin.append(quien)

    # Historial real del tipster (si tiene al menos 3 picks resueltos)
    ts = origen.get("tipster_stats") or {}
    if (ts.get("resueltos") or 0) >= 3:
        racha = " · últ.5: %s" % ts["ultimos_5"] if ts.get("ultimos_5") else ""
        lin.append("🧾 Historial tipster: %d✅ %d❌ (%g%%) · %+.1fu · ROI %+.0f%%%s" % (
            ts["ganadas"], ts["perdidas"], ts["acierto_pct"], ts["unidades"], ts["roi_pct"], racha))

    if origen.get("nota"):
        lin.append(e(origen["nota"]))

    # Alertas de conflictos o exposicion repetida entre grupos
    cruce = origen.get("cruce_grupos") or {}
    for cf in (cruce.get("conflictos") or [])[:2]:
        lin.append("🚨 <b>Conflicto:</b> %s (%s) pasó <i>%s</i> (%s)" % (
            e(cf["tipster"]), e(cf["grupo"]), e(cf["seleccion"]), CORTO.get(cf["veredicto"], "•")))
    for rel in (cruce.get("relacionados") or [])[:2]:
        lin.append("📌 Otro pick en este partido: %s (%s) → <i>%s</i> (%s)" % (
            e(rel["tipster"]), e(rel["grupo"]), e(rel["seleccion"]), CORTO.get(rel["veredicto"], "•")))

    lin.append("")

    pm = ""
    if c["p_mercado"]:
        ref = m0.get("referencia") if len(sels) == 1 and m0 else "casas"
        pm = "  (mercado: %d%% · %s)" % (round(c["p_mercado"] * 100), e(ref))
    anc = " · IA cruda %d%%" % round(c["p_ia_cruda"] * 100) if c.get("anclada") else ""
    lin.append("📊 Probabilidad: <b>%d%%</b>%s%s" % (round(c["p"] * 100), pm, anc))
    if c["ev"] is not None:
        extra = " (cuota del mercado)" if c["fuente_cuota"] == "mercado" else ""
        lin.append("💰 Valor: <b>%+.1f%%</b>%s · cuota mínima <b>%.2f</b>" % (c["ev"] * 100, extra, c["cuota_minima"]))
    else:
        lin.append("💰 Vale la pena solo con cuota de <b>%.2f</b> o más" % c["cuota_minima"])
    if len(sels) == 1 and m0 and m0.get("mejor_cuota"):
        pin_txt = " · Pinnacle %.2f" % m0["pinnacle_cuota"] if m0.get("pinnacle_cuota") else ""
        lin.append("📈 Mejor cuota actual: %.2f en %s%s" % (m0["mejor_cuota"], e(m0.get("mejor_casa")), pin_txt))
    st = " · Stake sugerido <b>%gu</b> (1u = 1%% de tu banca)" % c["stake"] if c["stake"] else ""
    lin.append("✅ Confianza %d/10%s" % (c["conf"], st))
    lin.append("")
    for r in (an.get("razones") or [])[:3]:
        lin.append("• %s" % e(r))
    for r in (an.get("riesgos") or [])[:2]:
        lin.append("⚠️ %s" % e(r))
    for al in (c.get("alertas") or [])[:3]:
        lin.append("🛡️ %s" % e(al))
    if an.get("resumen"):
        lin.append("💬 <i>%s</i>" % e(an["resumen"]))
    if origen.get("link"):
        lin.append('<a href="%s">Ver mensaje original</a>' % e(origen["link"]))
    return "\n".join(lin)[:4000]


def linea_resumen(i, r, tz):
    hora = hora_local(r["inicio"], tz) if r["inicio"] else None
    cuota = " @%.2f" % r["cuota"] if r["cuota"] else ""
    ev = " · valor %+.0f%%" % (r["ev"] * 100) if r["ev"] is not None else ""
    rep = " · 🔁x%d" % r["repeticiones"] if (r["repeticiones"] or 1) > 1 else ""
    return "%d. %s <b>%s</b> — %s%s\n     %d%%%s%s%s" % (
        i, CORTO.get(r["veredicto"], "•"), e(r["evento"]), e(r["seleccion"]), cuota,
        round(r["prob"] * 100), ev, rep, " · %s" % hora if hora else "")


def resumen(filas, tz, titulo="📋 <b>Resumen de picks pendientes</b>"):
    if not filas:
        return titulo + "\n\nNo hay picks pendientes por ahora."
    mas_prob = sorted(filas, key=lambda r: r["prob"], reverse=True)[:7]
    valor = sorted([r for r in filas if r["veredicto"] == "BUENA"], key=lambda r: r["ev"] or 0, reverse=True)[:5]
    out = [titulo, "", "💎 <b>Las mejores para apostar (con valor)</b>"]
    if valor:
        out += [linea_resumen(i + 1, r, tz) for i, r in enumerate(valor)]
    else:
        out.append("Ninguna tiene valor ahora mismo. Mejor no forzar.")
    out += ["", "🏅 <b>Los más probables</b>"]
    out += [linea_resumen(i + 1, r, tz) for i, r in enumerate(mas_prob)]
    out += ["", "%d picks pendientes en total." % len(filas)]
    return "\n".join(out)[:4000]
