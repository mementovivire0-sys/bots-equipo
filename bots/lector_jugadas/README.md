# Lector de jugadas (HQ)

Bot que alimenta **Jugada del día** e **Historial** en HQ. Independiente de ASIGNADORbot y de Luna.

## Qué hace
1. Mira el grupo de WhatsApp (solo lee) cada 15 min de 7:00 a 15:00 y baja la captura nueva del autor.
2. La lee con DeepSeek web 2 veces (3 si no coinciden) y se queda con el **1.er mensaje** y los datos.
3. Comprueba el partido en ESPN (o TheSportsDB). Si todo cuadra → «verificada»; si no → «dudosa».
4. Lo sube a HQ (Supabase). Cuando acaba el partido, pone el marcador y ganada / perdida / nula.

## Puesta en marcha (una vez)
1. En Supabase → SQL Editor, pega y ejecuta `dashboard/supabase/jugadas_hq.sql`.
2. Doble clic en `Instalar.bat`. Se abre un Chrome nuevo (el del lector):
   - WhatsApp del móvil → **Dispositivos vinculados** → escanea el QR.
   - En la otra pestaña, entra en DeepSeek.
3. Abre `config.json` (en esta carpeta, no se sube a GitHub) y pon `supabase_url` y `supabase_clave_servicio`
   (Supabase → Project Settings → API → *service_role*). Si quieres, `autor_telefono`.
4. Doble clic en `Iniciar_Lector.bat`. Arranca solo con Windows.

## Probar
- `python lector.py una` — una vuelta ahora.
- `python lector.py foto C:\ruta\captura.jpg` — lee una captura suelta (no sube nada).
- Registro: `datos/lector.log` y `datos/jugadas.json`.

## Más adelante: sin depender de este PC
El código está separado (`navegador.py` = navegador, `comprobar.py` = verificación, `subir.py` = HQ) para poder
pasarlo a un servidor. Allí DeepSeek web suele bloquear robots y habría que usar su API (de pago: ver AVISOS A003).
