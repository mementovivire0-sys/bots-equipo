# -*- coding: utf-8 -*-
"""
COORDINADOR DEL EQUIPO — para que 3 personas (y sus IAs) trabajen a la vez sin pisarse.
Los humanos no tienen que saber git: la IA usa estos 3 comandos.

    python herramientas/equipo.py empezar "qué voy a hacer"
        Relee lo último que publicaron los demás, te dice quién está trabajando en qué
        y te prepara un espacio de trabajo propio (rama).

    python herramientas/equipo.py estado
        Quién está trabajando en qué ahora mismo y si alguien está publicando.

    python herramientas/equipo.py publicar "qué cambió"
        Espera su turno (si otro está publicando, espera), relee lo nuevo de los demás,
        prueba todo y publica. Si algo falla, no publica y explica por qué.

El turno es un "candado" en GitHub (rama candado/publicando): solo uno publica a la vez.
"""
import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys
import time
import unicodedata

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CANDADO = "candado/publicando"
CANDADO_CADUCA_MIN = 10          # un turno abandonado se libera solo después de esto
PRUEBAS_OBLIGATORIAS = {"verificar", "secretos"}   # nombres de los checks del CI
ESPERA_MAX_MIN = 30             # cuánto espera su turno / al CI antes de rendirse


class Fallo(Exception):
    pass


def run(*cmd, check=True):
    r = subprocess.run(list(cmd), cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if check and r.returncode != 0:
        raise Fallo("%s\n%s" % (" ".join(cmd), (r.stderr or r.stdout).strip()[-1500:]))
    return r.stdout.strip() if check else r


def git(*a, check=True):
    return run("git", "-c", "core.quotepath=off", *a, check=check)


def gh(*a, check=True):
    return run("gh", *a, check=check)


def decir(msg=""):
    print(msg, flush=True)


# ---------------------------------------------------------------- datos básicos
_GH_OK = None


def gh_disponible():
    """En Claude "Remote" (nube) normalmente no hay gh: entonces se publica sin turno y la IA crea la publicación."""
    global _GH_OK
    if _GH_OK is None:
        try:
            r = subprocess.run(["gh", "auth", "status"], cwd=RAIZ, capture_output=True)
            _GH_OK = r.returncode == 0
        except OSError:
            _GH_OK = False
    return _GH_OK


def yo():
    if gh_disponible():
        try:
            return gh("api", "user", "--jq", ".login")
        except Fallo:
            pass
    correo = git("config", "user.email", check=False).stdout.strip()
    m = re.match(r"^\d+\+([^@]+)@users\.noreply\.github\.com$", correo)
    if m:
        return m.group(1)
    nombre = git("config", "user.name", check=False).stdout.strip().lower()
    for login, d in equipo().get("miembros", {}).items():
        if nombre and nombre in (login.lower(), str(d.get("nombre", "")).lower()):
            return login
    return slug(nombre or "remote")


def equipo():
    p = os.path.join(RAIZ, "herramientas", "equipo.json")
    try:
        return json.load(open(p, encoding="utf-8"))
    except (OSError, ValueError):
        return {"miembros": {}}


def nombre_de(login):
    return equipo().get("miembros", {}).get(login, {}).get("nombre", login)


def rama():
    return git("rev-parse", "--abbrev-ref", "HEAD")


def hay_cambios():
    return bool(git("status", "--porcelain"))


def slug(texto):
    t = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:40] or "cambio"


def python_con_pytest():
    for c in (sys.executable, "py -3.12", "python", "python3", "py"):
        parts = c.split()
        try:
            r = subprocess.run(parts + ["-c", "import pytest"], capture_output=True)
            if r.returncode == 0:
                return parts
        except OSError:
            continue
    raise Fallo("No encuentro un Python con pytest. Corre herramientas/instalar_dev.ps1")


