# -*- coding: utf-8 -*-
"""
ACTUALIZADOR AUTOMÁTICO DE LOS BOTS — lo que alguien publica en `main` llega solo a los bots de los 3 PCs.

Cada PC corre sus bots desde una COPIA DE EJECUCIÓN aparte (~/HQ_bots/repo), no desde la carpeta de trabajo.
Así se actualiza sin tocar el trabajo en curso de nadie (ramas, cambios sin guardar, config.json, sesiones).

    python herramientas/actualizador.py instalar      # una vez por PC (elige solo los bots con config.json)
    python herramientas/actualizador.py estado        # qué versión corre cada bot y si hay una nueva
    python herramientas/actualizador.py revisar       # mira GitHub y dice qué haría (no cambia nada)
    python herramientas/actualizador.py desinstalar   # vuelve a como estaba (los bots se abren a mano)
    python herramientas/actualizador.py vigilar       # el bucle que arranca con el PC (lo lanza lanzador.py)

Reglas (ver cerebro/conceptos/Actualizador automático.md y la ADR 0004):
  1. Solo pasa a commits de origin/main cuyos checks 'verificar' y 'secretos' están en verde en GitHub.
     Nunca a una rama, nunca a un commit en rojo o todavía en pruebas.
  2. Antes de cambiar, prueba esa versión en ESTE PC (librerías + tests del bot) en una copia temporal.
  3. Cambia, reinicia el bot y espera su latido. Si no late, o se cae varias veces al principio,
     vuelve sola a la versión anterior y lo cuenta en HQ.
  4. Si no hay internet o GitHub no contesta, no cambia nada y lo vuelve a intentar.
Solo usa la librería estándar (y pytest para las pruebas). Compatible con Python 3.9 (Mac de Samuel).
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
ES_WINDOWS = os.name == "nt"

CHECKS_OBLIGATORIOS = ("verificar", "secretos")     # nombres de los checks del CI (.github/workflows/ci.yml)
CONCLUSIONES_ROJAS = {"failure", "cancelled", "timed_out", "action_required", "startup_failure", "stale"}
REGISTRO = "herramientas/bots_ejecucion.json"       # cómo se corre cada bot
YO_MISMO = ("herramientas/actualizador.py",)        # si cambia, el vigilante se reinicia con el código nuevo
INTERVALO_SEG = 180                                 # cada cuánto mira GitHub
MAX_COMMITS_A_MIRAR = 20
MAX_INTENTOS = 2                                    # una versión que falla 2 veces en este PC no se reintenta
ESPERA_REINTENTO_SEG = 30 * 60
VIGILANCIA_SEG = 20 * 60                            # tras actualizar: si el bot se cae 2 veces aquí, vuelve atrás
CAIDAS_PARA_VOLVER = 2
SALIDA_REINICIO = 3                                 # "reiníciame con el código nuevo" (lo entiende lanzador.py)
SALIDA_YA_HAY_OTRO = 4
CI_FALSO_ENV = "HQ_SOLO_PRUEBAS_CI_FALSO"           # solo para pruebas con un origen local (nunca con GitHub)


class Fallo(Exception):
    pass


class ErrorGit(Fallo):
    pass


class ErrorCI(Fallo):
    pass


class Reinicio(Exception):
    """El código del actualizador cambió: hay que salir y que lanzador.py lo vuelva a abrir."""


# ------------------------------------------------------------------ utilidades
def ahora_iso(ts=None):
    return dt.datetime.fromtimestamp(ts if ts is not None else time.time(), dt.timezone.utc).isoformat(timespec="seconds")


def decir(msg):
    """print que nunca rompe (consolas de Windows sin UTF-8 no saben pintar emojis)."""
    try:
        print(msg, flush=True)
    except UnicodeEncodeError:
        print(str(msg).encode("ascii", "replace").decode("ascii"), flush=True)


def base_por_defecto():
    return os.environ.get("HQ_BOTS_DIR") or os.path.join(os.path.expanduser("~"), "HQ_bots")


def leer_json(ruta, defecto=None):
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {} if defecto is None else defecto


def escribir_json(ruta, datos):
    """Escribe de golpe (archivo temporal + reemplazo): nunca queda un JSON a medias."""
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    tmp = ruta + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2)
    os.replace(tmp, ruta)


def corto(sha):
    return (sha or "")[:7]


def version_tupla(v):
    try:
        return tuple(int(x) for x in str(v).strip().split("."))
    except (ValueError, AttributeError):
        return ()


def sin_hq_env(env=None):
    """Entorno limpio para pruebas: sin las variables que solo usa el bot de verdad."""
    e = dict(env or os.environ)
    for k in ("HQ_LATIDO_ARCHIVO", "HQ_EJECUCION_ARCHIVO", CI_FALSO_ENV):
        e.pop(k, None)
    return e


class Registro:
    """Diario del actualizador: consola + ~/HQ_bots/actualizador.log (se recorta solo)."""

    def __init__(self, base):
        self.ruta = os.path.join(base, "actualizador.log")

    def __call__(self, msg):
        linea = "[%s] %s" % (dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), msg)
        decir(linea)
        try:
            os.makedirs(os.path.dirname(self.ruta), exist_ok=True)
            if os.path.exists(self.ruta) and os.path.getsize(self.ruta) > 2_000_000:
                os.replace(self.ruta, self.ruta + ".1")
            with open(self.ruta, "a", encoding="utf-8") as f:
                f.write(linea + "\n")
        except OSError:
            pass


# ------------------------------------------------------------------ la copia de ejecución (git)
class Copia:
    def __init__(self, ruta):
        self.ruta = ruta

    def git(self, *args, timeout=120, check=True, entrada=None):
        env = dict(os.environ, GIT_TERMINAL_PROMPT="0", GCM_INTERACTIVE="never")
        cmd = ["git", "-c", "core.quotepath=off", "-c", "advice.detachedHead=false",
               "-c", "user.name=actualizador", "-c", "user.email=actualizador@hq.local", *args]
        try:
            r = subprocess.run(cmd, cwd=self.ruta, capture_output=True, text=True, encoding="utf-8",
                               errors="replace", timeout=timeout, env=env, input=entrada)
        except subprocess.TimeoutExpired:
            raise ErrorGit("git %s tardó más de %d s" % (args[0], timeout))
        except OSError as ex:
            raise ErrorGit("no pude ejecutar git: %s" % ex)
        if check and r.returncode != 0:
            raise ErrorGit("git %s: %s" % (" ".join(args[:3]), (r.stderr or r.stdout).strip()[-400:]))
        return r.stdout.strip() if check else r

    def existe(self):
        return os.path.isdir(os.path.join(self.ruta, ".git"))

    def actual(self):
        return self.git("rev-parse", "HEAD")

    def traer(self):
        """Trae SOLO la rama main de GitHub (nunca las ramas de trabajo de nadie)."""
        self.git("fetch", "--quiet", "--prune", "origin", "+refs/heads/main:refs/remotes/origin/main", timeout=180)

    def main(self):
        return self.git("rev-parse", "--verify", "refs/remotes/origin/main^{commit}")

    def es_ancestro(self, a, b):
        return self.git("merge-base", "--is-ancestor", a, b, check=False).returncode == 0

    def nuevos(self, desde, hasta, limite=MAX_COMMITS_A_MIRAR):
        """Commits de main posteriores a `desde`, del más nuevo al más viejo (solo la línea principal)."""
        out = self.git("rev-list", "--first-parent", "--max-count=%d" % limite, "%s..%s" % (desde, hasta))
        return [x for x in out.splitlines() if x]

    def cambiados(self, a, b):
        return [x for x in self.git("diff", "--name-only", a, b).splitlines() if x]

    def leer(self, sha, ruta):
        r = self.git("show", "%s:%s" % (sha, ruta), check=False)
        return r.stdout if r.returncode == 0 else None

    def version(self, sha, carpeta):
        if not re.fullmatch(r"[0-9a-f]{40}", sha or ""):
            sha = self.git("rev-parse", "--verify", sha + "^{commit}")
        cache = self.__dict__.setdefault("_versiones", {})
        if (sha, carpeta) not in cache:                       # un commit no cambia nunca: se puede recordar
            cache[(sha, carpeta)] = (self.leer(sha, carpeta + "/VERSION") or "").strip() or "?"
        return cache[(sha, carpeta)]

    def sucia(self):
        return bool(self.git("status", "--porcelain", "--untracked-files=no"))

    def poner(self, sha, motivo=""):
        """Deja la copia exactamente en `sha`. Si alguien tocó archivos a mano aquí, los guarda en git stash."""
        guardado = False
        if self.sucia():
            self.git("stash", "push", "-m", "actualizador %s: cambios hechos a mano en la copia de ejecución (%s)"
                     % (dt.datetime.now().strftime("%Y-%m-%d %H:%M"), motivo or "antes de cambiar de versión"))
            guardado = True
        self.git("checkout", "--force", "--detach", sha)
        if self.actual() != sha or self.sucia():
            raise ErrorGit("la copia no quedó limpia en %s" % corto(sha))
        return guardado

    def url_origen(self):
        return self.git("remote", "get-url", "origin", check=False).stdout.strip()


def slug_github(url):
    m = re.search(r"github\.com[:/]+([^/]+)/([^/]+?)(?:\.git)?/?$", url or "")
    return "%s/%s" % (m.group(1), m.group(2)) if m else None


# ------------------------------------------------------------------ ¿pasó las pruebas de GitHub?
def evaluar_checks(runs, obligatorios=CHECKS_OBLIGATORIOS):
    """verde = todos los checks obligatorios terminados en success (si se re-corrió uno, manda el último).
    rojo = alguno falló. pendiente = falta alguno o sigue corriendo."""
    ultimo = {}
    for r in runs or []:
        n = r.get("name")
        if n not in obligatorios:
            continue
        if n not in ultimo or (r.get("id") or 0) > (ultimo[n].get("id") or 0):
            ultimo[n] = r
    if any((r.get("conclusion") or "").lower() in CONCLUSIONES_ROJAS for r in ultimo.values()):
        return "rojo"
    if len(ultimo) == len(obligatorios) and all(
            r.get("status") == "completed" and (r.get("conclusion") or "").lower() == "success" for r in ultimo.values()):
        return "verde"
    return "pendiente"


class CIGitHub:
    """Pregunta a GitHub por los checks de un commit: con `gh` si está, si no con la credencial que ya usa git."""

    def __init__(self, slug, cache=None):
        self.slug = slug
        self.cache = cache if cache is not None else {}

    def estado(self, sha):
        c = self.cache.get(sha)
        if c and (c["e"] == "verde" or (c["e"] == "rojo" and time.time() - c["t"] < ESPERA_REINTENTO_SEG)):
            return c["e"]
        e = evaluar_checks(self._runs(sha))
        if e in ("verde", "rojo"):
            self.cache[sha] = {"e": e, "t": time.time()}
        return e

    def _runs(self, sha):
        if not self.slug:
            raise ErrorCI("el origen no es un repo de GitHub")
        ruta = "repos/%s/commits/%s/check-runs?per_page=100" % (self.slug, sha)
        errores = []
        if shutil.which("gh"):
            try:
                r = subprocess.run(["gh", "api", ruta], capture_output=True, text=True, encoding="utf-8",
                                   errors="replace", timeout=40)
                if r.returncode == 0:
                    return json.loads(r.stdout).get("check_runs", [])
                errores.append("gh: " + (r.stderr or r.stdout).strip()[-200:])
            except (OSError, subprocess.TimeoutExpired, ValueError) as ex:
                errores.append("gh: %s" % ex)
        token = token_de_git()
        if token:
            req = urllib.request.Request("https://api.github.com/" + ruta, headers={
                "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
                "User-Agent": "hq-actualizador"})
            try:
                with urllib.request.urlopen(req, timeout=30) as resp:
                    return json.loads(resp.read().decode("utf-8")).get("check_runs", [])
            except (urllib.error.URLError, OSError, ValueError) as ex:
                errores.append("api: %s" % ex)
        else:
            errores.append("sin credencial de GitHub en este PC")
        raise ErrorCI("; ".join(errores) or "GitHub no contestó")


def token_de_git():
    """La credencial de GitHub que ya guardó git en este PC (la misma con la que baja el código)."""
    try:
        r = subprocess.run(["git", "credential", "fill"], input="protocol=https\nhost=github.com\n\n",
                           capture_output=True, text=True, timeout=20,
                           env=dict(os.environ, GIT_TERMINAL_PROMPT="0", GCM_INTERACTIVE="never"))
    except (OSError, subprocess.TimeoutExpired):
        return None
    for linea in r.stdout.splitlines():
        if linea.startswith("password="):
            return linea.split("=", 1)[1].strip() or None
    return None


class CIFalso:
    """Solo para pruebas con un origen LOCAL: el estado de cada commit sale de un JSON {sha: verde|rojo|pendiente}."""

    def __init__(self, ruta):
        self.ruta = ruta

    def estado(self, sha):
        d = leer_json(self.ruta)
        for k, v in d.items():
            if sha.startswith(k):
                return v
        return "pendiente"


def ci_para(copia, cache=None):
    url = copia.url_origen()
    falso = os.environ.get(CI_FALSO_ENV)
    if falso and not slug_github(url) and ("://" not in url or url.startswith("file://")):
        return CIFalso(falso)
    return CIGitHub(slug_github(url), cache)


# ------------------------------------------------------------------ los bots
def leer_registro(repo_ruta):
    for r in (os.path.join(repo_ruta, REGISTRO), os.path.join(RAIZ, REGISTRO)):
        d = leer_json(r)
        if d.get("bots"):
            return d["bots"]
    return {}


def toca_al_bot(conf, cambiados):
    carpeta = conf["carpeta"].rstrip("/") + "/"
    return any(f.startswith(carpeta) or f.startswith("compartido/") or f == REGISTRO for f in cambiados)


class Proceso:
    """Un bot corriendo como hijo del vigilante, en la copia de ejecución."""

    def __init__(self, nombre, conf, base, repo_ruta, python):
        self.nombre, self.conf, self.python = nombre, conf, list(python)
        self.carpeta = os.path.join(repo_ruta, conf["carpeta"])
        self.archivo_latido = os.path.join(base, "estado", nombre + ".latido")
        self.archivo_info = os.path.join(base, "estado", nombre + ".json")
        self.proc = None
        self.inicio = 0.0
        self.proximo_arranque = 0.0
        self.fallos_seguidos = 0

    def arrancar(self):
        os.makedirs(os.path.dirname(self.archivo_latido), exist_ok=True)
        try:
            os.remove(self.archivo_latido)
        except OSError:
            pass
        env = sin_hq_env()
        env.update(HQ_LATIDO_ARCHIVO=self.archivo_latido, HQ_EJECUCION_ARCHIVO=self.archivo_info, PYTHONUNBUFFERED="1")
        kw = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP} if ES_WINDOWS else {"start_new_session": True}
        self.proc = subprocess.Popen(self.python + [self.conf["programa"]], cwd=self.carpeta, env=env,
                                     stdin=subprocess.DEVNULL, **kw)
        self.inicio = time.time()
        return self.proc.pid

    def vivo(self):
        return self.proc is not None and self.proc.poll() is None

    def codigo(self):
        return None if self.proc is None else self.proc.poll()

    def parar(self, espera=20):
        p, self.proc = self.proc, None
        if p is None or p.poll() is not None:
            return
        try:
            if ES_WINDOWS:
                subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True, timeout=30)
            else:
                os.killpg(p.pid, signal.SIGTERM)
            p.wait(timeout=espera)
        except (subprocess.TimeoutExpired, OSError):
            try:
                if not ES_WINDOWS:
                    os.killpg(p.pid, signal.SIGKILL)
                p.kill()
                p.wait(timeout=10)
            except (OSError, subprocess.TimeoutExpired):
                pass

    def latio_desde(self, t):
        try:
            return os.path.getmtime(self.archivo_latido) >= t - 1
        except OSError:
            return False


def esperar_salud(procesos, paso=1.0, log=decir):
    """¿Arrancaron bien? Cada bot debe seguir vivo y (si tiene latido) latir, y aguantar `estable_seg` más.
    Devuelve (True, "") o (False, motivo)."""
    sano_desde = {}
    pendientes = list(procesos)
    while pendientes:
        t = time.time()
        for p in list(pendientes):
            if not p.vivo():
                return False, "%s se cerró al arrancar (código %s)" % (p.nombre, p.codigo())
            if p.nombre not in sano_desde:
                if not p.conf.get("latido"):
                    sano_desde[p.nombre] = p.inicio
                elif p.latio_desde(p.inicio):
                    sano_desde[p.nombre] = t
                    log("💓 %s dio señal de vida." % p.nombre)
                elif t > p.inicio + float(p.conf.get("arranque_seg", 300)):
                    return False, "%s no dio señal de vida en %d s" % (p.nombre, int(p.conf.get("arranque_seg", 300)))
            if p.nombre in sano_desde and t >= sano_desde[p.nombre] + float(p.conf.get("estable_seg", 60)):
                pendientes.remove(p)
        if pendientes:
            time.sleep(paso)
    return True, ""


# ------------------------------------------------------------------ el vigilante
class Vigilante:
    def __init__(self, base, ci=None, paso=1.0):
        self.base = base
        self.copia = Copia(os.path.join(base, "repo"))
        self.ruta_estado = os.path.join(base, "estado.json")
        self.ruta_ajustes = os.path.join(base, "ajustes.json")
        self.estado = leer_json(self.ruta_estado)
        self.ajustes = leer_json(self.ruta_ajustes)
        self.log = Registro(base)
        self.paso = paso
        self.espera_reinicio = 10 * paso      # como Iniciar_Bot.bat: si un bot se cierra, se reabre
        self.espera_fallo = 20 * paso         # … y si se cae seguido, cada vez espera más (hasta 5 min)
        self._ci = ci
        self.procesos = {}
        self.ultimo_sync = {}
        self.parados_por_mi = set()
        if not self.copia.existe():
            raise Fallo("No existe la copia de ejecución en %s. Corre: python herramientas/actualizador.py instalar"
                        % self.copia.ruta)

    # --- datos
    @property
    def ci(self):
        if self._ci is None:
            self._ci = ci_para(self.copia, self.estado.setdefault("cache_ci", {}))
        return self._ci

    def guardar(self):
        cache = self.estado.get("cache_ci")
        if cache and len(cache) > 150:
            for k in sorted(cache, key=lambda k: cache[k].get("t", 0))[:-100]:
                cache.pop(k, None)
        escribir_json(self.ruta_estado, self.estado)

    def registro(self):
        return leer_registro(self.copia.ruta)

    def bots(self):
        reg = self.registro()
        res = []
        for b in self.ajustes.get("bots", []):
            if b in reg:
                res.append(b)
            else:
                self.log("⚠️  %s no está en %s: no lo arranco." % (b, REGISTRO))
        return res

    def proceso(self, b):
        if b not in self.procesos:
            py = (self.ajustes.get("python") or {}).get(b) or [sys.executable]
            self.procesos[b] = Proceso(b, self.registro()[b], self.base, self.copia.ruta, py)
        else:
            self.procesos[b].conf = self.registro().get(b, self.procesos[b].conf)
        return self.procesos[b]

    # --- arrancar / parar
    def arrancar(self, nombres):
        for b in nombres:
            p = self.proceso(b)
            if p.vivo():
                continue
            cerrar_copias_viejas(p.conf, self.base, self.log)
            self.compartir_carpetas(b)
            self.parados_por_mi.discard(b)
            try:
                pid = p.arrancar()
            except OSError as ex:
                p.proc = None
                p.proximo_arranque = time.time() + 60
                self.log("❌ No pude abrir %s: %s" % (b, ex))
                continue
            self.log("▶️  Arranco %s v%s (PID %s)" % (b, self.copia.version("HEAD", p.conf["carpeta"]), pid))

    def parar(self, nombres):
        for b in nombres:
            if b in self.procesos and self.procesos[b].vivo():
                self.log("⏹️  Paro %s" % b)
                self.parados_por_mi.add(b)
                self.procesos[b].parar()

    def parar_todos(self):
        self.parar(list(self.procesos))

    # --- lo que ve HQ
    def marcar(self, estado, detalle=""):
        self.estado["situacion"] = {"estado": estado, "detalle": detalle, "en": time.time()}
        self.guardar()
        self.escribir_info()

    def escribir_info(self):
        """Lo que cada bot cuenta en su latido a HQ (puente_hq.leer_ejecucion)."""
        try:
            actual = self.copia.actual()
            main = self.estado.get("main") or actual
            verde = self.estado.get("ultimo_verde") or actual
        except Fallo:
            return
        sit = self.estado.get("situacion") or {}
        for b in self.bots():
            carpeta = self.registro()[b]["carpeta"]
            v, vm, vv = self.copia.version(actual, carpeta), self.copia.version(main, carpeta), self.copia.version(verde, carpeta)
            est, det = sit.get("estado", "desconocido"), sit.get("detalle", "")
            if est not in ("sin_red", "error", "probando", "actualizando", "fallo") and v == vm:
                est, det = "al_dia", "Al día: corre la última versión publicada."
            if version_tupla(vv) < version_tupla(v):
                vv = v
            escribir_json(os.path.join(self.base, "estado", b + ".json"), {
                "modo": "automatico", "modulo": b, "commit": corto(actual), "version": v,
                "commit_main": corto(main), "version_main": vm, "version_disponible": vv,
                "estado": est, "detalle": det[:300], "revisado_en": ahora_iso(self.estado.get("revisado_en")),
                "actualizado_en": ahora_iso(self.estado["actualizado_en"]) if self.estado.get("actualizado_en") else None,
            })

    # --- el ciclo de actualización
    def ciclo(self):
        """Mira GitHub y, si hay una versión nueva aprobada, la prueba y la pone. Nunca lanza errores de red."""
        ahora = time.time()
        if ahora < self.estado.get("no_antes_de", 0):
            return
        try:
            self.copia.traer()
        except ErrorGit as ex:
            return self._sin_red("No pude mirar GitHub (¿sin internet?): %s" % ex)
        actual, main = self.copia.actual(), self.copia.main()
        self.estado.update(main=main, revisado_en=ahora)
        self.estado.pop("fallos_red", None)
        if actual == main:
            self.estado["ultimo_verde"] = actual
            return self.marcar("al_dia", "Al día.")
        if not self.copia.es_ancestro(actual, main):
            return self.marcar("error", "La versión que corre (%s) no está en la historia de main: no toco nada. "
                                        "Avisad a una IA (¿alguien reescribió main?)." % corto(actual))
        try:
            candidato, por_que = self.elegir(actual, main)
        except ErrorCI as ex:
            return self._sin_red("No pude preguntar a GitHub si pasó las pruebas: %s" % ex)
        if not candidato:
            return self.marcar(*por_que)
        self.estado["ultimo_verde"] = candidato
        self.actualizar(actual, candidato)

    def _sin_red(self, detalle):
        n = self.estado.get("fallos_red", 0) + 1
        self.estado["fallos_red"] = n
        self.estado["no_antes_de"] = time.time() + min(60 * n, 600)
        self.log("🌐 " + detalle)
        self.marcar("sin_red", detalle)

    def elegir(self, actual, main):
        """El commit más nuevo de main con las pruebas en verde que no falló aquí. Devuelve (sha, None)
        o (None, (estado, detalle)) explicando por qué no hay nada que poner todavía."""
        malos = self.estado.get("malos", {})
        intentos = self.estado.get("intentos", {})
        nuevos = self.copia.nuevos(actual, main)
        primero = None
        for sha in nuevos:
            if sha in malos:
                primero = primero or ("fallo", "La versión %s no funcionó en este PC (%s). Sigue la que estaba "
                                               "hasta que publiquen otra." % (corto(sha), malos[sha]))
                continue
            it = intentos.get(sha)
            if it and time.time() - it.get("ultimo", 0) < ESPERA_REINTENTO_SEG:
                primero = primero or ("fallo", "La versión %s falló en este PC (%s). La reintento a las %s."
                                      % (corto(sha), it.get("motivo", "?"),
                                         dt.datetime.fromtimestamp(it["ultimo"] + ESPERA_REINTENTO_SEG).strftime("%H:%M")))
                continue
            e = self.ci.estado(sha)
            if e == "verde":
                return sha, None
            if primero is None:
                primero = ("esperando_pruebas", "Hay una versión nueva (%s): GitHub todavía la está probando." % corto(sha)) \
                    if e == "pendiente" else \
                    ("pruebas_rojas", "La versión nueva (%s) no pasó las pruebas de GitHub: no se instala." % corto(sha))
        return None, primero or ("al_dia", "Al día.")

    def actualizar(self, actual, nuevo):
        cambiados = self.copia.cambiados(actual, nuevo)
        bots = self.bots()
        afectados = [b for b in bots if toca_al_bot(self.registro()[b], cambiados)]
        yo_cambio = any(f in YO_MISMO for f in cambiados)
        if not afectados and not yo_cambio:
            self.copia.poner(nuevo)
            self.estado.update(commit=nuevo, anterior=actual, actualizado_en=time.time())
            self.log("✅ main avanzó a %s sin cambios para mis bots (no los reinicio)." % corto(nuevo))
            return self.marcar("al_dia", "Al día.")
        a_reiniciar = bots if yo_cambio else afectados
        self.log("🆕 Versión nueva %s (cambia: %s). La pruebo en este PC antes de ponerla…"
                 % (corto(nuevo), ", ".join(afectados + (["actualizador"] if yo_cambio else []))))
        self.marcar("probando", "Probando la versión nueva (%s) en este PC antes de ponerla." % corto(nuevo))
        ok, incierto, motivo = self.probar(nuevo, actual, afectados, yo_cambio, cambiados)
        if not ok:
            return self.registrar_fallo(nuevo, actual, motivo, incierto)
        self.marcar("actualizando", "Poniendo la versión %s…" % corto(nuevo))
        self.parar(a_reiniciar)
        self.estado["en_prueba"] = {"commit": nuevo, "anterior": actual, "bots": a_reiniciar, "desde": time.time()}
        self.guardar()
        self.copia.poner(nuevo)
        if yo_cambio:
            self.log("🔁 El actualizador también cambió: me reinicio con el código nuevo.")
            raise Reinicio()
        self.verificar_prueba()

    def verificar_prueba(self):
        ep = self.estado.get("en_prueba")
        if not ep:
            return
        bots = [b for b in ep["bots"] if b in self.bots()]
        self.arrancar(bots)
        ok, motivo = esperar_salud([self.proceso(b) for b in bots], self.paso, self.log)
        if not ok:
            return self.volver_atras(ep, motivo)
        self.estado.pop("en_prueba", None)
        self.estado.get("intentos", {}).pop(ep["commit"], None)
        self.estado.update(commit=ep["commit"], anterior=ep["anterior"], actualizado_en=time.time(),
                           vigilancia={"commit": ep["commit"], "anterior": ep["anterior"], "bots": bots,
                                       "hasta": time.time() + VIGILANCIA_SEG, "caidas": 0})
        self.historial("ok", ep["commit"], "Actualizado de %s a %s" % (corto(ep["anterior"]), corto(ep["commit"])))
        self.log("✅ Actualizado a %s. Los bots laten bien." % corto(ep["commit"]))
        self.marcar("al_dia", "Actualizado solo a %s." % corto(ep["commit"]))

    def volver_atras(self, ep, motivo):
        self.log("⚠️  La versión %s falló: %s. Vuelvo a la anterior (%s)." % (corto(ep["commit"]), motivo, corto(ep["anterior"])))
        self.parar(ep["bots"])
        cambiados = self.copia.cambiados(ep["anterior"], ep["commit"])
        self.copia.poner(ep["anterior"], "vuelta atrás")
        self.estado.pop("en_prueba", None)
        self.estado.pop("vigilancia", None)
        self.estado.update(commit=ep["anterior"],
                           comprobando_anterior={"malo": ep["commit"], "motivo": motivo, "bots": ep["bots"]})
        self.guardar()
        if any(f in YO_MISMO for f in cambiados):
            raise Reinicio()
        self.comprobar_anterior()

    def comprobar_anterior(self):
        """Tras volver atrás: si la anterior sí arranca, la culpa era de la versión nueva. Si tampoco arranca,
        el problema es de este PC (internet, claves…) y la nueva no se da por mala."""
        ca = self.estado.get("comprobando_anterior")
        if not ca:
            return
        bots = [b for b in ca["bots"] if b in self.bots()]
        self.arrancar(bots)
        ok, motivo2 = esperar_salud([self.proceso(b) for b in bots], self.paso, self.log)
        self.estado.pop("comprobando_anterior", None)
        if ok:
            self.registrar_fallo(ca["malo"], self.copia.actual(), ca["motivo"], incierto=False)
        else:
            self.registrar_fallo(ca["malo"], self.copia.actual(), "%s; la versión anterior tampoco arrancó (%s): "
                                 "puede ser internet o una clave" % (ca["motivo"], motivo2), incierto=True)

    def registrar_fallo(self, sha, actual, motivo, incierto):
        if incierto:
            n = self.estado.get("fallos_inciertos", 0) + 1
            self.estado["fallos_inciertos"] = n
            self.estado["no_antes_de"] = time.time() + min(300 * 2 ** (n - 1), 1800)
            det = "No pude poner la versión %s: %s. Lo reintento en un rato; sigue la %s." % (corto(sha), motivo, corto(actual))
        else:
            self.estado.pop("fallos_inciertos", None)
            it = self.estado.setdefault("intentos", {}).setdefault(sha, {"n": 0})
            it.update(n=it["n"] + 1, ultimo=time.time(), motivo=motivo[:200])
            if it["n"] >= MAX_INTENTOS:
                self.estado.setdefault("malos", {})[sha] = motivo[:200]
                det = ("La versión %s no funciona en este PC (%s). Sigue la %s y no la reintento hasta que publiquen "
                       "otra versión." % (corto(sha), motivo, corto(actual)))
            else:
                det = "La versión %s falló en este PC (%s). Sigue la %s; la reintento en 30 min." % (corto(sha), motivo, corto(actual))
        self.historial("fallo", sha, det)
        self.log("❌ " + det)
        self.marcar("fallo", det)

    def historial(self, tipo, sha, texto):
        h = self.estado.setdefault("historial", [])
        h.append({"en": ahora_iso(), "tipo": tipo, "commit": corto(sha), "texto": texto[:300]})
        del h[:-30]

    # --- probar una versión antes de ponerla
    def probar(self, sha, actual, afectados, yo_cambio, cambiados):
        """Devuelve (ok, incierto, motivo). Prueba en ~/HQ_bots/prueba, una copia temporal de `sha`."""
        ruta = os.path.join(self.base, "prueba")
        self._quitar_prueba(ruta)
        try:
            self.copia.git("worktree", "add", "--detach", ruta, sha, timeout=300)
        except ErrorGit as ex:
            return False, True, "no pude preparar la copia de prueba: %s" % ex
        try:
            reg = leer_registro(ruta)
            for b in afectados:
                conf = reg.get(b) or self.registro().get(b)
                py = (self.ajustes.get("python") or {}).get(b) or [sys.executable]
                carpeta = os.path.join(ruta, conf["carpeta"])
                if conf["carpeta"] + "/requirements.txt" in cambiados and os.path.exists(os.path.join(carpeta, "requirements.txt")):
                    self.log("📦 Instalo las librerías nuevas de %s…" % b)
                    if not instalar_requisitos(py, os.path.join(carpeta, "requirements.txt")):
                        return False, True, "no pude instalar las librerías nuevas de %s" % b
                r = correr_tests(py, carpeta)
                if r:
                    return False, r[0], "%s: %s" % (b, r[1])
            if yo_cambio:
                r = correr_tests([sys.executable], os.path.join(ruta, "herramientas"))
                if r:
                    return False, r[0], "actualizador: %s" % r[1]
                a = subprocess.run([sys.executable, os.path.join(ruta, "herramientas", "actualizador.py"), "autoprueba"],
                                   capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120,
                                   env=sin_hq_env())
                if a.returncode != 0:
                    return False, False, "el actualizador nuevo no arranca: %s" % (a.stdout + a.stderr).strip()[-200:]
            return True, False, ""
        except subprocess.TimeoutExpired:
            return False, False, "las pruebas tardaron demasiado"
        finally:
            self._quitar_prueba(ruta)

    def _quitar_prueba(self, ruta):
        if os.path.exists(ruta):
            self.copia.git("worktree", "remove", "--force", ruta, check=False)
            shutil.rmtree(ruta, ignore_errors=True)
        self.copia.git("worktree", "prune", check=False)

    # --- vigilar los procesos
    def supervisar(self):
        """Reabre un bot que se cerró solo (como hacía Iniciar_Bot.bat). Si se cae seguido justo después de
        una actualización, vuelve a la versión anterior."""
        ahora = time.time()
        vig = self.estado.get("vigilancia")
        if vig and ahora > vig["hasta"]:
            self.estado.pop("vigilancia", None)
            self.guardar()
            vig = None
        for b in self.bots():
            p = self.proceso(b)
            if p.vivo() or b in self.parados_por_mi:
                continue
            if p.proc is not None:                     # se cerró solo
                codigo, duro = p.codigo(), ahora - p.inicio
                p.proc = None
                reciente_sync = ahora - self.ultimo_sync.get(b, 0) < 60
                self.log("💤 %s se cerró (código %s, tras %d s). Lo vuelvo a abrir." % (b, codigo, duro))
                p.fallos_seguidos = 0 if (duro > 300 or reciente_sync) else p.fallos_seguidos + 1
                p.proximo_arranque = ahora + (self.espera_reinicio if p.fallos_seguidos == 0 else
                                              min(self.espera_fallo * 2 ** (p.fallos_seguidos - 1), 300))
                if vig and b in vig["bots"] and not reciente_sync:
                    vig["caidas"] += 1
                    self.guardar()
                    if vig["caidas"] >= CAIDAS_PARA_VOLVER:
                        self.estado.pop("vigilancia", None)
                        return self.volver_atras(vig, "%s se cerró %d veces justo después de actualizar"
                                                 % (b, vig["caidas"]))
            if ahora >= p.proximo_arranque:
                self.arrancar([b])

    def compartir_carpetas(self, b):
        """Carpetas de estado que viven DENTRO de la carpeta del bot (p. ej. datos/ con el perfil de Chrome y la
        sesión de WhatsApp del lector): la copia de ejecución usa las de la carpeta de trabajo con un enlace,
        así no se pierde ninguna sesión ni se duplica nada."""
        trabajo = self.ajustes.get("carpeta_trabajo")
        conf = self.registro().get(b) or {}
        if not trabajo or not os.path.isdir(trabajo):
            return
        for nombre in conf.get("compartir", []):
            try:
                hecho = compartir_carpeta(os.path.join(trabajo, conf["carpeta"], nombre),
                                          os.path.join(self.copia.ruta, conf["carpeta"], nombre),
                                          os.path.join(self.base, "respaldos"), b)
                if hecho:
                    self.log("🔗 %s/%s: %s" % (b, nombre, hecho))
            except OSError as ex:
                self.log("⚠️  No pude compartir %s de %s: %s" % (nombre, b, ex))

    def quitar_enlaces(self):
        for b in self.ajustes.get("bots", []):
            conf = self.registro().get(b) or {}
            for nombre in conf.get("compartir", []):
                d = os.path.join(self.copia.ruta, conf["carpeta"], nombre)
                if es_enlace(d):
                    quitar_enlace(d)

    def sincronizar_config(self):
        """config.json vive en la carpeta de trabajo de cada uno (como siempre). Aquí se copia el más nuevo
        en los dos sentidos, guardando un respaldo del que se reemplaza."""
        trabajo = self.ajustes.get("carpeta_trabajo")
        if not trabajo or not os.path.isdir(trabajo):
            return
        for b in self.bots():
            conf = self.registro()[b]
            for nombre in conf.get("sincronizar", []):
                a = os.path.join(trabajo, conf["carpeta"], nombre)
                c = os.path.join(self.copia.ruta, conf["carpeta"], nombre)
                try:
                    hecho = sincronizar_archivo(a, c, os.path.join(self.base, "respaldos"), b)
                except OSError as ex:
                    self.log("⚠️  No pude sincronizar %s de %s: %s" % (nombre, b, ex))
                    continue
                if hecho:
                    self.ultimo_sync[b] = time.time()
                    self.log("🔄 %s de %s: %s" % (nombre, b, hecho))

    # --- arranque del vigilante
    def preparar(self):
        self._quitar_prueba(os.path.join(self.base, "prueba"))
        if self.copia.sucia():
            self.copia.poner(self.copia.actual(), "al arrancar")
            self.log("🧹 La copia de ejecución tenía cambios a mano: quedaron guardados en git stash.")
        self.estado["commit"] = self.copia.actual()
        self.guardar()

    def vigilar(self, intervalo=None):
        intervalo = intervalo or int(self.ajustes.get("intervalo_seg") or INTERVALO_SEG)
        self.log("🤖 Vigilante en marcha (%s). Copia: %s" % (", ".join(self.bots()) or "sin bots", self.copia.ruta))
        try:
            self.preparar()
            self.sincronizar_config()
            if self.estado.get("comprobando_anterior"):
                self.comprobar_anterior()
            elif self.estado.get("en_prueba"):
                self.verificar_prueba()
            ultimo_ciclo = ultimo_sync = ultimo_viejas = 0.0
            while True:
                ahora = time.time()
                self.supervisar()
                if ahora - ultimo_sync >= 30:
                    self.sincronizar_config()
                    ultimo_sync = ahora
                if ahora - ultimo_viejas >= 300:
                    for b in self.bots():
                        cerrar_copias_viejas(self.registro()[b], self.base, self.log)
                    ultimo_viejas = ahora
                if ahora - ultimo_ciclo >= intervalo:
                    ultimo_ciclo = ahora
                    try:
                        self.ciclo()
                    except Fallo as ex:
                        self.log("⚠️  " + str(ex))
                        self.marcar("error", str(ex))
                time.sleep(min(5, max(1, intervalo / 3)))
        finally:
            self.parar_todos()


def sincronizar_archivo(a, b, respaldos, etiqueta):
    """Copia el más nuevo de a/b sobre el otro (si son distintos). Devuelve qué hizo o None."""
    ea, eb = os.path.isfile(a), os.path.isfile(b)
    if not ea and not eb:
        return None
    if ea and eb:
        with open(a, "rb") as fa, open(b, "rb") as fb:
            if hashlib.sha256(fa.read()).digest() == hashlib.sha256(fb.read()).digest():
                return None
        origen, destino = (a, b) if os.path.getmtime(a) >= os.path.getmtime(b) else (b, a)
        os.makedirs(respaldos, exist_ok=True)
        shutil.copy2(destino, os.path.join(respaldos, "%s-%s-%s" % (
            etiqueta, dt.datetime.now().strftime("%Y%m%d-%H%M%S"), os.path.basename(destino))))
    else:
        origen, destino = (a, b) if ea else (b, a)
        if not os.path.isdir(os.path.dirname(destino)):
            return None
    shutil.copy2(origen, destino)
    return "copiado %s → %s" % ("carpeta de trabajo" if origen == a else "copia de ejecución",
                                "copia de ejecución" if origen == a else "carpeta de trabajo")


def es_enlace(d):
    if os.path.islink(d):
        return True
    if ES_WINDOWS and os.path.lexists(d):
        try:
            return bool(os.stat(d, follow_symlinks=False).st_file_attributes & 0x400)   # unión (junction)
        except (OSError, AttributeError):
            return False
    return False


def quitar_enlace(d):
    """Quita SOLO el enlace; la carpeta de verdad (en la carpeta de trabajo) no se toca."""
    if ES_WINDOWS and not os.path.islink(d):
        os.rmdir(d)
    else:
        os.unlink(d)


def compartir_carpeta(origen, destino, respaldos, etiqueta):
    origen, destino = os.path.normpath(origen), os.path.normpath(destino)   # mklink no acepta "/" en Windows
    if not os.path.isdir(os.path.dirname(destino)):
        return None
    os.makedirs(origen, exist_ok=True)
    if os.path.lexists(destino):
        try:
            if os.path.samefile(origen, destino):
                return None
        except OSError:
            pass
        if es_enlace(destino):
            quitar_enlace(destino)
        else:   # una carpeta de verdad (el bot corrió aquí antes): se guarda aparte, nunca se borra
            os.makedirs(respaldos, exist_ok=True)
            shutil.move(destino, os.path.join(respaldos, "%s-%s-%s" % (
                etiqueta, dt.datetime.now().strftime("%Y%m%d-%H%M%S"), os.path.basename(destino))))
    if ES_WINDOWS:
        r = subprocess.run(["cmd", "/c", "mklink", "/J", destino, origen], capture_output=True, text=True)
        if r.returncode != 0:
            raise OSError((r.stdout + r.stderr).strip())
    else:
        os.symlink(origen, destino, target_is_directory=True)
    return "usa la de la carpeta de trabajo (%s)" % origen


def instalar_requisitos(py, req):
    for extra in ([], ["--user"]):
        r = subprocess.run(py + ["-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", req] + extra,
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900)
        if r.returncode == 0:
            return True
    return False


def asegurar_pytest(py):
    """Las pruebas previas necesitan pytest en ese Python. Si falta, lo instala (una vez, al instalar)."""
    if list(py) == [sys.executable]:
        import importlib.util
        if importlib.util.find_spec("pytest"):
            return True
    try:
        if subprocess.run(py + ["-c", "import pytest"], capture_output=True, timeout=60).returncode == 0:
            return True
    except (OSError, subprocess.TimeoutExpired):
        return False
    for extra in ([], ["--user"]):
        r = subprocess.run(py + ["-m", "pip", "install", "--disable-pip-version-check", "-q", "pytest"] + extra,
                           capture_output=True, timeout=600)
        if r.returncode == 0:
            return True
    return False


def correr_tests(py, carpeta):
    """None si los tests pasan (o no hay). Si fallan: (incierto, motivo)."""
    if not os.path.isdir(os.path.join(carpeta, "tests")):
        return None
    r = subprocess.run(py + ["-m", "pytest", "-q", "-x", "-p", "no:cacheprovider", "tests"], cwd=carpeta,
                       capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900, env=sin_hq_env())
    if r.returncode in (0, 5):
        return None
    if "No module named pytest" in (r.stderr + r.stdout):
        return True, "falta pytest en %s (pip install pytest)" % " ".join(py)
    ultima = ([l for l in r.stdout.strip().splitlines() if l.strip()] or ["sin salida"])[-1]
    return False, "fallan sus tests en este PC (%s)" % ultima[:160]


# ------------------------------------------------------------------ otras copias del mismo bot
def cerrar_copias_viejas(conf, base, log=decir):
    """Un bot de Telegram abierto dos veces choca (misma sesión). Gana la copia de ejecución: se cierran
    las ventanas viejas (Iniciar_Bot.bat de una carpeta de trabajo) del mismo bot."""
    nombres = [n.lower() for n in conf.get("ventanas_viejas", [])]
    carpeta_bot = conf["carpeta"].rstrip("/").split("/")[-1].lower()
    base_l = os.path.abspath(base).lower()
    cerrados = []
    try:
        if ES_WINDOWS:
            if not nombres:
                return []
            ps = ("Get-CimInstance Win32_Process -Filter \"Name='cmd.exe'\" | "
                  "Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress")
            out = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True,
                                 timeout=60).stdout
            procs = json.loads(out or "[]")
            procs = [procs] if isinstance(procs, dict) else procs
            for p in procs:
                cl = (p.get("CommandLine") or "").lower()
                if carpeta_bot in cl and any(n in cl for n in nombres) and base_l not in cl:
                    subprocess.run(["taskkill", "/PID", str(p["ProcessId"]), "/T", "/F"], capture_output=True)
                    cerrados.append(p["ProcessId"])
        else:
            programa = conf.get("programa", "")
            out = subprocess.run(["ps", "-A", "-o", "pid=,args="], capture_output=True, text=True, timeout=30).stdout
            for linea in out.splitlines():
                partes = linea.strip().split(None, 1)
                if len(partes) < 2 or "python" not in partes[1].lower() or                         not any(os.path.basename(x) == programa for x in partes[1].split()):
                    continue
                pid = int(partes[0])
                cwd = carpeta_de_proceso(pid)
                if cwd and cwd.rstrip("/").endswith("/" + conf["carpeta"].rstrip("/")) and \
                        not os.path.abspath(cwd).lower().startswith(base_l):
                    os.kill(pid, signal.SIGTERM)
                    cerrados.append(pid)
    except (OSError, ValueError, subprocess.TimeoutExpired) as ex:
        log("⚠️  No pude revisar copias viejas de %s: %s" % (carpeta_bot, ex))
    for pid in cerrados:
        log("🧹 Cerré una copia vieja de %s (PID %s) para que no choque con la de ejecución." % (carpeta_bot, pid))
    return cerrados


def carpeta_de_proceso(pid):
    try:
        return os.readlink("/proc/%d/cwd" % pid)
    except OSError:
        pass
    try:
        out = subprocess.run(["lsof", "-a", "-p", str(pid), "-d", "cwd", "-Fn"], capture_output=True, text=True,
                             timeout=10).stdout
        for l in out.splitlines():
            if l.startswith("n"):
                return l[1:]
    except (OSError, subprocess.TimeoutExpired):
        pass
    return None


# ------------------------------------------------------------------ un solo vigilante por PC
def tomar_candado(base):
    """Un puerto local hace de candado: si otro vigilante está corriendo, no se puede tomar."""
    puerto = 41000 + int(hashlib.sha1(os.path.abspath(base).lower().encode()).hexdigest(), 16) % 2000
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    if ES_WINDOWS and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
        s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
    try:
        s.bind(("127.0.0.1", puerto))
        s.listen(1)
        return s
    except OSError:
        s.close()
        return None


# ------------------------------------------------------------------ instalar
LANZADOR = r'''# -*- coding: utf-8 -*-
# Lanzador del actualizador automático de HQ (lo creó: herramientas/actualizador.py instalar). No lo edites.
# Mantiene vivo al vigilante. Si el vigilante nuevo no consigue arrancar 3 veces seguidas, vuelve la copia
# a la versión anterior (así un actualizador roto nunca deja a los bots apagados).
import json, os, signal, subprocess, sys, time
BASE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(BASE, "repo")
ESTADO = os.path.join(BASE, "estado.json")
ESPERA = float(os.environ.get("HQ_LANZADOR_ESPERA", "10"))


def git(*a):
    return subprocess.run(["git", "-c", "user.name=actualizador", "-c", "user.email=actualizador@hq.local", *a],
                          cwd=REPO, capture_output=True, text=True)


def volver_atras():
    try:
        est = json.load(open(ESTADO, encoding="utf-8"))
    except (OSError, ValueError):
        est = {}
    ep = est.get("en_prueba") or {}
    anterior = ep.get("anterior") or est.get("anterior")
    actual = git("rev-parse", "HEAD").stdout.strip()
    if not anterior or anterior == actual:
        return
    git("stash", "push", "-m", "lanzador: antes de volver atras")
    if git("checkout", "--force", "--detach", anterior).returncode != 0:
        return
    est.setdefault("malos", {})[actual] = "el actualizador de esta versión no arrancaba"
    est.pop("en_prueba", None)
    est["commit"] = anterior
    with open(ESTADO + ".tmp", "w", encoding="utf-8") as f:
        json.dump(est, f, ensure_ascii=False, indent=2)
    os.replace(ESTADO + ".tmp", ESTADO)
    print("[lanzador] El actualizador nuevo no arrancaba: volví a %s" % anterior[:7], flush=True)


HIJO = []


def al_terminar(*_):
    for h in HIJO:
        if h.poll() is None:
            h.terminate()
            try:
                h.wait(60)
            except Exception:
                h.kill()
    sys.exit(0)


def main():
    if os.name != "nt":
        signal.signal(signal.SIGTERM, al_terminar)
    fallos = 0
    while True:
        t = time.time()
        try:
            h = subprocess.Popen([sys.executable, os.path.join(REPO, "herramientas", "actualizador.py"),
                                  "vigilar", "--base", BASE], env=dict(os.environ, HQ_LANZADOR_PID=str(os.getpid())))
            HIJO[:] = [h]
            rc = h.wait()
        except KeyboardInterrupt:
            return 0
        except OSError:
            rc = -1
        if rc == 3:
            fallos = 0
            continue
        if rc == 4:
            return 0
        fallos = fallos + 1 if time.time() - t < 120 else 1
        if fallos >= 3:
            volver_atras()
            fallos = 0
        time.sleep(min(ESPERA * 2 ** max(fallos - 1, 0), 300))


if __name__ == "__main__":
    sys.exit(main())
'''


def preparar_copia(base, url, commit=None, bots=(), carpeta_trabajo=None, python=None, ci=None, referencia=None, log=decir):
    """Crea (o reutiliza) ~/HQ_bots/repo y la deja en el último commit de main en verde (o en `commit`).
    Prueba esa versión antes de dar la instalación por buena. Lo usa `instalar` y las pruebas."""
    os.makedirs(base, exist_ok=True)
    copia = Copia(os.path.join(base, "repo"))
    if not copia.existe():
        log("📥 Creo la copia de ejecución en %s …" % copia.ruta)
        args = ["clone", "--quiet", "--no-checkout", "--single-branch", "--branch", "main"]
        if referencia and os.path.isdir(os.path.join(referencia, ".git")):
            args += ["--reference", referencia, "--dissociate"]
        Copia(base).git(*args, url, copia.ruta, timeout=900)
    copia.traer()
    main = copia.main()
    ci = ci or ci_para(copia)
    if commit:
        sha = copia.git("rev-parse", "--verify", commit + "^{commit}")
        if not copia.es_ancestro(sha, main):
            raise Fallo("%s no está en main: solo se instalan versiones publicadas." % corto(sha))
        if ci.estado(sha) != "verde":
            raise Fallo("%s no tiene las pruebas de GitHub en verde." % corto(sha))
    else:
        sha = None
        for s in copia.git("rev-list", "--first-parent", "--max-count=%d" % MAX_COMMITS_A_MIRAR, main).splitlines():
            if ci.estado(s) == "verde":
                sha = s
                break
        if not sha:
            raise Fallo("No encontré ninguna versión de main con las pruebas en verde.")
    ajustes = {"bots": list(bots), "carpeta_trabajo": carpeta_trabajo, "python": python or {},
               "intervalo_seg": INTERVALO_SEG}
    escribir_json(os.path.join(base, "ajustes.json"), ajustes)
    v = Vigilante(base, ci=ci)
    v.log = Registro(base)
    reg = leer_registro(copia.ruta) or leer_registro(RAIZ)
    log("🧪 Pruebo la versión %s en este PC (librerías + tests)…" % corto(sha))
    for py in [[sys.executable]] + [list(p) for p in (python or {}).values()]:
        asegurar_pytest(py)
    nuestros = [b for b in bots if b in reg]
    ok, _, motivo = v.probar(sha, sha, nuestros, False, [reg[b]["carpeta"] + "/requirements.txt" for b in nuestros])
    if not ok:
        raise Fallo("La versión %s no pasa las pruebas en este PC: %s" % (corto(sha), motivo))
    copia.poner(sha, "instalación")
    estado = leer_json(os.path.join(base, "estado.json"))
    estado.update(commit=sha, main=main, ultimo_verde=sha, revisado_en=time.time())
    estado.pop("en_prueba", None)
    estado.pop("comprobando_anterior", None)
    escribir_json(os.path.join(base, "estado.json"), estado)
    with open(os.path.join(base, "lanzador.py"), "w", encoding="utf-8") as f:
        f.write(LANZADOR)
    v.estado = estado
    v.sincronizar_config()
    for b in bots:
        v.compartir_carpetas(b)
    v.marcar("al_dia", "Instalado en %s." % corto(sha))
    return sha


def python_de_bot(conf, carpeta_trabajo):
    d = os.path.join(carpeta_trabajo, conf["carpeta"])
    for venv in (".venv", "venv"):
        exe = os.path.join(d, venv, "Scripts", "python.exe") if ES_WINDOWS else os.path.join(d, venv, "bin", "python")
        if os.path.isfile(exe):
            return [exe]
    txt = os.path.join(d, "python_cmd.txt")
    if os.path.isfile(txt):
        cmd = open(txt, encoding="utf-8", errors="ignore").read().split()
        try:
            r = subprocess.run(cmd + ["-c", "import sys; print(sys.executable)"], capture_output=True, text=True, timeout=30)
            if r.returncode == 0 and os.path.isfile(r.stdout.strip()):
                return [r.stdout.strip()]
        except OSError:
            pass
    return [sys.executable]


def carpeta_inicio_windows():
    return os.path.join(os.environ.get("APPDATA", ""), "Microsoft", "Windows", "Start Menu", "Programs", "Startup")


def crear_acceso_windows(lnk, destino, carpeta, minimizado=True):
    ps = ("$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%s'); $s.TargetPath='%s'; "
          "$s.WorkingDirectory='%s'; %s$s.Save()" % (lnk.replace("'", "''"), destino.replace("'", "''"),
                                                    carpeta.replace("'", "''"), "$s.WindowStyle=7; " if minimizado else ""))
    subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps], capture_output=True, timeout=60)


NOMBRE_ACCESO = "HQ bots (actualizacion automatica).lnk"
PLIST = os.path.join(os.path.expanduser("~"), "Library", "LaunchAgents", "com.hqbots.actualizador.plist")


def es_nuestro(pid, base):
    """¿El proceso `pid` es el lanzador/vigilante de `base`? (mira su línea de comando)."""
    try:
        if ES_WINDOWS:
            ps = "(Get-CimInstance Win32_Process -Filter \"ProcessId=%d\").CommandLine" % int(pid)
            cl = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True,
                                timeout=60).stdout
        elif os.path.exists("/proc/%d/cmdline" % int(pid)):
            with open("/proc/%d/cmdline" % int(pid), "rb") as f:
                cl = f.read().replace(b"\x00", b" ").decode("utf-8", "replace")
        else:
            cl = subprocess.run(["ps", "-o", "args=", "-p", str(int(pid))], capture_output=True, text=True,
                                timeout=20).stdout
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return False
    cl = (cl or "").lower().replace("\\", "/")
    return ("lanzador.py" in cl or "actualizador.py" in cl) and os.path.abspath(base).lower().replace("\\", "/") in cl


def parar_instalado(base):
    """Para el lanzador + vigilante + bots que estén corriendo desde `base`."""
    if sys.platform == "darwin" and os.path.exists(PLIST):
        subprocess.run(["launchctl", "unload", PLIST], capture_output=True)
    pids = leer_json(os.path.join(base, "pids.json"))
    pid = pids.get("lanzador") or pids.get("vigilante")
    # tras reiniciar el PC ese número puede ser de otro programa: solo se para si de verdad es el nuestro
    if not pid or not es_nuestro(pid, base):
        return
    if ES_WINDOWS:
        subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True)
    else:
        try:
            os.kill(int(pid), signal.SIGTERM)   # el lanzador avisa al vigilante, que cierra los bots
        except OSError:
            pass
    time.sleep(5)


def cmd_instalar(a):
    base = a.base
    reg = leer_registro(RAIZ)
    if a.bots:
        bots = [b.strip() for b in a.bots.split(",") if b.strip()]
        raros = [b for b in bots if b not in reg]
        if raros:
            raise Fallo("No conozco %s. Bots posibles: %s" % (", ".join(raros), ", ".join(reg)))
    else:
        bots = [b for b, c in reg.items() if c.get("auto", True)
                and os.path.isfile(os.path.join(RAIZ, c["carpeta"], "config.json"))]
        if not bots:
            raise Fallo("No encontré ningún bot configurado en este PC (sin config.json en bots/*). "
                        "Si aquí corre alguno, dilo así: --bots analista_apuestas")
    url = Copia(RAIZ).url_origen()
    if not url:
        raise Fallo("Esta carpeta no tiene remoto 'origin'.")
    print("🤖 Bots que correrán solos en este PC: %s" % ", ".join(bots))
    parar_instalado(base)
    python = {b: python_de_bot(reg[b], RAIZ) for b in bots}
    sha = preparar_copia(base, url, a.commit, bots, RAIZ, python, referencia=RAIZ)
    # las ventanas y accesos viejos (Iniciar_Bot.bat de la carpeta de trabajo) chocarían con la copia nueva
    for b in bots:
        cerrar_copias_viejas(reg[b], base)
    respaldos = os.path.join(base, "respaldos", "accesos")
    if ES_WINDOWS:
        movidos = []
        for b in bots:
            for nombre in reg[b].get("accesos_viejos", []):
                for carpeta in (carpeta_inicio_windows(), os.path.join(os.path.expanduser("~"), "Desktop")):
                    p = os.path.join(carpeta, nombre)
                    if os.path.exists(p):
                        os.makedirs(respaldos, exist_ok=True)
                        shutil.move(p, os.path.join(respaldos, os.path.basename(carpeta) + "-" + nombre))
                        movidos.append(p)
        bat = os.path.join(base, "Arrancar_bots.bat")
        with open(bat, "w", encoding="utf-8", newline="\r\n") as f:
            f.write('@echo off\nchcp 65001 >nul\ntitle HQ bots - se actualizan solos (no cerrar)\ncd /d "%%~dp0"\n'
                    '"%s" "%%~dp0lanzador.py"\n' % sys.executable)
        crear_acceso_windows(os.path.join(carpeta_inicio_windows(), NOMBRE_ACCESO), bat, base)
        crear_acceso_windows(os.path.join(os.path.expanduser("~"), "Desktop", "HQ bots.lnk"), bat, base, minimizado=False)
        for p in movidos:
            print("   · Acceso viejo guardado en %s: %s" % (respaldos, p))
        if not a.no_arrancar:
            os.startfile(bat)  # noqa: (solo Windows)
    elif sys.platform == "darwin":
        os.makedirs(os.path.dirname(PLIST), exist_ok=True)
        log_c = os.path.join(base, "consola.log")
        with open(PLIST, "w", encoding="utf-8") as f:
            f.write("""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.hqbots.actualizador</string>
  <key>ProgramArguments</key><array><string>%s</string><string>%s</string></array>
  <key>WorkingDirectory</key><string>%s</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>StandardOutPath</key><string>%s</string>
  <key>StandardErrorPath</key><string>%s</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
