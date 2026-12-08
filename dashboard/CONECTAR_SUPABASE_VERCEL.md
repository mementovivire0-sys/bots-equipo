# Cómo activar HeadQuarters (HQ) en internet (5 minutos, gratis)

Todo el código de **HeadQuarters (HQ)** ya está listo para funcionar con cuentas reales, verificación por correo (o código de 6 dígitos) y números independientes por socio. Solo faltan estos 3 pasos de configuración única:

## Paso 1 — Crear el proyecto gratis en Supabase
1. Entra a [supabase.com](https://supabase.com) e inicia sesión con GitHub.
2. Clic en **New project** → nombre `headquarters` → elige una contraseña para la base de datos → **Create new project**.
3. Espera ~1 minuto a que termine de crearse.

## Paso 2 — Crear las tablas (1 copia y pega)
1. En el menú izquierdo de Supabase, entra a **SQL Editor → New query**.
2. Copia todo el archivo `dashboard/supabase/schema.sql` de este repo, pégalo ahí y haz clic en **Run**.
3. Ve a **Project Settings → API** y copia estos dos valores (se usan en el Paso 3):
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **anon public key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)

*(Opcional para código de 6 dígitos al correo: en Supabase → **Authentication → Email Templates → Magic Link**, asegúrate de incluir `{{ .Token }}` en la plantilla del correo).*

## Paso 3 — Subir HeadQuarters a Vercel
1. Entra a [vercel.com](https://vercel.com) e inicia sesión con GitHub.
2. **Add New → Project** → importa `mementovivire0-sys/bots-equipo`.
3. En **Root Directory** elige `dashboard/panel`.
4. Abre **Environment Variables** y agrega las 2 claves del Paso 2:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
5. Haz clic en **Deploy**.

## Paso 4 — Conectar el dominio de Vercel y plantillas de correo en Supabase
El enlace limpio en producción de HeadQuarters ya está activo en:
- `https://headquarters-hq.vercel.app`

Para que los correos de registro y códigos OTP redirijan a ese enlace y salgan con la marca **HeadQuarters (HQ)** en español:
1. Entra a Supabase → proyecto `HeadQuarters` → **Authentication → URL Configuration**.
2. En **Site URL** pega `https://headquarters-hq.vercel.app`.
3. En **Redirect URLs** agrega `https://headquarters-hq.vercel.app/**` y guarda.
4. En **Authentication → Email Templates**, pega las plantillas de `dashboard/supabase/plantillas_correo/`:
   - `confirmar_cuenta.html` en **Confirm signup**
   - `codigo_acceso.html` en **Magic Link**

## Paso 5 — Despliegue automático para todo el equipo (1 sola vez, lo hace Rafa)
El archivo `.github/workflows/desplegar_hq.yml` ya está listo para que cualquier cambio en `dashboard/panel/` que llegue a `main` se publique solo en Vercel:
1. En GitHub → `mementovivire0-sys/bots-equipo` → **Settings → Secrets and variables → Actions → New repository secret**.
2. Nombre: `VERCEL_TOKEN` · Valor: el token de Vercel de Samuel.
3. Guarda. A partir de ahí, cada cambio de Samuel, Rafa o Italo en HQ se despliega solo.

> **Importante:** Nunca pegues esas claves en el código ni en un commit. Solo van en Vercel / GitHub Secrets (para producción) o en `dashboard/panel/.env.local` (ignorado por git, para pruebas en tu PC).

