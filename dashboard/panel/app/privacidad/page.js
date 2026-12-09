import Link from "next/link";
import LogoHQ from "@/components/LogoHQ";

export const metadata = {
  title: "Política de privacidad · HeadQuarters (HQ)",
  description: "Política de privacidad del panel privado HeadQuarters (HQ).",
};

export default function Privacidad() {
  return (
    <div className="auth-fondo" style={{ justifyContent: "flex-start", paddingBottom: 48 }}>
      <header className="auth-marca" style={{ maxWidth: 820, margin: "0 auto 24px" }}>
        <Link href="/login" className="auth-marca-izq" style={{ textDecoration: "none" }}>
          <LogoHQ tam={28} />
          <span>HeadQuarters</span>
        </Link>
        <Link href="/login" className="auth-link" style={{ color: "#93c5fd" }}>
          Volver a iniciar sesión →
        </Link>
      </header>

      <main className="auth-tarjeta aparecer" style={{ width: "min(100%, 720px)", margin: "0 auto", padding: "36px 38px" }}>
        <h1 className="auth-titulo" style={{ fontSize: 26 }}>Política de privacidad</h1>
        <p className="auth-subtitulo" style={{ marginBottom: 24 }}>
          Última actualización: diciembre de 2026 · HeadQuarters (HQ)
        </p>

        <div className="pila" style={{ gap: 18, fontSize: 14, lineHeight: 1.65, color: "#374151" }}>
          <section>
            <h2 style={{ margin: "0 0 6px", fontSize: 16, color: "#111111" }}>1. Quiénes somos</h2>
            <p style={{ margin: 0 }}>
              <strong>HeadQuarters (HQ)</strong> es un panel web privado de uso interno para el equipo (control de apuestas deportivas, operaciones de trading, bots y bankroll personal por socio).
            </p>
          </section>

          <section>
            <h2 style={{ margin: "0 0 6px", fontSize: 16, color: "#111111" }}>2. Datos que recopilamos</h2>
            <p style={{ margin: 0 }}>
              Al crear una cuenta o iniciar sesión con Google o correo electrónico, únicamente almacenamos tu <strong>nombre</strong>, tu <strong>dirección de correo electrónico</strong> y los registros personales que tú mismo introduces dentro del panel (entradas, resultados y bankroll).
            </p>
          </section>

          <section>
            <h2 style={{ margin: "0 0 6px", fontSize: 16, color: "#111111" }}>3. Uso y protección de la información</h2>
            <p style={{ margin: 0 }}>
              Tus datos se utilizan exclusivamente para autenticar tu sesión y mostrar tus estadísticas personales dentro de HeadQuarters. No vendemos, alquilamos ni compartimos tu información con terceros. Toda la base de datos cuenta con cifrado en tránsito (HTTPS) y políticas de seguridad por fila (Row Level Security) en Supabase.
            </p>
          </section>

          <section>
            <h2 style={{ margin: "0 0 6px", fontSize: 16, color: "#111111" }}>4. Eliminación de cuenta y contacto</h2>
            <p style={{ margin: 0 }}>
              Puedes solicitar en cualquier momento la actualización o eliminación completa de tu cuenta y tus datos escribiendo al administrador del proyecto a <strong>samuelbastidasia@gmail.com</strong>.
            </p>
          </section>
        </div>
      </main>

      <footer className="auth-pie" style={{ marginTop: 24 }}>
        HeadQuarters (HQ) · <Link href="/terminos" style={{ color: "#9ca3af" }}>Términos de uso</Link>
      </footer>
    </div>
  );
}
