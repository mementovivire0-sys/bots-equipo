import Link from "next/link";
import LogoHQ from "@/components/LogoHQ";

export const metadata = {
  title: "Términos de uso · HeadQuarters (HQ)",
  description: "Condiciones de uso del panel privado HeadQuarters (HQ).",
};

const INDICE = [
  ["acceso", "1. Acceso y cuentas"],
  ["uso", "2. Propósito del panel"],
  ["responsabilidad", "3. Responsabilidad y riesgo"],
  ["propiedad", "4. Propiedad del contenido"],
  ["cambios", "5. Cambios y contacto"],
];

export default function Terminos() {
  return (
    <div className="legal-pagina">
      <nav className="legal-nav">
        <div className="legal-nav-inner">
          <Link href="/login" className="legal-marca">
            <LogoHQ tam={28} />
            <span>HeadQuarters</span>
          </Link>
          <div className="legal-tabs">
            <Link href="/privacidad" className="legal-tab">Privacidad</Link>
            <Link href="/terminos" className="legal-tab activa">Términos</Link>
          </div>
          <Link href="/login" className="legal-btn">Iniciar sesión</Link>
        </div>
      </nav>

      <header className="legal-hero">
        <div className="legal-hero-inner">
          <span className="legal-fecha">Actualizados el 8 de diciembre de 2026</span>
          <h1 className="legal-h1">Términos de uso</h1>
          <p className="legal-sub">
            Condiciones claras de acceso y uso del panel privado <strong>HeadQuarters (HQ)</strong>.
          </p>
        </div>
      </header>

      <div className="legal-cuerpo">
        <aside className="legal-toc" aria-label="Tabla de contenidos">
          <p className="legal-toc-titulo">Tabla de contenidos</p>
          {INDICE.map(([id, label]) => (
            <a key={id} href={`#${id}`}>{label}</a>
          ))}
        </aside>

        <article className="legal-articulo">
          <section id="acceso" className="legal-seccion">
            <h2>1. Acceso y cuentas</h2>
            <p>
              <strong>HeadQuarters (HQ)</strong> es un espacio de trabajo privado para los socios autorizados del equipo. Cada integrante es responsable de mantener la confidencialidad de sus credenciales de acceso (contraseña, códigos OTP o cuenta de Google vinculada).
            </p>
          </section>

          <section id="uso" className="legal-seccion">
            <h2>2. Propósito del panel</h2>
            <p>
              El panel centraliza seguimiento de eventos deportivos en vivo, análisis de valor, registro personal de bankroll, operaciones y automatizaciones internas con fines exclusivamente informativos y de organización del equipo.
            </p>
          </section>

          <section id="responsabilidad" className="legal-seccion">
            <h2>3. Responsabilidad y gestión de riesgo</h2>
            <p>
              Ninguna señal, métrica, estimación estadística ni análisis generado por bots o inteligencia artificial dentro de HeadQuarters constituye asesoría financiera ni garantiza resultados futuros. Cada socio decide de forma independiente si participa o no en una operación y bajo qué monto.
            </p>
          </section>

          <section id="propiedad" className="legal-seccion">
            <h2>4. Propiedad del contenido</h2>
            <p>
              Cada socio conserva la titularidad de los registros personales que introduce en su cuenta. El código fuente, la marca HeadQuarters (HQ) y las herramientas del repositorio pertenecen al equipo del proyecto.
            </p>
          </section>

          <section id="cambios" className="legal-seccion">
            <h2>5. Cambios y contacto</h2>
            <div className="legal-contacto">
              <h3>Contacto del equipo</h3>
              <p>
                Para cualquier duda sobre estos términos o sobre el acceso a HeadQuarters, escribe a{" "}
                <a href="mailto:samuelbastidasia@gmail.com">samuelbastidasia@gmail.com</a>.
              </p>
            </div>
          </section>
        </article>
      </div>

      <footer className="legal-footer">
        <div className="legal-footer-inner">
          <span>HeadQuarters (HQ) · Uno para todos, todos para uno</span>
          <div style={{ display: "flex", gap: 18 }}>
            <Link href="/privacidad">Política de privacidad</Link>
            <Link href="/terminos">Términos de uso</Link>
            <Link href="/login">Iniciar sesión</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
