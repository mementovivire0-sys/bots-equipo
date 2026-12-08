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

## Paso 4 — Conectar el dominio de Vercel en Supabase (10 segundos)
Cuando Vercel termine y te dé tu enlace (por ejemplo `https://headquarters-xxx.vercel.app`):
1. Vuelve a Supabase → **Authentication → URL Configuration**.
2. En **Site URL** pega tu enlace de Vercel.
3. En **Redirect URLs** agrega `https://tu-enlace.vercel.app/**` y guarda.

¡Listo! Con eso los correos de verificación y códigos OTP redirigen a tu HeadQuarters real en internet, con sesiones separadas para Rafa, Italo y Samuel, y guardado real de apuestas y bankroll.

> **Importante:** Nunca pegues esas claves en el código ni en un commit. Solo van en Vercel (para producción) o en `dashboard/panel/.env.local` (ignorado por git, para pruebas en tu PC).
