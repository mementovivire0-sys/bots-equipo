# -*- coding: utf-8 -*-
"""
Tests del panel (dashboard/panel). Solo librería estándar + pytest: el CI no instala Node.

Comprueban lo que más fácil se rompe cuando otra IA toca el panel:
  - que cada sección del menú tenga su página (si no, el enlace da 404),
  - que estén las 11 secciones equivalentes a las del admin de Shopify,
  - que los eventos de ejemplo cumplan el contrato v1 (compartido/eventos.py),
  - que el panel no lea archivos internos de los bots (AVISOS A001),
  - que no se cuelen claves en los datos de ejemplo.
"""
import json
import os
import re

from compartido.eventos import validar

PANEL = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "panel")


def _leer_json(ruta):
    with open(os.path.join(PANEL, ruta), encoding="utf-8") as f:
        return json.load(f)


def _rutas_del_menu():
    nav = _leer_json("lib/navegacion.json")
    items = nav["principal"] + nav["canales"] + nav["apps"] + nav["final"]
    rutas = []
    for item in items:
        rutas.append(item["href"])
        rutas.extend(h["href"] for h in item.get("hijos", []))
    return items, rutas


def _pagina_de(ruta):
    carpeta = os.path.join(PANEL, "app", *[p for p in ruta.strip("/").split("/") if p])
    return [os.path.join(carpeta, n) for n in ("page.js", "page.jsx")]


def test_cada_enlace_del_menu_tiene_pagina():
    _, rutas = _rutas_del_menu()
    faltan = [r for r in rutas if not any(os.path.isfile(p) for p in _pagina_de(r))]
    assert not faltan, "Secciones del menú sin página (darían 404): %s" % faltan


def test_estan_todas_las_secciones_de_shopify():
    items, rutas = _rutas_del_menu()
    esperadas = {"/", "/apuestas", "/apuestas/pendientes", "/bots", "/senales", "/finanzas",
                 "/leaderboard", "/configuracion", "/analitica/jugada-del-dia", "/analitica/historial"}
    assert esperadas <= set(rutas), "Faltan secciones reales en el menú: %s" % sorted(esperadas - set(rutas))

    for rel in ("app/page.js", "app/bots/page.js", "app/senales/page.js", "app/finanzas/page.js",
                "app/leaderboard/page.js", "app/configuracion/page.js", "components/Marco.jsx"):
        with open(os.path.join(PANEL, rel), encoding="utf-8") as f:
            txt = f.read()
        assert "@/lib/demo" not in txt, f"{rel} no debe importar datos falsos de demo.js"


def test_rutas_del_menu_no_se_repiten():
    _, rutas = _rutas_del_menu()
    repetidas = {r for r in rutas if rutas.count(r) > 1}
    assert not repetidas, "Rutas repetidas en el menú: %s" % repetidas


def test_eventos_de_ejemplo_cumplen_el_contrato():
    eventos = _leer_json("lib/eventos_demo.json")["eventos"]
    assert eventos, "No hay eventos de ejemplo"
    for ev in eventos:
        validar(ev)  # lanza ValueError con el motivo si alguno no cumple
    tipos = {e["tipo"] for e in eventos}
    assert tipos == {"estado", "error", "pick", "resultado", "operacion", "resumen"}, \
        "Los ejemplos deberían cubrir los 6 tipos del contrato (faltan: %s)" % (
            {"estado", "error", "pick", "resultado", "operacion", "resumen"} - tipos)
    ids = [e["id"] for e in eventos]
    assert len(ids) == len(set(ids)), "Hay eventos con id repetido"


def _codigo_del_panel():
    for raiz, dirs, archivos in os.walk(PANEL):
        dirs[:] = [d for d in dirs if d not in ("node_modules", ".next")]
        for n in archivos:
            if n.endswith((".js", ".jsx", ".json", ".mjs")) and n != "package-lock.json":
                ruta = os.path.join(raiz, n)
                with open(ruta, encoding="utf-8") as f:
                    yield ruta, f.read()


def test_el_panel_no_importa_codigo_de_los_bots():
    # A001: el dashboard solo habla con los bots por el contrato de eventos.
    prohibido = re.compile(r"""(from|import|require\()\s*['"][^'"]*bots/""")
    culpables = [os.path.relpath(r, PANEL) for r, txt in _codigo_del_panel() if prohibido.search(txt)]
    assert not culpables, "Estos archivos importan código de un bot (usa el contrato de eventos): %s" % culpables


