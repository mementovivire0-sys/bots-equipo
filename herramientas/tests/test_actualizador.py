# -*- coding: utf-8 -*-
"""
Tests del actualizador automático (herramientas/actualizador.py).

Cada test monta un "GitHub" de mentira en una carpeta (repo bare = origin), una carpeta de trabajo (la de un dev)
y una copia de ejecución (~/HQ_bots de mentira) con un bot de prueba que late, se cae o no late según su código.
Cubren los falsos positivos (poner algo que no debía) y falsos negativos (no poner algo que sí debía):
  - solo main con las pruebas en verde; ramas sin unir, commits en rojo o todavía en pruebas no se ponen,
  - un commit en verde más viejo sí se pone aunque el más nuevo esté en rojo,
  - sin red no se toca nada y se reintenta,
  - si la versión nueva no arranca / no late / se cae al principio / falla sus tests en este PC → vuelve atrás,
  - si tampoco arranca la anterior (problema del PC) no se marca la nueva como mala,
  - nunca se toca la carpeta de trabajo; los cambios a mano en la copia de ejecución se guardan (git stash),
  - el actualizador se actualiza a sí mismo, y si el nuevo no arranca el lanzador vuelve atrás.
"""
import json
import os
import signal
import subprocess
import sys
import time

import pytest

HERR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERR)
import actualizador as act  # noqa: E402

BOT = '''import os, sys, time
MODO = "%s"
lat = os.environ.get("HQ_LATIDO_ARCHIVO")
d = os.path.dirname(lat) if lat else "."
with open(os.path.join(d, "arranques.txt"), "a") as f:
    f.write(open("VERSION").read().strip() + "\\n")
if MODO == "se_cae" or (MODO == "necesita_permiso" and not os.path.exists(os.path.join(d, "permiso.txt"))):
    sys.exit(1)
t0 = time.time()
while True:
    if MODO != "sin_latido" and lat:
        with open(lat, "w") as f:
            f.write(str(time.time()))
    if MODO == "se_cae_luego" and time.time() - t0 > 1.5:
        sys.exit(2)
    time.sleep(0.2)
'''
REGISTRO = {"bots": {"bot_prueba": {"carpeta": "bots/bot_prueba", "programa": "bot.py", "latido": True,
                                    "arranque_seg": 4, "estable_seg": 0.5, "sincronizar": ["config.json"], "compartir": ["datos"],
                                    "ventanas_viejas": [], "accesos_viejos": []}}}


def g(cwd, *args, check=True):
    r = subprocess.run(["git", "-c", "user.name=prueba", "-c", "user.email=prueba@local", "-c", "commit.gpgsign=false",
                        "-c", "core.hooksPath=.sin_hooks", "-c", "init.defaultBranch=main", *args],
                       cwd=cwd, capture_output=True, text=True)
    if check and r.returncode != 0:
        raise AssertionError("git %s: %s" % (args, r.stderr))
    return r.stdout.strip()


class FakeCI:
    def __init__(self, d):
        self.d = d

    def estado(self, sha):
        return self.d.get(sha, "pendiente")


