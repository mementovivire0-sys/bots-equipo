# -*- coding: utf-8 -*-
"""
VERIFICADOR DEL PROYECTO  —  se corre antes de cada PR y en el CI.

    python herramientas/verificar.py            # todo (incluye tests)
    python herramientas/verificar.py --rapido   # sin tests (lo usa el hook de commit)
    python herramientas/verificar.py --base origin/main   # compara contra main (lo usa el CI)

Revisa:
  1. Candados: lo protegido en cada CANDADOS.json sigue existiendo.
  2. Secretos: ningún archivo del repo tiene tokens o claves.
  3. Versionado: si cambió un módulo, cambió su VERSION (hacia arriba), su CHANGELOG.md y cerebro/log.md.
  4. Log: las entradas de cerebro/log.md tienen el formato acordado.
  5. Tests: pytest de cada módulo.
Solo usa la librería estándar (y pytest para el paso 5).
"""
import argparse
import json
import os
import re
import subprocess
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ERRORES = []

PATRONES_SECRETOS = {
    "token de bot de Telegram": r"\b\d{8,10}:AA[A-Za-z0-9_-]{30,}\b",
    "clave de Google/Gemini": r"\bAIza[0-9A-Za-z_-]{35}\b",
    "clave de Anthropic/OpenRouter/OpenAI": r"\bsk-(?:ant|or|proj)-[A-Za-z0-9_-]{20,}",
    "token de GitHub": r"\bgh[pousr]_[A-Za-z0-9]{36}\b",
    "api_hash de Telegram": r"api_hash\s*[=:]\s*['\"][0-9a-f]{32}['\"]",
    "ID de chat privado": r"(?<![\w.])-100\d{10}\b",
}
EXT_TEXTO = (".py", ".md", ".json", ".txt", ".bat", ".ps1", ".yml", ".yaml", ".toml", ".cfg",
             ".ini", ".js", ".ts", ".tsx", ".html", ".css", ".env", ".example", "")
LOG_CABECERA = re.compile(r"^## \[\d{4}-\d{2}-\d{2}\] [^|]+ \| [^|]+ \| "
                          r"(cambio|arreglo|decisión|decision|idea|pregunta|reglas|revisión) \| .+$")


def fallo(msg):
    ERRORES.append(msg)
    print("  ✗ " + msg)


def ok(msg):
    print("  ✓ " + msg)


def git(*args):
    r = subprocess.run(["git", *args], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8")
    return r.stdout if r.returncode == 0 else None


def modulos():
    """Un módulo es toda carpeta con CANDADOS.json (bots/*, dashboard, compartido)."""
    res = []
    for base, dirs, files in os.walk(RAIZ):
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in ("cerebro", "__pycache__", "node_modules", "venv")]
        if "CANDADOS.json" in files:
            res.append(os.path.relpath(base, RAIZ).replace("\\", "/"))
    return sorted(res)


# 1 ------------------------------------------------------------------
def revisar_candados(mod):
    ruta = os.path.join(RAIZ, mod, "CANDADOS.json")
    try:
        c = json.load(open(ruta, encoding="utf-8"))
    except ValueError as ex:
        return fallo(f"{mod}/CANDADOS.json no es JSON válido: {ex}")
    n = 0
    for archivo in c.get("archivos_obligatorios", []):
        if not os.path.exists(os.path.join(RAIZ, mod, archivo)):
            fallo(f"{mod}: falta el archivo obligatorio {archivo}")
        n += 1
    for archivo, nombres in c.get("protegidos", {}).items():
        p = os.path.join(RAIZ, mod, archivo)
        if not os.path.exists(p):
            fallo(f"{mod}: falta {archivo} (tiene candado)")
            continue
        txt = open(p, encoding="utf-8", errors="ignore").read()
        for nombre in nombres:
            if not re.search(rf"^\s*(async\s+def|def|class)\s+{re.escape(nombre)}\b", txt, re.M):
                fallo(f"{mod}/{archivo}: desapareció '{nombre}' (tiene candado; ver AVISOS.md)")
            n += 1
    cfg = c.get("config_archivo")
    if cfg:
        p = os.path.join(RAIZ, mod, cfg)
        txt = open(p, encoding="utf-8", errors="ignore").read() if os.path.exists(p) else ""
        for clave in c.get("config_claves", []):
            if f'"{clave}"' not in txt:
                fallo(f"{mod}/{cfg}: desapareció la clave de config '{clave}'")
            n += 1
    ok(f"{mod}: {n} candados revisados")


