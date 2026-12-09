# Desplegar Analista de apuestas 24/7 en la nube (Railway / Render)

Esta guía conecta `bots/analista_apuestas/` con **HeadQuarters (HQ)** vía Supabase para que el bot escuche Telegram **24/7** sin depender de la PC de nadie y aparezca en vivo dentro de HQ (`/bots` y `/senales`).

## 1. Preparar la sesión de Telegram (una sola vez, 1 minuto)
En la nube no se puede escanear QR. Genera una cadena de sesión segura desde tu PC:
```bash
cd bots/analista_apuestas
pip install -r requirements.txt
python generar_sesion.py
```
Te imprimirá una cadena larga (`TELEGRAM_SESSION_STRING`). **Guárdala solo en Railway/Render**, nunca en GitHub.

## 2. Subir el servicio en Railway (recomendado, ~$5/mes)
1. Entra a [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo** → elige `bots-equipo`.
2. En **Settings → Source → Root Directory**, pon:
   ```
   bots/analista_apuestas
   ```
   Railway detectará automáticamente el `Dockerfile` y lo mantendrá encendido 24/7. Cada vez que cualquiera de los 3 publique una mejora en `main`, se actualiza solo.
3. En la pestaña **Variables**, añade estas variables de entorno:

| Variable | Qué poner |
|---|---|
| `TELEGRAM_API_ID` | Tu API ID de my.telegram.org |
| `TELEGRAM_API_HASH` | Tu API Hash de my.telegram.org |
| `TELEGRAM_SESSION_STRING` | La cadena generada en el paso 1 |
| `GEMINI_API_KEY` | Tu clave gratis de Google AI Studio (o `OPENROUTER_API_KEY` / `ANTHROPIC_API_KEY`) |
| `ODDS_API_KEY` | (Opcional) Tu clave de the-odds-api.com |
| `SUPABASE_URL` | La URL del proyecto `HeadQuarters` en Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | La clave `service_role` de Supabase (Project Settings → API) |

## 3. Verificar en HeadQuarters
Al arrancar el servicio:
- En menos de 30 segundos verás el punto verde **Vivo** en **HQ → Bots**.
- Podrás **Pausar / Reanudar** o pedir una **Tanda de Picks Propios** directo desde HQ.
- Cada pick que analice el bot aparecerá al instante en **HQ → Señales** con botón **Entrar en mi sesión** calculado sobre el bankroll de cada socio.
