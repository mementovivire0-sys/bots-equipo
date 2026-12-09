# Bots del equipo

Base común de 3 proyectos hechos por 3 devs, cada uno con su IA:

| Módulo | Carpeta | Estado |
|---|---|---|
| Analista de apuestas (Telegram + IA) | `bots/analista_apuestas/` | v1.0.0 |
| Copytrading | `bots/copytrading/` | esperando código |
| Lector de jugadas (WhatsApp + DeepSeek → HQ) | `bots/lector_jugadas/` | v0.1.0 |
| Dashboard general | `dashboard/` | por empezar |

## Por qué así
- **Nada se rompe sin que se note:** `main` protegido, todo entra por PR, el CI corre candados + secretos + tests.
- **Las 3 IAs comparten cerebro:** reglas en [`AGENTS.md`](AGENTS.md) y memoria en [`cerebro/`](cerebro/index.md) (bóveda de Obsidian).
- **Cada uno manda en su carpeta** (`.github/CODEOWNERS`) y los módulos se hablan solo por el [contrato de eventos](compartido/contratos/evento.schema.json).

## Empezar (cada dev, una vez)
```powershell
git clone https://github.com/mementovivire0-sys/bots-equipo.git
cd bots-equipo
powershell -ExecutionPolicy Bypass -File herramientas\instalar_dev.ps1
```
Luego dale a tu IA el prompt de [`cerebro/Arranque para IAs.md`](cerebro/Arranque%20para%20IAs.md) y abre `cerebro/` en Obsidian (*Abrir carpeta como bóveda*) y abre tu IA en la carpeta del repo.

## Día a día
Ver [`CONTRIBUTING.md`](CONTRIBUTING.md). Resumen: rama → cambio pequeño + test → `python herramientas/verificar.py` → VERSION + CHANGELOG + `cerebro/log.md` → PR.

## Secretos
Nunca en el repo. Cada bot tiene `config.example.json`; tu `config.json` real queda solo en tu PC (está en `.gitignore`).
