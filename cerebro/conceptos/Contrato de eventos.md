# Contrato de eventos

Única forma en que un bot le habla al [[Dashboard]]. Definido en `compartido/contratos/evento.schema.json` y `compartido/eventos.py` (v1).

Campos: `version_contrato`, `id`, `bot`, `version_bot`, `tipo`, `ts` (UTC), `datos`.
Tipos: `estado` {vivo}, `error` {mensaje}, `pick` {evento, mercado, cuota, veredicto}, `resultado` {pick_id, ganado}, `operacion` {simbolo, lado, lote}, `resumen` {texto}. Se pueden añadir campos opcionales dentro de `datos`.

Regla: **solo crece**. Quitar/renombrar = versión nueva + ADR + OK de los 3. Ver [[0002 Contrato de eventos]].