class Mundo:
    def __init__(self, tmp):
        self.tmp = str(tmp)
        self.origen = os.path.join(self.tmp, "origen.git")
        self.dev = os.path.join(self.tmp, "dev")
        self.base = os.path.join(self.tmp, "HQ_bots")
        self.ci = {}
        self.vigilantes = []
        g(self.tmp, "init", "--bare", "-b", "main", self.origen)
        g(self.tmp, "clone", self.origen, self.dev)
        g(self.dev, "checkout", "-b", "main", check=False)
        self.escribir({
            "herramientas/bots_ejecucion.json": json.dumps(REGISTRO),
            "herramientas/actualizador.py": open(os.path.join(HERR, "actualizador.py"), encoding="utf-8").read(),
            "bots/bot_prueba/bot.py": BOT % "bien",
            "bots/bot_prueba/VERSION": "1.0.0\n",
            "bots/bot_prueba/tests/test_bot.py": "OK = True\n\n\ndef test_ok():\n    assert OK\n",
            ".gitignore": "config.json\n__pycache__/\n",
        })
        self.c0 = self.commit("inicio", "verde")

    def escribir(self, archivos):
        for ruta, txt in archivos.items():
            p = os.path.join(self.dev, *ruta.split("/"))
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w", encoding="utf-8", newline="\n") as f:
                f.write(txt)

    def commit(self, msg, ci="verde", rama="main"):
        g(self.dev, "add", "-A")
        g(self.dev, "commit", "-q", "-m", msg)
        sha = g(self.dev, "rev-parse", "HEAD")
        g(self.dev, "push", "-q", "origin", "HEAD:refs/heads/" + rama)
        self.ci[sha] = ci
        return sha

    def publicar(self, version, modo="bien", ci="verde", tests_ok=True, extra=None):
        archivos = {"bots/bot_prueba/VERSION": version + "\n", "bots/bot_prueba/bot.py": BOT % modo,
                    "bots/bot_prueba/tests/test_bot.py": "OK = %s\n\n\ndef test_ok():\n    assert OK\n" % tests_ok}
        archivos.update(extra or {})
        self.escribir(archivos)
        return self.commit("versión " + version, ci)

    def instalar(self, commit=None):
        act.preparar_copia(self.base, self.origen, commit, ["bot_prueba"], self.dev, {"bot_prueba": [sys.executable]},
                           ci=FakeCI(self.ci), log=lambda m: None)
        return self.vigilante()

    def vigilante(self):
        v = act.Vigilante(self.base, ci=FakeCI(self.ci), paso=0.1)
        v.log = lambda m: None
        self.vigilantes.append(v)
        return v

    def arranques(self):
        p = os.path.join(self.base, "estado", "arranques.txt")
        return open(p).read().split() if os.path.exists(p) else []

    def info(self):
        return act.leer_json(os.path.join(self.base, "estado", "bot_prueba.json"))

    def cerrar(self):
        for v in self.vigilantes:
            v.parar_todos()


@pytest.fixture
def mundo(tmp_path, request, monkeypatch):
    if "pytest_de_verdad" not in request.keywords:
        # correr pytest en un subproceso tarda ~2 s en Windows: aquí se lee el test del bot de prueba directamente.
        # Los tests marcados `pytest_de_verdad` (y los de punta a punta) usan el pytest real.
        def tests_rapidos(py, carpeta):
            t = os.path.join(carpeta, "tests", "test_bot.py")
            if os.path.exists(t) and "OK = False" in open(t, encoding="utf-8").read():
                return False, "fallan sus tests en este PC (1 failed)"
            return None
        monkeypatch.setattr(act, "correr_tests", tests_rapidos)
    m = Mundo(tmp_path)
    yield m
    m.cerrar()


def en_marcha(m):
    v = m.instalar()
    v.arrancar(v.bots())
    ok, motivo = act.esperar_salud([v.proceso("bot_prueba")], 0.1)
    assert ok, motivo
    return v


# ------------------------------------------------------------------ GitHub dice verde / rojo / pendiente
def test_evaluar_checks():
    ok = lambda n, i=1: {"id": i, "name": n, "status": "completed", "conclusion": "success"}  # noqa: E731
    assert act.evaluar_checks([ok("verificar"), ok("secretos")]) == "verde"
    assert act.evaluar_checks([ok("verificar")]) == "pendiente"                              # falta uno
    assert act.evaluar_checks([]) == "pendiente"                                             # aún sin checks
    corriendo = {"id": 2, "name": "secretos", "status": "in_progress", "conclusion": None}
    assert act.evaluar_checks([ok("verificar"), corriendo]) == "pendiente"
    rojo = {"id": 3, "name": "verificar", "status": "completed", "conclusion": "failure"}
    assert act.evaluar_checks([rojo, ok("secretos")]) == "rojo"
    # si se re-corrió, manda el último
    assert act.evaluar_checks([rojo, ok("verificar", 9), ok("secretos")]) == "verde"
    assert act.evaluar_checks([ok("verificar", 9), dict(rojo, id=10), ok("secretos")]) == "rojo"
    # otros checks (desplegar HQ) no cuentan
    assert act.evaluar_checks([ok("verificar"), ok("secretos"), dict(rojo, name="desplegar")]) == "verde"
    assert act.evaluar_checks([ok("verificar"), {"id": 5, "name": "secretos", "status": "completed",
                                                 "conclusion": "skipped"}]) == "pendiente"


