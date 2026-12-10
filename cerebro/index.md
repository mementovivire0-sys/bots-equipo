# Cerebro del proyecto — índice

Memoria compartida de los 3 devs y sus IAs. **Las IAs leen esto primero.** Una línea por página.
Ábrelo en Obsidian: *Abrir carpeta como bóveda* → `cerebro/`.

## General
- [[proyecto]] — qué construimos, los 3 módulos y cómo encajan
- [[equipo]] — quién es quién, territorios, qué IA usa cada uno
- [[log]] — registro de todo lo que se hace (solo se añade)
- [[Arranque para IAs]] — prompt que cada dev le da a su IA para empezar (alta + su parte)
- [[ideas]] — ideas de cada dev, con autor (conviven aunque choquen)

## Módulos
- [[Analista de apuestas]] — bot que lee picks de grupos de Telegram y los analiza con IA (v1.0.0)
- [[Copytrading]] — bot de copytrading (esperando código)
- [[Lector de jugadas]] — jugada diaria del grupo de WhatsApp → HQ
- [[Dashboard]] — panel general (por empezar)
- [[Espejo en vivo]] — Flashscore/WhoScored → HQ con la extensión HQ Espejo (tabla espejo_partidos)

## Conceptos
- [[Flujo de trabajo]] — empezar → cambio + test → publicar (equipo.py se turna solo)
- [[Candados]] — AVISOS.md + CANDADOS.json + verificar.py
- [[Contrato de eventos]] — cómo los bots le hablan al dashboard
- [[Value betting]] — la matemática del analista (EV, quitar margen, Kelly)
- [[Actualizador automático]] — lo publicado en main llega solo a los bots de los 3 PCs (instalar: 1 paso)

## Decisiones (ADR)
- [[0001 Monorepo con territorios]] — un repo, una carpeta por dueño, main protegido
- [[0002 Contrato de eventos]] — bots ↔ dashboard solo por eventos JSON v1
- [[0003 Transporte entre PCs]] — ❓ abierta: cómo llegan los eventos si cada bot corre en otra PC
- [[0005 Actualización automática de los bots]] — copia de ejecución por PC que sigue main en verde

## Lecciones
- [[Lecciones de bots anteriores]] — lo que aprendimos con ASIGNADORbot y Luna

## Plantillas
- [[plantilla ADR]] · [[plantilla módulo]]
