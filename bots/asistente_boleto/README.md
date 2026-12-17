# Asistente de Boleto · KingDeportes

Asistente local (Playwright) conectado a **HeadQuarters** que prepara automáticamente tus boletos en `kingdeportes.com` y **se detiene antes de confirmar** para que tú revises y pulses **Realizar apuesta**.

## Cómo funciona
1. En **HeadQuarters → Señales**, ajustas tu cuota/monto y pulsas **Preparar boleto en KingDeportes**.
2. HQ guarda la orden privada en tu sesión (`public.ordenes_boleto` con RLS).
3. Este asistente en tu Mac/PC la recibe al instante, abre KingDeportes en tu ventana de Chrome (perfil persistente con tu sesión), busca el partido, selecciona el mercado y escribe el monto en el boleto.
4. Resalta el botón **Realizar apuesta** en verde y se detiene para que tú des el clic final.

## Puesta en marcha en Mac mini (1 vez)
1. En Terminal dentro de `bots/asistente_boleto`:
   ```bash
   bash iniciar_mac.sh
   ```
2. Al abrir `iniciar_mac.sh`, el asistente se actualiza solo desde `main` y, si falta alguna clave nueva (como `supabase_url`, `supabase_service_role_key` o `cloudbet_api_key`), abre automáticamente una ventanita en Mac para pegarla sin perder tu `config.json`.
3. La primera vez inicia sesión en tu cuenta de Cloudbet o KingDeportes en la ventana de Chrome que se abre; tu sesión queda guardada para las siguientes veces.

## Probar directo sin HQ
```bash
.venv/bin/python asistente.py probar "Real Madrid vs Barcelona" "Over 2.5" 10
```

## Cloudbet (Motor híbrido API + URL directa)

En `config.json` puedes añadir:

```json
{
  "casa_defecto": "Cloudbet",
  "cloudbet_api_key": "TU_CLOUDBET_API_KEY",
  "cloudbet_idioma": "es"
}
```

Comandos útiles en local:

```bash
python asistente.py saldo-cloudbet
python asistente.py probar-cloudbet "Brentford vs Newcastle" "Más de 2.5 goles" 5 soccer
```