def test_no_hay_claves_en_el_panel():
    patrones = [
        re.compile(r"\d{8,10}:[A-Za-z0-9_-]{35}"),  # token de bot de Telegram
        re.compile(r"sk-[A-Za-z0-9_-]{20,}"),        # claves tipo OpenAI / Anthropic
        re.compile(r"api_hash\s*[:=]\s*['\"][0-9a-f]{32}"),
    ]
    culpables = [os.path.relpath(r, PANEL) for r, txt in _codigo_del_panel() if any(p.search(txt) for p in patrones)]
    assert not culpables, "Parece que hay una clave escrita en: %s" % culpables


def test_next_no_genera_su_propio_agents_md():
    # Next.js 16 crea un AGENTS.md que contradice las reglas del repo. Debe quedar apagado.
    with open(os.path.join(PANEL, "next.config.mjs"), encoding="utf-8") as f:
        cfg = f.read()
    assert "agentRules: false" in cfg
    assert not os.path.exists(os.path.join(PANEL, "AGENTS.md"))


def test_existe_login_y_esquema_de_sesiones():
    assert os.path.isfile(os.path.join(PANEL, "app", "login", "page.js")), "Falta la página /login"
    env_example = os.path.join(PANEL, ".env.local.example")
    assert os.path.isfile(env_example), "Falta .env.local.example para Supabase"
    with open(env_example, encoding="utf-8") as f:
        env_txt = f.read()
    assert "NEXT_PUBLIC_SUPABASE_URL=" in env_txt
    assert "NEXT_PUBLIC_SUPABASE_ANON_KEY=" in env_txt
    assert "https://" not in env_txt, ".env.local.example no debe contener URLs ni claves reales"

    schema = os.path.join(os.path.dirname(PANEL), "supabase", "schema.sql")
    assert os.path.isfile(schema), "Falta dashboard/supabase/schema.sql"
    with open(schema, encoding="utf-8") as f:
        sql = f.read().lower()
    assert "create table" in sql and "public.perfiles" in sql and "public.participaciones" in sql
    assert "enable row level security" in sql
    assert "set search_path = ''" in sql, "La función SECURITY DEFINER debe fijar search_path vacío"
    assert "revoke execute on function public.crear_perfil_nuevo_usuario()" in sql, \
        "La función trigger SECURITY DEFINER no debe ser ejecutable por anon/authenticated"


def test_paginas_conectadas_a_supabase_y_vercel():
    for rel in ("app/apuestas/pendientes/page.js", "app/apuestas/[id]/page.js"):
        with open(os.path.join(PANEL, rel), encoding="utf-8") as f:
            txt = f.read()
        assert "useSesion" in txt, f"{rel} debe leer datos de useSesion() para funcionar con Supabase"

    with open(os.path.join(PANEL, "components", "SesionContext.jsx"), encoding="utf-8") as f:
        ctx = f.read()
    assert "upsert(" in ctx, "SesionContext debe auto-crear el perfil si falta en Supabase"
    assert "emailRedirectTo" in ctx, "SesionContext debe incluir emailRedirectTo para correos en Vercel"


def test_workflow_despliegue_automatico_hq():
    raiz_repo = os.path.dirname(os.path.dirname(PANEL))
    wf = os.path.join(raiz_repo, ".github", "workflows", "desplegar_hq.yml")
    assert os.path.isfile(wf), "Falta el workflow de despliegue automático .github/workflows/desplegar_hq.yml"
    with open(wf, encoding="utf-8") as f:
        txt = f.read()
    assert "dashboard/panel" in txt
    assert "secrets.VERCEL_TOKEN" in txt
    assert "vercel@latest deploy --prod" in txt


def test_login_compatible_con_gestores_de_contrasenas():
    with open(os.path.join(PANEL, "app", "login", "page.js"), encoding="utf-8") as f:
        login = f.read()
    assert '"new-password"' in login, "En registro debe usar autoComplete='new-password' para sugerir contraseña"
    assert '"current-password"' in login, "En inicio de sesión debe usar autoComplete='current-password'"
    assert 'autoComplete="one-time-code"' in login, "En código OTP debe usar autoComplete='one-time-code'"
    assert "cuentaCreadaCorreo" in login, "Tras crear cuenta debe mostrar una vista dedicada de confirmación"
    assert "enviarRestablecimiento" in login, "Debe incluir flujo de recuperación de contraseña"
    assert "iniciarConGoogle" in login, "Debe incluir botón de inicio de sesión con Google"
    assert "mostrarPass" in login, "Debe incluir botón para ver/ocultar contraseña"