# 2 ------------------------------------------------------------------
def revisar_secretos():
    listado = git("ls-files", "--cached", "--others", "--exclude-standard")
    archivos = listado.split("\n") if listado else []
    n = 0
    for rel in filter(None, archivos):
        if rel.startswith("herramientas/verificar.py"):
            continue
        ext = os.path.splitext(rel)[1].lower()
        if ext in (".zip", ".rar", ".7z", ".tar", ".gz"):
            fallo(f"{rel}: no se suben comprimidos (pueden llevar claves dentro). Descomprime y sube el código sin config.json")
            continue
        if ext not in EXT_TEXTO:
            continue
        p = os.path.join(RAIZ, rel)
        if not os.path.isfile(p) or os.path.getsize(p) > 2_000_000:
            continue
        txt = open(p, encoding="utf-8", errors="ignore").read()
        n += 1
        for nombre, pat in PATRONES_SECRETOS.items():
            m = re.search(pat, txt)
            if m:
                linea = txt[:m.start()].count("\n") + 1
                fallo(f"posible {nombre} en {rel}:{linea} — quítalo y REGENERA la clave")
        if os.path.basename(rel) in ("config.json", ".env") or rel.endswith(".session"):
            fallo(f"{rel} no debe estar en el repo (va en .gitignore)")
    ok(f"secretos: {n} archivos escaneados")


# 3 ------------------------------------------------------------------
def version_tupla(v):
    try:
        return tuple(int(x) for x in v.strip().split("."))
    except (ValueError, AttributeError):
        return None


def revisar_versionado(base):
    if git("rev-parse", "--verify", base) is None:
        print(f"  · versionado: no encuentro '{base}', lo salto (normal en el primer commit)")
        return
    cambios = git("diff", "--name-only", f"{base}...HEAD") or ""
    cambios += git("diff", "--name-only", "HEAD") or ""
    cambios += git("ls-files", "--others", "--exclude-standard") or ""
    cambiados = set(filter(None, cambios.split("\n")))
    if not cambiados:
        return ok("versionado: sin cambios respecto a " + base)
    toco_modulo = False
    for mod in modulos():
        propios = {f for f in cambiados if f.startswith(mod + "/")}
        if not propios:
            continue
        toco_modulo = True
        if f"{mod}/CHANGELOG.md" not in propios:
            fallo(f"{mod}: cambiaste código pero no escribiste en {mod}/CHANGELOG.md")
        if f"{mod}/VERSION" not in propios:
            fallo(f"{mod}: cambiaste código pero no subiste {mod}/VERSION")
        else:
            antes = version_tupla(git("show", f"{base}:{mod}/VERSION") or "")
            ahora = version_tupla(open(os.path.join(RAIZ, mod, "VERSION"), encoding="utf-8").read())
            if ahora is None:
                fallo(f"{mod}/VERSION debe ser tipo 1.2.3")
            elif antes and ahora <= antes:
                fallo(f"{mod}/VERSION debe subir (antes {'.'.join(map(str, antes))})")
            else:
                revisar_nota_version(mod, ".".join(map(str, ahora)))
    if toco_modulo and "cerebro/log.md" not in cambiados:
        fallo("cambiaste un módulo pero no añadiste la entrada en cerebro/log.md")
    if "cerebro/log.md" in cambiados:
        viejo = git("show", f"{base}:cerebro/log.md") or ""
        nuevo = open(os.path.join(RAIZ, "cerebro", "log.md"), encoding="utf-8").read()
        if viejo and not nuevo.replace("\r\n", "\n").startswith(viejo.replace("\r\n", "\n").rstrip("\n")):
            fallo("cerebro/log.md solo se añade al final: no borres ni edites entradas viejas")


NOTA_VERSION = re.compile(r"^## (\d+\.\d+\.\d+) · (\d{4}-\d{2}-\d{2}) · (\S.*)$")


def revisar_nota_version(mod, version):
    """La entrada de arriba del CHANGELOG debe ser la versión nueva y decir quién la hizo."""
    p = os.path.join(RAIZ, mod, "CHANGELOG.md")
    primera = next((l.strip() for l in open(p, encoding="utf-8") if l.startswith("## ")), "")
    m = NOTA_VERSION.match(primera)
    if not m:
        return fallo(f"{mod}/CHANGELOG.md: la nota de arriba debe ser '## {version} · AAAA-MM-DD · <quién>' (está: {primera[:60]!r})")
    if m.group(1) != version:
        return fallo(f"{mod}/CHANGELOG.md: la nota de arriba es la {m.group(1)} pero VERSION dice {version}")
    ok(f"{mod}: versión {version} hecha por {m.group(3)}")