def test_ci_falso_solo_con_origen_local(tmp_path, monkeypatch):
    monkeypatch.setenv(act.CI_FALSO_ENV, str(tmp_path / "ci.json"))

    class C:
        def __init__(self, u):
            self.u = u

        def url_origen(self):
            return self.u

    for url in ("https://github.com/mementovivire0-sys/bots-equipo.git", "git@github.com:a/b.git",
                "https://gitlab.com/x/y.git"):
        assert isinstance(act.ci_para(C(url)), act.CIGitHub), url
    assert isinstance(act.ci_para(C(str(tmp_path / "origen.git"))), act.CIFalso)
    assert act.slug_github("https://github.com/mementovivire0-sys/bots-equipo.git") == "mementovivire0-sys/bots-equipo"
    assert act.CIGitHub(None).slug is None
    with pytest.raises(act.ErrorCI):
        act.CIGitHub(None).estado("abc")


# ------------------------------------------------------------------ casos buenos (sin falsos negativos)
@pytest.mark.pytest_de_verdad
def test_actualiza_sola_y_reinicia_el_bot(mundo):
    v = en_marcha(mundo)
    pid_viejo = v.proceso("bot_prueba").proc.pid
    nuevo = mundo.publicar("1.0.1")
    v.ciclo()
    assert v.copia.actual() == nuevo
    assert mundo.arranques() == ["1.0.0", "1.0.1"]
    assert v.proceso("bot_prueba").vivo() and v.proceso("bot_prueba").proc.pid != pid_viejo
    info = mundo.info()
    assert info["modo"] == "automatico" and info["version"] == "1.0.1" and info["estado"] == "al_dia"
    assert info["version_main"] == "1.0.1" and info["commit"] == nuevo[:7]
    assert "vigilancia" in v.estado and v.estado["anterior"] == mundo.c0


def test_espera_a_github_y_luego_actualiza(mundo):
    v = en_marcha(mundo)
    nuevo = mundo.publicar("1.0.1", ci="pendiente")
    v.ciclo()
    assert v.copia.actual() == mundo.c0
    assert v.estado["situacion"]["estado"] == "esperando_pruebas"
    info = mundo.info()
    assert info["version"] == "1.0.0" and info["version_main"] == "1.0.1"   # HQ ve que va atrasado
    mundo.ci[nuevo] = "verde"
    v.ciclo()
    assert v.copia.actual() == nuevo


def test_salta_el_rojo_y_pone_el_verde_anterior(mundo):
    v = en_marcha(mundo)
    verde = mundo.publicar("1.0.1")
    mundo.publicar("1.0.2", ci="rojo")
    v.ciclo()
    assert v.copia.actual() == verde
    arreglo = mundo.publicar("1.0.3")
    v.ciclo()
    assert v.copia.actual() == arreglo


def test_cambio_que_no_toca_al_bot_no_lo_reinicia(mundo):
    v = en_marcha(mundo)
    pid = v.proceso("bot_prueba").proc.pid
    mundo.escribir({"dashboard/algo.txt": "hola\n"})
    nuevo = mundo.commit("solo el panel")
    v.ciclo()
    assert v.copia.actual() == nuevo
    assert v.proceso("bot_prueba").proc.pid == pid and mundo.arranques() == ["1.0.0"]


# ------------------------------------------------------------------ nunca poner lo que no toca (falsos positivos)
def test_no_pone_commits_en_rojo(mundo):
    v = en_marcha(mundo)
    mundo.publicar("1.0.1", ci="rojo")
    v.ciclo()
    assert v.copia.actual() == mundo.c0
    assert v.estado["situacion"]["estado"] == "pruebas_rojas"
    assert mundo.arranques() == ["1.0.0"]


def test_no_pone_ramas_sin_unir(mundo):
    v = en_marcha(mundo)
    mundo.escribir({"bots/bot_prueba/VERSION": "9.9.9\n"})
    rama = mundo.commit("trabajo de samuel sin publicar", "verde", rama="samuel/a-medias")
    g(mundo.dev, "reset", "-q", "--hard", mundo.c0)
    v.ciclo()
    assert v.copia.actual() == mundo.c0 != rama
    assert v.estado["situacion"]["estado"] == "al_dia"