def test_plantillas_correo_headquarters():
    assert os.path.isfile(os.path.join(PANEL, "public", "logo-hq.png")), "Falta public/logo-hq.png para correos (Gmail bloquea SVG)"
    carpeta = os.path.join(os.path.dirname(PANEL), "supabase", "plantillas_correo")
    for nombre, variable in (
        ("confirmar_cuenta.html", "{{ .ConfirmationURL }}"),
        ("codigo_acceso.html", "{{ .Token }}"),
        ("restablecer_clave.html", "{{ .ConfirmationURL }}"),
    ):
        ruta = os.path.join(carpeta, nombre)
        assert os.path.isfile(ruta), f"Falta plantilla de correo {nombre}"
        with open(ruta, encoding="utf-8") as f:
            html = f.read()
        assert "HeadQuarters" in html
        assert "logo-hq.png" in html
        assert variable in html


def test_favicon_y_fondo_interactivo_login():
    assert os.path.isfile(os.path.join(PANEL, "app", "icon.svg")), "Falta el favicon app/icon.svg"
    assert os.path.isfile(os.path.join(PANEL, "components", "FondoParticulas.jsx")), "Falta FondoParticulas.jsx"
    assert os.path.isfile(os.path.join(PANEL, "components", "LogoHQ.jsx")), "Falta LogoHQ.jsx"
    with open(os.path.join(PANEL, "app", "login", "page.js"), encoding="utf-8") as f:
        login = f.read()
    assert "FondoParticulas" in login
    assert "LogoHQ" in login
    with open(os.path.join(PANEL, "components", "Marco.jsx"), encoding="utf-8") as f:
        marco = f.read()
    assert "LogoHQ" in marco


def test_paginas_legales_publicas():
    for ruta in ("privacidad", "terminos"):
        archivo = os.path.join(PANEL, "app", ruta, "page.js")
        assert os.path.isfile(archivo), f"Falta página pública /{ruta}"
    with open(os.path.join(PANEL, "components", "Marco.jsx"), encoding="utf-8") as f:
        marco = f.read()
    assert '"/privacidad"' in marco and '"/terminos"' in marco
    assert "hq-zoom-entrada" in marco


def test_sonidos_loom_integrados():
    ruta = os.path.join(PANEL, "lib", "sonidos.js")
    assert os.path.isfile(ruta), "Falta dashboard/panel/lib/sonidos.js"
    with open(ruta, encoding="utf-8") as f:
        txt = f.read()
    for fn in ("sonidoEntrar", "sonidoPaso", "sonidoExito", "sonidoOnda"):
        assert f"export function {fn}" in txt
    assert "ultimoEntrar" in txt, "sonidoEntrar debe tener antirrebote para evitar doble onda"
    with open(os.path.join(PANEL, "app", "login", "page.js"), encoding="utf-8") as f:
        login = f.read()
    assert "saliendoRef" in login, "entrarConZoom debe protegerse con useRef para sonar una sola vez"


def test_analista_craft_maqueta_y_aislamiento():
    motor = os.path.join(PANEL, "lib", "motor_craft.js")
    api = os.path.join(PANEL, "app", "api", "craft", "route.js")
    pagina = os.path.join(PANEL, "app", "senales", "analista-craft", "page.js")
    for ruta in (motor, api, pagina):
        assert os.path.isfile(ruta), f"Falta archivo del Analista C.R.A.F.T.: {ruta}"

    with open(motor, encoding="utf-8") as f:
        m_txt = f.read()
    for fn in ("poissonPMF", "probabilidadesDesdePoisson", "calcularEV", "calcularStakeKelly", "analizarPartidoCraft"):
        assert f"export function {fn}" in m_txt, f"Falta {fn} en lib/motor_craft.js"

    with open(pagina, encoding="utf-8") as f:
        p_txt = f.read()
    assert "useSesion" in p_txt and "registrarEntrada" in p_txt, \
        "Analista C.R.A.F.T. debe registrar picks solo en la sesión personal vía useSesion().registrarEntrada"
    assert "bots/analista_apuestas/" in p_txt, "Debe indicar claramente que es maqueta sin tocar el bot existente"