def hace(ts):
    m = int((time.time() - ts) / 60)
    return "hace %d min" % m if m < 60 else ("hace %d h" % (m // 60) if m < 2880 else "hace %d días" % (m // 1440))


# ---------------------------------------------------------------- releer
def releer():
    """Trae lo último de main y cuenta qué publicaron los demás desde la última vez."""
    git("fetch", "origin", "--prune", "--quiet")
    marca = os.path.join(RAIZ, ".git", "equipo_ultimo_visto")
    antes = open(marca).read().strip() if os.path.exists(marca) else None
    ahora = git("rev-parse", "origin/main")
    if antes and antes != ahora and git("cat-file", "-t", antes, check=False).returncode == 0:
        log = git("log", "--format=%an|%ar|%s", "%s..origin/main" % antes)
        if log:
            decir("📥 Novedades publicadas desde la última vez:")
            for l in log.splitlines()[:15]:
                a, cuando, msg = l.split("|", 2)
                decir("   • %s (%s): %s" % (a, cuando, msg))
            decir("   → Si algo de esto toca tu tarea, lee cerebro/log.md antes de seguir.")
    elif not antes:
        decir("📥 Primera vez en esta PC: lee cerebro/index.md y las últimas entradas de cerebro/log.md.")
    else:
        decir("📥 Nada nuevo publicado desde la última vez.")
    open(marca, "w").write(ahora)


def ponerse_al_dia():
    """Pone tu trabajo encima de lo último publicado (sin perder nada)."""
    if rama() == "main":
        guardado = hay_cambios()
        if guardado:
            git("stash", "push", "-u", "-m", "equipo: cambios en main")
        git("merge", "--ff-only", "origin/main")
        if guardado:
            git("stash", "pop")
        return
    guardado = hay_cambios()
    if guardado:
        git("stash", "push", "-u", "-m", "equipo: antes de ponerme al día")
    r = git("rebase", "origin/main", check=False)
    if r.returncode != 0:
        choques = git("diff", "--name-only", "--diff-filter=U")
        git("rebase", "--abort", check=False)
        if guardado:
            git("stash", "pop", check=False)
        raise Fallo("CHOQUE: tu trabajo y lo que publicó otro tocan las mismas líneas en:\n   %s\n"
                    "IA: corre `git rebase origin/main`, junta los dos cambios a mano en esos archivos "
                    "(respeta lo del otro), `git add` + `git rebase --continue`, y vuelve a publicar.\n"
                    "Si no estás seguro de cómo juntarlos, pregúntale al humano." % choques.replace("\n", "\n   "))
    if guardado:
        r = git("stash", "pop", check=False)
        if r.returncode != 0:
            raise Fallo("Tus cambios sin guardar chocan con lo nuevo. Quedaron en `git stash`. IA: resuélvelo con cuidado.")


# ---------------------------------------------------------------- quién trabaja en qué
def trabajos_activos():
    res = []
    mio = rama()
    for ref in git("for-each-ref", "--format=%(refname:short)|%(committerdate:unix)|%(authorname)",
                   "refs/remotes/origin").splitlines():
        nombre, ts, autor = ref.split("|", 2)
        r = nombre[len("origin/"):]
        if r in ("main", "HEAD") or r.startswith("candado/") or nombre == "origin":
            continue
        archivos = git("diff", "--name-only", "origin/main...%s" % nombre, check=False)
        archivos = archivos.stdout.splitlines() if archivos.returncode == 0 else []
        if not archivos:
            continue
        areas = sorted({area_de(f) for f in archivos})
        res.append({"rama": r, "quien": r.split("/")[0], "autor": autor, "ts": int(ts),
                    "areas": areas, "mia": r == mio})
    return res


def area_de(f):
    p = f.split("/")
    if p[0] == "bots" and len(p) > 1:
        return "bots/" + p[1]
    return p[0]


def mis_areas():
    fs = set(git("diff", "--name-only", "origin/main").splitlines())
    fs |= set(git("ls-files", "--others", "--exclude-standard").splitlines())
    return {area_de(f) for f in fs}


def quien_tiene_el_candado():
    r = git("ls-remote", "origin", "refs/heads/" + CANDADO)
    if not r:
        return None
    sha = r.split()[0]
    git("fetch", "--quiet", "origin", "+refs/heads/%s:refs/remotes/origin/%s" % (CANDADO, CANDADO), check=False)
    info = git("log", "-1", "--format=%s|%ct", sha, check=False)
    if info.returncode != 0:
        return {"sha": sha, "quien": "?", "ts": time.time()}
    msg, ts = info.stdout.strip().split("|", 1)
    return {"sha": sha, "quien": msg.replace("candado: ", "").split(" ")[0], "ts": int(ts)}


def estado(mostrar_candado=True):
    activos = trabajos_activos()
    if not activos:
        decir("👥 Nadie más tiene trabajo sin publicar ahora mismo.")
    else:
        decir("👥 Trabajo en curso (sin publicar todavía):")
        for t in sorted(activos, key=lambda x: -x["ts"]):
            decir("   %s %s → %s (%s)" % ("🟢" if t["mia"] else "🔵", nombre_de(t["quien"]),
                                         ", ".join(t["areas"]), hace(t["ts"])))
    mias = mis_areas() - {"cerebro"}
    for t in activos:
        if not t["mia"] and mias & (set(t["areas"]) - {"cerebro"}):
            decir("⚠️  %s también está tocando %s. Avísale o espera a que publique."
                  % (nombre_de(t["quien"]), ", ".join(sorted(mias & set(t["areas"])))))
    if mostrar_candado:
        c = quien_tiene_el_candado()
        decir("🔒 Publicando ahora: %s (%s)" % (nombre_de(c["quien"]), hace(c["ts"])) if c else "🔓 Nadie está publicando.")


# ---------------------------------------------------------------- turno (candado)
def tomar_turno(login):
    inicio = time.time()
    avisado = False
    while True:
        base = git("rev-parse", "origin/main")
        commit = git("commit-tree", base + "^{tree}", "-p", base,
                     "-m", "candado: %s %s" % (login, dt.datetime.now().isoformat(timespec="seconds")))
        r = git("push", "origin", "%s:refs/heads/%s" % (commit, CANDADO), check=False)
        if r.returncode == 0:
            decir("🔒 Es mi turno de publicar.")
            return commit
        err = (r.stderr + r.stdout).lower()
        if not any(x in err for x in ("rejected", "fetch first", "non-fast-forward", "already exists")):
            decir("⚠️  No pude tomar el turno (%s). Sigo sin turno: GitHub igual solo deja entrar lo probado "
                  "sobre la última versión." % (r.stderr.strip().splitlines() or ["sin permiso"])[-1][:120])
            return None
        c = quien_tiene_el_candado()
        if c and c["quien"] == login:
            git("push", "origin", "--delete", CANDADO, check=False)   # candado viejo mío
            continue
        if c and time.time() - c["ts"] > CANDADO_CADUCA_MIN * 60:
            decir("⏰ El turno de %s lleva más de %d min: lo libero." % (nombre_de(c["quien"]), CANDADO_CADUCA_MIN))
            git("push", "origin", "--delete", CANDADO, check=False)
            continue
        if time.time() - inicio > ESPERA_MAX_MIN * 60:
            raise Fallo("Llevo %d min esperando turno. Prueba más tarde." % ESPERA_MAX_MIN)
        if not avisado:
            decir("⏳ %s está publicando. Espero mi turno…" % nombre_de(c["quien"] if c else "otro"))
            avisado = True
        time.sleep(15)
        git("fetch", "origin", "--quiet")


def soltar_turno(commit):
    if not commit:
        return
    actual = git("ls-remote", "origin", "refs/heads/" + CANDADO)
    if not actual or actual.split()[0] != commit:
        return
    git("push", "origin", "--delete", CANDADO, check=False)
    if git("ls-remote", "origin", "refs/heads/" + CANDADO) and gh_disponible():
        gh("api", "-X", "DELETE", "repos/{owner}/{repo}/git/refs/heads/" + CANDADO, check=False)
    if git("ls-remote", "origin", "refs/heads/" + CANDADO):
        decir("⚠️  No pude soltar el turno; se libera solo en %d min." % CANDADO_CADUCA_MIN)
    else:
        decir("🔓 Turno liberado.")


# ---------------------------------------------------------------- comandos
def cmd_empezar(tema):
    login = yo()
    releer()
    if rama() != "main":
        decir("📌 Sigues en tu trabajo sin publicar: %s. Lo pongo al día con lo nuevo." % rama())
        ponerse_al_dia()
    else:
        ponerse_al_dia()
        nueva = "%s/%s" % (login, slug(tema or "trabajo"))
        if git("rev-parse", "--verify", "--quiet", nueva, check=False).returncode == 0:
            nueva += "-" + dt.datetime.now().strftime("%H%M")
        git("switch", "-c", nueva)
        decir("📌 Espacio de trabajo listo: %s" % nueva)
    estado()
    decir("\n✅ Listo para trabajar. Al terminar:  python herramientas/equipo.py publicar \"qué cambió\"")


def esperar_publicacion(numero):
    inicio = time.time()
    ultimo = ""
    while time.time() - inicio < ESPERA_MAX_MIN * 60:
        pr = json.loads(gh("pr", "view", str(numero), "--json", "state,mergeStateStatus,statusCheckRollup,url"))
        if pr["state"] == "MERGED":
            return pr
        if pr["state"] == "CLOSED":
            raise Fallo("La publicación se cerró sin unirse: %s" % pr["url"])
        malos = [c.get("name") for c in pr.get("statusCheckRollup") or []
                 if (c.get("conclusion") or "").upper() in ("FAILURE", "CANCELLED", "TIMED_OUT")]
        if malos:
            raise Fallo("Las pruebas en GitHub fallaron (%s). Mira el detalle: %s\n"
                        "IA: corre `gh pr checks %s` y `gh run view --log-failed`, arregla y vuelve a publicar."
                        % (", ".join(malos), pr["url"], numero))
        # El repo es privado en cuenta gratis: GitHub NO protege main, así que la regla la cumple este script.
        # Solo se une cuando 'verificar' y 'secretos' pasaron y la rama está al día con main.
        listos = {c.get("name") for c in pr.get("statusCheckRollup") or []
                  if (c.get("conclusion") or "").upper() == "SUCCESS"}
        git("fetch", "origin", "--quiet")
        cabeza = gh("pr", "view", str(numero), "--json", "headRefOid", "--jq", ".headRefOid")
        al_dia = git("merge-base", "--is-ancestor", "origin/main", cabeza, check=False).returncode == 0
        if not al_dia:
            gh("pr", "update-branch", str(numero), "--rebase", check=False)
        elif PRUEBAS_OBLIGATORIAS <= listos:
            gh("pr", "merge", str(numero), "--squash", "--delete-branch", check=False)
        estado_txt = pr["mergeStateStatus"]
        if estado_txt != ultimo:
            decir("   … GitHub probando todo (%s)" % estado_txt.lower())
            ultimo = estado_txt
        time.sleep(15)
    raise Fallo("GitHub tarda demasiado. La publicación sigue en marcha: gh pr view %s" % numero)


def cmd_publicar(mensaje):
    if not mensaje:
        raise Fallo('Falta decir qué cambió:  python herramientas/equipo.py publicar "qué cambió"')
    login = yo()
    git("fetch", "origin", "--prune", "--quiet")
    if rama() == "main":
        if not hay_cambios():
            raise Fallo("No hay nada que publicar.")
        git("switch", "-c", "%s/%s" % (login, slug(mensaje)))
    if hay_cambios():
        git("add", "-A")
        r = git("commit", "-m", mensaje, check=False)
        if r.returncode != 0:
            raise Fallo("No pude guardar el cambio (el verificador encontró problemas):\n" + (r.stdout + r.stderr)[-2500:])
    if not git("log", "--oneline", "origin/main..HEAD"):
        raise Fallo("No hay nada nuevo que publicar.")

    sin_gh = not gh_disponible()
    if sin_gh:
        decir("☁️  Modo sin GitHub CLI (por ejemplo Claude \"Remote\"): publico sin turno; "
              "GitHub igual solo deja entrar lo que pasa las pruebas sobre la última versión.")
    turno = None if sin_gh else tomar_turno(login)
    try:
        git("fetch", "origin", "--quiet")
        decir("📥 Releo lo último publicado y pongo mi trabajo encima…")
        ponerse_al_dia()
        decir("🧪 Probando todo (candados, secretos, versión, tests)…")
        r = subprocess.run(python_con_pytest() + ["herramientas/verificar.py", "--base", "origin/main", "--autor", login],
                           cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0:
            raise Fallo("No publico: el verificador encontró problemas.\n" + r.stdout[-3000:])
        git("push", "--force-with-lease", "-u", "origin", "HEAD")
        if sin_gh:
            decir("\n📤 ENVIADO a GitHub en la rama: %s\n"
                  "IA: falta crear la publicación (pull request) con tu herramienta de GitHub:\n"
                  "   - repo: mementovivire0-sys/bots-equipo · base: main · rama: %s\n"
                  "   - título: %s\n"
                  "   - cuando los checks 'verificar' y 'secretos' estén en verde, únela con squash.\n"
                  "   - si GitHub dice que la rama está desactualizada, vuelve a correr publicar.\n"
                  "   Si no tienes herramienta de GitHub: dile al humano que abra\n"
                  "   https://github.com/mementovivire0-sys/bots-equipo/compare/main...%s y pulse 'Create pull request'."
                  % (rama(), rama(), mensaje, rama()))
            return
        existe = gh("pr", "list", "--head", rama(), "--state", "open", "--json", "number", "--jq", ".[0].number")
        if not existe:
            cuerpo = ("Publicado con `herramientas/equipo.py` por %s.\n\n%s\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)"
                      % (nombre_de(login), git("log", "--format=- %s", "origin/main..HEAD")))
            gh("pr", "create", "--base", "main", "--title", mensaje, "--body", cuerpo)
            existe = gh("pr", "list", "--head", rama(), "--state", "open", "--json", "number", "--jq", ".[0].number")
        gh("pr", "merge", existe, "--auto", "--squash", "--delete-branch", check=False)
        decir("🚀 Enviado. GitHub lo prueba en limpio y lo publica solo…")
        pr = esperar_publicacion(existe)
    finally:
        soltar_turno(turno)
    mi_rama = rama()
    git("switch", "main")
    git("merge", "--ff-only", "origin/main", check=False)
    git("pull", "--ff-only", "--quiet", check=False)
    git("branch", "-D", mi_rama, check=False)
    open(os.path.join(RAIZ, ".git", "equipo_ultimo_visto"), "w").write(git("rev-parse", "HEAD"))
    decir("✅ PUBLICADO: %s\n   Los demás lo verán la próxima vez que empiecen o publiquen." % pr["url"])


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("empezar"); e.add_argument("tema", nargs="?", default="")
    sub.add_parser("estado")
    p = sub.add_parser("publicar"); p.add_argument("mensaje", nargs="?", default="")
    a = ap.parse_args()
    try:
        if a.cmd == "empezar":
            cmd_empezar(a.tema)
        elif a.cmd == "estado":
            git("fetch", "origin", "--prune", "--quiet")
            estado()
        else:
            cmd_publicar(a.mensaje)
    except Fallo as ex:
        decir("\n❌ " + str(ex))
        sys.exit(1)


if __name__ == "__main__":
    main()