def test_sin_red_no_toca_nada(mundo):
    v = en_marcha(mundo)
    mundo.publicar("1.0.1")
    v.copia.git("remote", "set-url", "origin", os.path.join(mundo.tmp, "no-existe.git"))
    v.ciclo()
    assert v.copia.actual() == mundo.c0
    assert v.estado["situacion"]["estado"] == "sin_red"
    assert v.proceso("bot_prueba").vivo()
    v.copia.git("remote", "set-url", "origin", mundo.origen)
    v.estado["no_antes_de"] = 0
    v.ciclo()
    assert mundo.arranques()[-1] == "1.0.1"


def test_no_toca_la_carpeta_de_trabajo_y_guarda_lo_hecho_a_mano(mundo):
    v = en_marcha(mundo)
    # el dev está a medias: en otra rama y con cambios sin guardar
    g(mundo.dev, "checkout", "-q", "-b", "rafa/a-medias")
    mundo.escribir({"bots/bot_prueba/notas.txt": "sin guardar\n"})
    with open(os.path.join(mundo.dev, "bots", "bot_prueba", "VERSION"), "w") as f:
        f.write("7.7.7\n")
    # alguien tocó a mano la copia de ejecución
    with open(os.path.join(mundo.base, "repo", "bots", "bot_prueba", "bot.py"), "a") as f:
        f.write("# parche a mano\n")
    # se publica (desde otro sitio) una versión nueva
    otro = os.path.join(mundo.tmp, "otro")
    g(mundo.tmp, "clone", "-q", mundo.origen, otro)
    with open(os.path.join(otro, "bots", "bot_prueba", "VERSION"), "w") as f:
        f.write("1.0.1\n")
    g(otro, "commit", "-q", "-am", "1.0.1")
    g(otro, "push", "-q", "origin", "HEAD:main")
    mundo.ci[g(otro, "rev-parse", "HEAD")] = "verde"
    v.ciclo()
    assert mundo.arranques()[-1] == "1.0.1"
    assert g(mundo.dev, "rev-parse", "--abbrev-ref", "HEAD") == "rafa/a-medias"
    assert open(os.path.join(mundo.dev, "bots", "bot_prueba", "VERSION")).read() == "7.7.7\n"
    assert os.path.exists(os.path.join(mundo.dev, "bots", "bot_prueba", "notas.txt"))
    assert "cambios hechos a mano" in v.copia.git("stash", "list")


# ------------------------------------------------------------------ versión que falla → vuelve atrás
def test_version_que_no_arranca_vuelve_atras(mundo):
    v = en_marcha(mundo)
    malo = mundo.publicar("1.0.1", modo="se_cae")
    v.ciclo()
    assert v.copia.actual() == mundo.c0
    assert mundo.arranques() == ["1.0.0", "1.0.1", "1.0.0"]
    assert v.proceso("bot_prueba").vivo()
    assert v.estado["intentos"][malo]["n"] == 1 and malo not in v.estado.get("malos", {})
    assert v.estado["situacion"]["estado"] == "fallo"
    assert mundo.info()["estado"] == "fallo" and mundo.info()["version_disponible"] == "1.0.1"
    v.ciclo()                                     # antes de 30 min no lo reintenta
    assert mundo.arranques()[-1] == "1.0.0"
    v.estado["intentos"][malo]["ultimo"] -= act.ESPERA_REINTENTO_SEG + 1
    v.ciclo()                                     # 2.º intento → ya es mala para este PC
    assert v.copia.actual() == mundo.c0 and malo in v.estado["malos"]
    v.estado["intentos"].pop(malo, None)
    v.ciclo()
    assert mundo.arranques().count("1.0.1") == 2  # no se reintenta más
    arreglo = mundo.publicar("1.0.2")             # pero la siguiente versión sí se pone
    v.ciclo()
    assert v.copia.actual() == arreglo and mundo.arranques()[-1] == "1.0.2"


def test_version_que_no_late_vuelve_atras(mundo):
    v = en_marcha(mundo)
    mundo.publicar("1.0.1", modo="sin_latido")
    v.ciclo()
    assert v.copia.actual() == mundo.c0 and mundo.arranques()[-1] == "1.0.0"
    assert "señal de vida" in v.estado["situacion"]["detalle"]