def test_puente_bots_supabase_en_hq():
    sql_path = os.path.join(os.path.dirname(PANEL), "supabase", "bots_hq.sql")
    assert os.path.isfile(sql_path), "Falta dashboard/supabase/bots_hq.sql"
    with open(sql_path, encoding="utf-8") as f:
        sql = f.read().lower()
    for tabla in ("public.bots_estado", "public.senales_hq", "public.bots_comandos", "public.bots_grupos_config"):
        assert tabla in sql, f"Falta la tabla {tabla} en bots_hq.sql"
    assert "enable row level security" in sql

    assert os.path.isfile(os.path.join(PANEL, "lib", "bots_hq.js"))
    with open(os.path.join(PANEL, "app", "bots", "page.js"), encoding="utf-8") as f:
        bots_txt = f.read()
    assert "cargarEstadoBots" in bots_txt and "enviarComandoBot" in bots_txt and "guardarGruposBot" in bots_txt
    with open(os.path.join(PANEL, "app", "senales", "page.js"), encoding="utf-8") as f:
        sen_txt = f.read()
    assert "cargarSenalesReales" in sen_txt and "registrarEntrada" in sen_txt
    assert "postgres_changes" in sen_txt and "rankingGrupos" in sen_txt
    assert "AvatarGrupo" in sen_txt and "AvatarGrupo" in bots_txt
    assert "enviarOrdenBoleto" in sen_txt
    assert 'casaElegida !== "KingDeportes"' in sen_txt, "KingDeportes fija la cuota: no debe pedir editarla en /senales"
    assert "parsearCuotaDecimal" in sen_txt, "Al confirmar boleto debe guardar la cuota real reportada por KingDeportes"
    assert os.path.isfile(os.path.join(os.path.dirname(PANEL), "supabase", "ordenes_boleto.sql"))
    assert os.path.isfile(os.path.join(PANEL, "components", "AvatarGrupo.jsx"))
    assert os.path.isfile(os.path.join(PANEL, "public", "avatares", "tipsanalistas.jpg"))
    assert os.path.isfile(os.path.join(PANEL, "public", "avatares", "grupo-vip-diciembre.jpg"))


def test_dopamina_y_modo_oscuro_hq():
    dop = os.path.join(PANEL, "components", "Dopamina.jsx")
    assert os.path.isfile(dop), "Falta components/Dopamina.jsx"
    with open(dop, encoding="utf-8") as f:
        d_txt = f.read()
    for sym in ("lanzarConfeti", "NumeroAnimado", "MedidorEV", "StepperBoleto", "CurvaGanancias"):
        assert f"export function {sym}" in d_txt, f"Falta {sym} en Dopamina.jsx"
    assert "@/lib/demo" not in d_txt

    with open(os.path.join(PANEL, "app", "globals.css"), encoding="utf-8") as f:
        css = f.read()
    assert '[data-tema="oscuro"]' in css, "Falta soporte de tema oscuro en globals.css"

    with open(os.path.join(PANEL, "lib", "sonidos.js"), encoding="utf-8") as f:
        son = f.read()
    assert "export function sonidoCelebracion" in son

    with open(os.path.join(PANEL, "app", "senales", "page.js"), encoding="utf-8") as f:
        sen = f.read()
    assert "/senales/analista-craft" in sen, "Señales debe enlazar limpio al Laboratorio C.R.A.F.T."
    assert "StepperBoleto" in sen and "MedidorEV" in sen






def test_soporte_cloudbet_en_hq():
    from pathlib import Path
    panel_dir = Path(PANEL)
    senales = (panel_dir / "app" / "senales" / "page.js").read_text(encoding="utf-8")
    cfg = (panel_dir / "app" / "configuracion" / "page.js").read_text(encoding="utf-8")
    bots_hq = (panel_dir / "lib" / "bots_hq.js").read_text(encoding="utf-8")
    revisar = (panel_dir / "lib" / "revisarSenal.mjs").read_text(encoding="utf-8")

    # Regla critica: conservar literal para tests existentes y soportar Cloudbet sin cuota manual
    assert 'casaElegida !== "KingDeportes"' in senales
    assert '<option value="Cloudbet">Cloudbet</option>' in senales
    assert "prepararEnCasa(" in senales
    assert "saldoCloudbet" in senales
    assert "cloudbet.com/es/sports" in senales

    assert '<option value="Cloudbet">Cloudbet</option>' in cfg
    assert 'casa === "Cloudbet"' in bots_hq
    assert 'casa === "Cloudbet"' in revisar