# 2b -----------------------------------------------------------------
def revisar_compila():
    """Todo .py del repo tiene que compilar (sin errores de sintaxis)."""
    listado = git("ls-files", "--cached", "--others", "--exclude-standard", "*.py") or ""
    n = 0
    for rel in filter(None, listado.split("\n")):
        p = os.path.join(RAIZ, rel)
        if not os.path.isfile(p):
            continue
        try:
            compile(open(p, "rb").read(), rel, "exec")
            n += 1
        except (SyntaxError, ValueError) as ex:
            fallo(f"no compila {rel}: {ex}")
    ok(f"compila: {n} archivos .py sin errores")


# 3b -----------------------------------------------------------------
def revisar_territorio(base, autor):
    """Cada quien toca solo sus carpetas (herramientas/equipo.json). cerebro/ es de todos."""
    if not autor or git("rev-parse", "--verify", base) is None:
        return print("  · territorio: sin autor, lo salto")
    try:
        eq = json.load(open(os.path.join(RAIZ, "herramientas", "equipo.json"), encoding="utf-8"))
    except (OSError, ValueError):
        return fallo("herramientas/equipo.json falta o no es JSON válido")
    libres = eq.get("libres_para_todos", [])
    mio = eq.get("miembros", {}).get(autor, {}).get("territorios", [])
    if "*" in mio:
        return ok(f"territorio: {autor} puede tocar todo")
    fuera = []
    for f in filter(None, (git("diff", "--name-only", f"{base}...HEAD") or "").split("\n")):
        if not any(f == x or f.startswith(x.rstrip("/") + "/") for x in mio + libres):
            fuera.append(f)
    if fuera:
        fallo(f"{autor} tocó archivos fuera de su territorio: {', '.join(fuera[:8])}. "
              "Pide ese cambio a su dueño (cerebro/ideas.md) o que te asignen esa carpeta en herramientas/equipo.json.")
    else:
        ok(f"territorio: {autor} solo tocó lo suyo")


# 4 ------------------------------------------------------------------
def revisar_log():
    p = os.path.join(RAIZ, "cerebro", "log.md")
    if not os.path.exists(p):
        return fallo("falta cerebro/log.md")
    malas = [l for l in open(p, encoding="utf-8").read().splitlines()
             if l.startswith("## [") and not LOG_CABECERA.match(l)]
    for l in malas:
        fallo("cabecera de log con formato raro: " + l[:90])
    if not malas:
        ok("cerebro/log.md con formato correcto")


# 5 ------------------------------------------------------------------
def correr_tests(mod):
    if not os.path.isdir(os.path.join(RAIZ, mod, "tests")):
        return print(f"  · {mod}: sin carpeta tests/ todavía")
    r = subprocess.run([sys.executable, "-m", "pytest", "-q", "tests"], cwd=os.path.join(RAIZ, mod),
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if "No module named pytest" in r.stderr:
        return fallo(f"{mod}: falta pytest en este Python ({sys.executable}). Instálalo: -m pip install pytest")
    ultima = (r.stdout.strip().splitlines() or ["(sin salida)"])[-1]
    if r.returncode == 5:
        return print(f"  · {mod}: no hay tests aún")
    if r.returncode != 0:
        print(r.stdout[-3000:] + r.stderr[-1500:])
        return fallo(f"{mod}: fallan los tests ({ultima})")
    ok(f"{mod}: tests {ultima}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rapido", action="store_true", help="no corre los tests")
    ap.add_argument("--base", default="origin/main", help="rama con la que comparar")
    ap.add_argument("--autor", default=os.environ.get("AUTOR_PR", ""), help="usuario de GitHub que hace el cambio")
    a = ap.parse_args()
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    mods = modulos()
    print("== Candados"); [revisar_candados(m) for m in mods]
    print("== Compila"); revisar_compila()
    print("== Secretos"); revisar_secretos()
    print("== Versionado"); revisar_versionado(a.base)
    print("== Territorio"); revisar_territorio(a.base, a.autor)
    print("== Log"); revisar_log()
    if not a.rapido:
        # herramientas/ no es un módulo (no lleva VERSION), pero sus tests también se corren (actualizador.py)
        print("== Tests"); [correr_tests(m) for m in mods + ["herramientas"]]
    print()
    if ERRORES:
        print(f"FALLÓ: {len(ERRORES)} problema(s). Arréglalos antes de abrir el PR.")
        sys.exit(1)
    print("TODO OK")


if __name__ == "__main__":
    main()