@pytest.mark.pytest_de_verdad
def test_tests_rojos_en_este_pc_no_cambia_nada(mundo):
    v = en_marcha(mundo)
    pid = v.proceso("bot_prueba").proc.pid
    malo = mundo.publicar("1.0.1", tests_ok=False)
    v.ciclo()
    assert v.copia.actual() == mundo.c0
    assert v.proceso("bot_prueba").proc.pid == pid                    # ni lo paró
    assert v.estado["intentos"][malo]["n"] == 1
    assert "tests" in v.estado["situacion"]["detalle"]
    assert not os.path.exists(os.path.join(mundo.base, "prueba"))    # limpió la copia de prueba


def test_se_cae_justo_despues_de_actualizar_vuelve_atras(mundo):
    v = en_marcha(mundo)
    mundo.publicar("1.0.1", modo="se_cae_luego")
    v.ciclo()
    assert v.copia.actual() != mundo.c0                               # pasó el arranque…
    limite = time.time() + 20
    while time.time() < limite and v.copia.actual() != mundo.c0:
        v.supervisar()                                                # …pero se cae 2 veces
        time.sleep(0.1)
    assert v.copia.actual() == mundo.c0 and mundo.arranques()[-1] == "1.0.0"
    assert "se cerró" in v.estado["situacion"]["detalle"]


def test_si_tampoco_arranca_la_anterior_no_culpa_a_la_nueva(mundo):
    estado = os.path.join(mundo.base, "estado")
    os.makedirs(estado)
    open(os.path.join(estado, "permiso.txt"), "w").close()
    mundo.escribir({"bots/bot_prueba/bot.py": BOT % "necesita_permiso"})
    mundo.c0 = mundo.commit("necesita permiso")
    v = en_marcha(mundo)
    os.remove(os.path.join(estado, "permiso.txt"))                   # el PC se rompe (p. ej. sin internet)
    nuevo = mundo.publicar("1.0.1", modo="necesita_permiso")
    v.ciclo()
    assert v.copia.actual() == mundo.c0
    assert nuevo not in v.estado.get("malos", {}) and nuevo not in v.estado.get("intentos", {})
    assert "tampoco" in v.estado["situacion"]["detalle"]
    open(os.path.join(estado, "permiso.txt"), "w").close()           # vuelve la normalidad
    v.estado["no_antes_de"] = 0
    v.ciclo()
    assert v.copia.actual() == nuevo


# ------------------------------------------------------------------ el actualizador se actualiza solo
def test_el_actualizador_se_actualiza_a_si_mismo(mundo):
    v = en_marcha(mundo)
    codigo = open(os.path.join(mundo.dev, "herramientas", "actualizador.py"), encoding="utf-8").read()
    nuevo = mundo.publicar("1.0.1", extra={"herramientas/actualizador.py": codigo + "\n# mejora\n"})
    with pytest.raises(act.Reinicio):
        v.ciclo()
    assert v.copia.actual() == nuevo and not v.proceso("bot_prueba").vivo()
    assert v.estado["en_prueba"]["anterior"] == mundo.c0
    v2 = mundo.vigilante()                                            # lo que hace lanzador.py: lo reabre
    v2.preparar()
    v2.verificar_prueba()
    assert "en_prueba" not in v2.estado and v2.estado["commit"] == nuevo
    assert mundo.arranques()[-1] == "1.0.1"


def test_actualizador_roto_no_se_instala(mundo):
    v = en_marcha(mundo)
    roto = mundo.publicar("1.0.1", extra={"herramientas/actualizador.py": "raise SystemExit(1)\n"})
    v.ciclo()
    assert v.copia.actual() == mundo.c0
    assert v.estado["intentos"][roto]["n"] == 1 and "actualizador" in v.estado["situacion"]["detalle"]