</dict></plist>
""" % (sys.executable, os.path.join(base, "lanzador.py"), base, log_c, log_c))
        if not a.no_arrancar:
            subprocess.run(["launchctl", "load", "-w", PLIST], capture_output=True)
    else:
        print("   (Linux) Arráncalo con:  %s %s" % (sys.executable, os.path.join(base, "lanzador.py")))
    print("\n✅ LISTO. Los bots (%s) corren desde %s en la versión %s\n"
          "   y se actualizan solos cuando alguien publica en main (con las pruebas en verde).\n"
          "   Tu carpeta de trabajo (%s) no se toca. Tu config.json se sigue editando ahí, como siempre."
          % (", ".join(bots), os.path.join(base, "repo"), corto(sha), RAIZ))


def cmd_desinstalar(a):
    base = a.base
    parar_instalado(base)
    try:
        Vigilante(base).quitar_enlaces()   # así borrar ~/HQ_bots nunca toca los datos de la carpeta de trabajo
    except Fallo:
        pass
    if ES_WINDOWS:
        for p in (os.path.join(carpeta_inicio_windows(), NOMBRE_ACCESO), os.path.join(os.path.expanduser("~"), "Desktop", "HQ bots.lnk")):
            if os.path.exists(p):
                os.remove(p)
        respaldos = os.path.join(base, "respaldos", "accesos")
        for n in (os.listdir(respaldos) if os.path.isdir(respaldos) else []):
            destino = carpeta_inicio_windows() if n.startswith("Startup-") else os.path.join(os.path.expanduser("~"), "Desktop")
            shutil.move(os.path.join(respaldos, n), os.path.join(destino, n.split("-", 1)[1]))
            print("   · Devuelvo el acceso %s" % n.split("-", 1)[1])
    elif sys.platform == "darwin" and os.path.exists(PLIST):
        os.remove(PLIST)
    print("✅ Desinstalado. La copia sigue en %s (puedes borrarla). Abre los bots a mano como antes." % base)


def cmd_estado(a, revisar=False):
    v = Vigilante(a.base)
    if revisar:
        v.copia.traer()
        actual, main = v.copia.actual(), v.copia.main()
        print("Corre: %s · main: %s" % (corto(actual), corto(main)))
        for sha in v.copia.nuevos(actual, main):
            print("   %s  %-10s %s" % (corto(sha), v.ci.estado(sha), v.copia.git("log", "-1", "--format=%s", sha)[:70]))
        cand, por_que = v.elegir(actual, main) if actual != main else (None, ("al_dia", "Al día."))
        print("→ " + ("Pondría %s" % corto(cand) if cand else "No cambiaría nada: %s" % por_que[1]))
        return
    est = v.estado
    print("Copia de ejecución: %s" % v.copia.ruta)
    for b in v.bots():
        info = leer_json(os.path.join(a.base, "estado", b + ".json"))
        print(" • %-18s v%-7s (%s)  última en main: v%s  →  %s" % (b, info.get("version"), info.get("commit"),
                                                                   info.get("version_main"), info.get("detalle")))
    for h in est.get("historial", [])[-5:]:
        print("   %s  %s" % (h["en"], h["texto"]))


def cmd_vigilar(a):
    candado = tomar_candado(a.base)
    if not candado:
        print("Ya hay un vigilante corriendo en este PC para %s." % a.base)
        return SALIDA_YA_HAY_OTRO
    escribir_json(os.path.join(a.base, "pids.json"), {"vigilante": os.getpid(),
                                                       "lanzador": int(os.environ.get("HQ_LANZADOR_PID") or 0) or None})
    if not ES_WINDOWS:
        def _terminar(*_):
            raise KeyboardInterrupt()
        signal.signal(signal.SIGTERM, _terminar)
    v = Vigilante(a.base)
    try:
        v.vigilar(a.intervalo)
    except Reinicio:
        return SALIDA_REINICIO
    except KeyboardInterrupt:
        return 0
    finally:
        candado.close()
    return 0


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default=base_por_defecto(), help="carpeta de la copia de ejecución (por defecto ~/HQ_bots)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    i = sub.add_parser("instalar")
    i.add_argument("--bots", help="qué bots corren en este PC, separados por coma (por defecto: los que tienen config.json)")
    i.add_argument("--commit", help="empezar en esta versión de main (para probar una actualización)")
    i.add_argument("--no-arrancar", action="store_true")
    sub.add_parser("desinstalar")
    sub.add_parser("estado")
    sub.add_parser("revisar")
    sub.add_parser("autoprueba")
    g = sub.add_parser("vigilar")
    g.add_argument("--base", dest="base_vigilar")
    g.add_argument("--intervalo", type=int)
    a = ap.parse_args()
    if getattr(a, "base_vigilar", None):
        a.base = a.base_vigilar
    try:
        if a.cmd == "instalar":
            cmd_instalar(a)
        elif a.cmd == "desinstalar":
            cmd_desinstalar(a)
        elif a.cmd == "estado":
            cmd_estado(a)
        elif a.cmd == "revisar":
            cmd_estado(a, revisar=True)
        elif a.cmd == "autoprueba":
            assert evaluar_checks([{"id": 1, "name": n, "status": "completed", "conclusion": "success"}
                                   for n in CHECKS_OBLIGATORIOS]) == "verde"
            assert leer_registro(RAIZ), "falta %s" % REGISTRO
            print("ok")
        else:
            return cmd_vigilar(a)
    except Fallo as ex:
        print("\n❌ " + str(ex))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
