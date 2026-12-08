---
tipo: overview
actualizado: 2026-12-07
---
# Proyecto

Tres piezas, tres devs, una sola base:

| Módulo | Qué hace | Estado |
|---|---|---|
| [[Analista de apuestas]] | Escucha grupos de Telegram de apuestas, la IA extrae cada pick, lo compara con cuotas reales y publica si tiene valor | v1.0.0, funcionando |
| [[Copytrading]] | Copia operaciones/señales de trading | esperando código |
| [[Dashboard]] | Ver todo en un solo panel: bots vivos, picks, récord, operaciones | por empezar |

```mermaid
flowchart LR
  A[Analista de apuestas] -- eventos v1 --> E[(eventos JSONL)]
  C[Copytrading] -- eventos v1 --> E
  E --> D[Dashboard]
```

- Los módulos **no se importan entre sí**; solo comparten [[Contrato de eventos]] (`compartido/`).
- Cómo se trabaja: [[Flujo de trabajo]] y [[Candados]].
- Pendiente grande: [[0003 Transporte entre PCs]].