# ------------------------------------------------------------------ config.json sigue en la carpeta de trabajo
def test_config_se_sincroniza_en_los_dos_sentidos(mundo):
    v = mundo.instalar()
    dev = os.path.join(mundo.dev, "bots", "bot_prueba", "config.json")
    run = os.path.join(mundo.base, "repo", "bots", "bot_prueba", "config.json")
    with open(dev, "w") as f:
        f.write('{"tope": 1}')
    v.sincronizar_config()
    assert open(run).read() == '{"tope": 1}'
    with open(run, "w") as f:                                         # el bot guardó una clave
        f.write('{"tope": 1, "clave": "x"}')
    os.utime(run, (time.time() + 5, time.time() + 5))
    v.sincronizar_config()
    assert open(dev).read() == '{"tope": 1, "clave": "x"}'
    assert os.listdir(os.path.join(mundo.base, "respaldos"))          # respaldo del que se reemplazó
    v.sincronizar_config()                                            # iguales: no hace nada
    assert len(os.listdir(os.path.join(mundo.base, "respaldos"))) == 1
    assert "config.json" not in v.copia.git("status", "--porcelain")  # sigue ignorado por git


def test_un_solo_vigilante_por_pc(tmp_path):
    a = act.tomar_candado(str(tmp_path))
    assert a is not None
    assert act.tomar_candado(str(tmp_path)) is None
    a.close()
    b = act.tomar_candado(str(tmp_path))
    assert b is not None
    b.close()


def test_instalar_solo_versiones_publicadas_y_en_verde(mundo):
    mundo.escribir({"bots/bot_prueba/VERSION": "5.0.0\n"})
    rama = mundo.commit("rama", "verde", rama="italo/x")
    g(mundo.dev, "reset", "-q", "--hard", mundo.c0)
    with pytest.raises(act.Fallo):
        act.preparar_copia(mundo.base, mundo.origen, rama, ["bot_prueba"], mundo.dev, {}, ci=FakeCI(mundo.ci),
                           log=lambda m: None)
    rojo = mundo.publicar("1.0.1", ci="rojo")
    with pytest.raises(act.Fallo):
        act.preparar_copia(mundo.base, mundo.origen, rojo, ["bot_prueba"], mundo.dev, {}, ci=FakeCI(mundo.ci),
                           log=lambda m: None)
    assert act.preparar_copia(mundo.base, mundo.origen, None, ["bot_prueba"], mundo.dev, {},
                              ci=FakeCI(mundo.ci), log=lambda m: None) == mundo.c0   # el último verde


# ------------------------------------------------------------------ de punta a punta, con el lanzador de verdad
def _lanzar(m, ci_json):
    with open(ci_json, "w") as f:
        json.dump(m.ci, f)
    aj = act.leer_json(os.path.join(m.base, "ajustes.json"))
    aj["intervalo_seg"] = 1
    act.escribir_json(os.path.join(m.base, "ajustes.json"), aj)
    env = dict(os.environ, HQ_LANZADOR_ESPERA="0.05", **{act.CI_FALSO_ENV: ci_json})
    kw = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP} if act.ES_WINDOWS else {}
    return subprocess.Popen([sys.executable, os.path.join(m.base, "lanzador.py")], env=env,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)


def _matar(p):
    if act.ES_WINDOWS:
        subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True)
    else:
        p.send_signal(signal.SIGTERM)
    try:
        p.wait(30)
    except subprocess.TimeoutExpired:
        p.kill()


def _esperar(cond, seg=40):
    limite = time.time() + seg
    while time.time() < limite:
        if cond():
            return True
        time.sleep(0.2)
    return False


def test_de_punta_a_punta_con_el_lanzador(mundo):
    mundo.instalar()
    ci_json = os.path.join(mundo.tmp, "ci.json")
    p = _lanzar(mundo, ci_json)
    try:
        assert _esperar(lambda: mundo.arranques() == ["1.0.0"]), "el bot no arrancó"
        nuevo = mundo.publicar("1.0.1")
        with open(ci_json, "w") as f:
            json.dump(mundo.ci, f)
        assert _esperar(lambda: mundo.arranques()[-1:] == ["1.0.1"]), mundo.arranques()
        assert _esperar(lambda: act.leer_json(os.path.join(mundo.base, "estado.json")).get("commit") == nuevo)
    finally:
        _matar(p)
    assert _esperar(lambda: not act.tomar_candado(mundo.base) is None, 20)   # el vigilante se cerró


