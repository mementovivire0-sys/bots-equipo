import Link from "next/link";
import LogoHQ from "@/components/LogoHQ";

export const metadata = {
  title: "Términos de uso · HeadQuarters (HQ)",
  description: "Términos de uso del panel privado HeadQuarters (HQ).",
};

export default function Terminos() {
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
        <h1 className="auth-titulo" style={{ fontSize: 26 }}>Términos de uso</h1>
        <p className="auth-subtitulo" style={{ marginBottom: 24 }}>
          Última actualización: diciembre de 2026 · HeadQuarters (HQ)
        </p>

        <div className="pila" style={{ gap: 18, fontSize: 14, lineHeight: 1.65, color: "#374151" }}>
          <section>
            <h2 style={{ margin: "0 0 6px", fontSize: 16, color: "#111111" }}>1. Acceso privado</h2>
            <p style={{ margin: 0 }}>
              <strong>HeadQuarters (HQ)</strong> es una herramienta privada diseñada exclusivamente para los integrantes autorizados del equipo. Cada socio es responsable de la confidencialidad de sus credenciales de acceso.
            </p>
          </section>

          <section>
            <h2 style={{ margin: "0 0 6px", fontSize: 16, color: "#111111" }}>2. Propósito informativo</h2>
            <p style={{ margin: 0 }}>
              El panel consolida métricas, señales, registro de bankroll y seguimiento de eventos deportivos o de mercado con fines de organización y análisis interno. No constituye asesoría financiera ni garantiza resultados.
            </p>
          </section>

          <section>
            <h2 style={{ margin: "0 0 6px", fontSize: 16, color: "#111111" }}>3. Contacto</h2>
            <p style={{ margin: 0 }}>
              Para consultas o soporte sobre el acceso al panel, escribe a <strong>samuelbastidasia@gmail.com</strong>.
            </p>
          </section>
        </div>
      </main>

      <footer className="auth-pie" style={{ marginTop: 24 }}>
        HeadQuarters (HQ) · <Link href="/privacidad" style={{ color: "#9ca3af" }}>Política de privacidad</Link>
      </footer>
    </div>
  );
}