def test_lanzador_vuelve_atras_si_el_actualizador_nuevo_no_arranca(mundo):
    mundo.instalar()
    roto = mundo.publicar("1.0.1", extra={"herramientas/actualizador.py": "import sys\nsys.exit(1)\n"})
    # simula que el roto se coló (p. ej. falla solo al arrancar de verdad)
    copia = act.Copia(os.path.join(mundo.base, "repo"))
    copia.traer()
    copia.poner(roto)
    est = act.leer_json(os.path.join(mundo.base, "estado.json"))
    est.update(commit=roto, en_prueba={"commit": roto, "anterior": mundo.c0, "bots": ["bot_prueba"], "desde": 0})
    act.escribir_json(os.path.join(mundo.base, "estado.json"), est)
    p = _lanzar(mundo, os.path.join(mundo.tmp, "ci.json"))
    try:
        assert _esperar(lambda: copia.actual() == mundo.c0), "el lanzador no volvió atrás"
        assert roto in act.leer_json(os.path.join(mundo.base, "estado.json")).get("malos", {})
        assert _esperar(lambda: "1.0.0" in mundo.arranques()), "el vigilante viejo no arrancó el bot"
    finally:
        _matar(p)


def test_registro_real_es_valido():
    reg = act.leer_registro(os.path.dirname(HERR))
    assert "analista_apuestas" in reg
    for nombre, conf in reg.items():
        assert os.path.isdir(os.path.join(os.path.dirname(HERR), conf["carpeta"])), nombre
        assert os.path.isfile(os.path.join(os.path.dirname(HERR), conf["carpeta"], conf["programa"])), nombre


def test_solo_para_procesos_que_son_nuestros(tmp_path):
    base = str(tmp_path / "HQ_bots")
    os.makedirs(base)
    falso = os.path.join(base, "lanzador.py")
    with open(falso, "w") as f:
        f.write("import time\ntime.sleep(120)\n")
    p = subprocess.Popen([sys.executable, falso])
    ajeno = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(120)"])
    try:
        assert _esperar(lambda: act.es_nuestro(p.pid, base), 20)     # (recién lanzado puede tardar en verse)
        assert act.es_nuestro(ajeno.pid, base) is False                # otro programa (p. ej. PID reutilizado)
        act.escribir_json(os.path.join(base, "pids.json"), {"lanzador": ajeno.pid})
        act.parar_instalado(base)
        assert ajeno.poll() is None                                     # no lo tocó
        act.escribir_json(os.path.join(base, "pids.json"), {"lanzador": p.pid})
        act.parar_instalado(base)
        assert _esperar(lambda: p.poll() is not None, 20)              # el nuestro sí se para
    finally:
        for x in (p, ajeno):
            if x.poll() is None:
                x.kill()


def test_carpeta_de_sesion_compartida_no_se_pierde(mundo):
    # p. ej. datos/perfil_chrome del lector (sesión de WhatsApp): vive en la carpeta de trabajo
    sesion = os.path.join(mundo.dev, "bots", "bot_prueba", "datos")
    os.makedirs(sesion)
    with open(os.path.join(sesion, "sesion.txt"), "w") as f:
        f.write("whatsapp")
    run = os.path.join(mundo.base, "repo", "bots", "bot_prueba", "datos")
    v = en_marcha(mundo)
    assert open(os.path.join(run, "sesion.txt")).read() == "whatsapp"
    with open(os.path.join(run, "nuevo.txt"), "w") as f:            # lo que escribe el bot queda en su sitio
        f.write("x")
    assert os.path.exists(os.path.join(sesion, "nuevo.txt"))
    mundo.publicar("1.0.1")
    v.ciclo()
    assert mundo.arranques()[-1] == "1.0.1"
    assert open(os.path.join(run, "sesion.txt")).read() == "whatsapp"   # sigue tras actualizar
    v.parar_todos()
    v.quitar_enlaces()                                                  # desinstalar: solo quita el enlace
    assert not os.path.exists(run) and os.path.exists(os.path.join(sesion, "sesion.txt"))
    os.makedirs(run)                                                    # una carpeta de verdad en la copia
    open(os.path.join(run, "viejo.txt"), "w").close()
    v.compartir_carpetas("bot_prueba")                                  # se guarda en respaldos, no se borra
    assert os.path.exists(os.path.join(run, "sesion.txt"))
    assert any(n.endswith("datos") for n in os.listdir(os.path.join(mundo.base, "respaldos")))
