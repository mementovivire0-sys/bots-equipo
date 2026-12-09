import Link from "next/link";
import LogoHQ from "@/components/LogoHQ";

export const metadata = {
  title: "Política de privacidad · HeadQuarters (HQ)",
  description: "Cómo HeadQuarters (HQ) recopila, utiliza y protege tu información personal.",
};

const INDICE = [
  ["introduccion", "Introducción"],
  ["valores", "Nuestros valores"],
  ["datos", "Qué datos recopilamos"],
  ["uso", "Por qué procesamos tus datos"],
  ["derechos", "Tus derechos sobre tu información"],
  ["proveedores", "Dónde enviamos tus datos"],
  ["retencion", "Cuánto tiempo los conservamos"],
  ["ia", "Uso de inteligencia artificial"],
  ["seguridad", "Cómo protegemos tu información"],
  ["cookies", "Cookies y almacenamiento local"],
  ["contacto", "Cómo contactarnos"],
];

export default function Privacidad() {
  return (
    <div className="legal-pagina">
      <nav className="legal-nav">
        <div className="legal-nav-inner">
          <Link href="/login" className="legal-marca">
            <LogoHQ tam={28} />
            <span>HeadQuarters</span>
          </Link>
          <div className="legal-tabs">
            <Link href="/privacidad" className="legal-tab activa">Privacidad</Link>
            <Link href="/terminos" className="legal-tab">Términos</Link>
          </div>
          <Link href="/login" className="legal-btn">Iniciar sesión</Link>
        </div>
      </nav>

      <header className="legal-hero">
        <div className="legal-hero-inner">
          <span className="legal-fecha">Actualizada el 8 de diciembre de 2026</span>
          <h1 className="legal-h1">Política de privacidad</h1>
          <p className="legal-sub">
            Cómo <strong>HeadQuarters (HQ)</strong> recopila, protege y utiliza tu información personal con total transparencia.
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
          <section id="introduccion" className="legal-seccion">
            <h2>Introducción</h2>
            <p>
              <strong>HeadQuarters (HQ)</strong> es el panel privado de operaciones, análisis deportivo, seguimiento de trading y gestión de bankroll diseñado para los socios del equipo. Esta Política de Privacidad explica de forma clara qué datos personales recopilamos, por qué los necesitamos, cómo los protegemos y qué derechos tienes sobre ellos.
            </p>
            <p>
              Si realizamos cambios importantes en esta política, actualizaremos la fecha en la parte superior y avisaremos a los miembros del equipo dentro del propio panel.
            </p>
          </section>

          <section id="valores" className="legal-seccion">
            <h2>Nuestros valores</h2>
            <p>
              La confianza es la base de HeadQuarters. Tres principios guían cada decisión técnica y de diseño que tomamos respecto a tu información:
            </p>
            <div className="legal-valores">
              <div className="legal-valor-card">
                <h3>Tu información te pertenece</h3>
                <p>Solo guardamos los datos estrictamente necesarios para que tu sesión y tus métricas funcionen. Nunca vendemos ni comercializamos tus datos.</p>
              </div>
              <div className="legal-valor-card">
                <h3>Aislamiento real por socio</h3>
                <p>Tu bankroll, tus apuestas y tus notas están protegidos con políticas Row Level Security (RLS) para que solo tú puedas modificar tus registros.</p>
              </div>
              <div className="legal-valor-card">
                <h3>Cero secretos expuestos</h3>
                <p>Las contraseñas nunca se almacenan en texto plano y ninguna clave privada de bots o integraciones se muestra ni se guarda en el código público.</p>
              </div>
            </div>
          </section>

          <section id="datos" className="legal-seccion">
            <h2>Qué datos recopilamos</h2>
            <p>Dependiendo de cómo utilices HeadQuarters, podemos procesar las siguientes categorías mínimas de información:</p>
            <table className="legal-tabla">
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th>Qué incluye</th>
                  <th>Finalidad</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Datos de cuenta</strong></td>
                  <td>Nombre, apellidos, correo electrónico e identificador único de usuario (o datos básicos de perfil si inicias sesión con Google).</td>
                  <td>Crear tu perfil, autenticar tu acceso y enviarte códigos OTP o enlaces de recuperación.</td>
                </tr>
                <tr>
                  <td><strong>Registros personales</strong></td>
                  <td>Bankroll inicial, moneda, apuestas u operaciones que registras manualmente, cuotas, resultados y notas personales.</td>
                  <td>Calcular tu rendimiento personal (vista <em>Mi cuenta</em>) y métricas consolidadas del equipo.</td>
                </tr>
                <tr>
                  <td><strong>Datos técnicos básicos</strong></td>
                  <td>Dirección IP temporal en registros de autenticación y preferencias locales del navegador (como el último método de inicio de sesión usado).</td>
                  <td>Prevenir accesos no autorizados, depurar fallos de sesión y mejorar la experiencia de acceso.</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section id="uso" className="legal-seccion">
            <h2>Por qué procesamos tus datos</h2>
            <p>Utilizamos tu información exclusivamente para:</p>
            <ul>
              <li><strong>Autenticar tu identidad</strong> mediante correo y contraseña, código de verificación de un solo uso (OTP) o Google OAuth.</li>
              <li><strong>Separar tus finanzas y resultados</strong> de los demás socios, permitiendo alternar entre <em>Mi cuenta</em> y <em>Todo el equipo</em>.</li>
              <li><strong>Enviarte correos transaccionales esenciales</strong> (confirmación de cuenta, códigos de acceso, restablecimiento de contraseña y avisos de seguridad).</li>
              <li><strong>Mantener la seguridad y estabilidad</strong> de la plataforma y proteger las cuentas frente a usos indebidos.</li>
            </ul>
          </section>

          <section id="derechos" className="legal-seccion">
            <h2>Tus derechos sobre tu información</h2>
            <p>
              Tienes control total sobre tus datos en HeadQuarters. En cualquier momento puedes solicitar:
            </p>
            <ul>
              <li><strong>Acceso y portabilidad:</strong> consultar o pedir una copia de los datos asociados a tu cuenta.</li>
              <li><strong>Rectificación:</strong> actualizar tu nombre, correo electrónico, contraseña o bankroll.</li>
              <li><strong>Eliminación:</strong> solicitar el borrado definitivo de tu cuenta y de todos tus registros personales en la base de datos.</li>
            </ul>
            <p>
              No aplicamos ningún cargo ni limitación por ejercer cualquiera de estos derechos.
            </p>
          </section>

          <section id="proveedores" className="legal-seccion">
            <h2>Dónde enviamos tus datos</h2>
            <p>
              No vendemos ni cedemos datos a anunciantes ni corredores de datos. Para operar HeadQuarters únicamente trabajamos con proveedores de infraestructura de confianza:
            </p>
            <table className="legal-tabla">
              <thead>
                <tr>
                  <th>Proveedor</th>
                  <th>Rol en HeadQuarters</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Supabase</strong></td>
                  <td>Autenticación de usuarios y base de datos PostgreSQL con cifrado y Row Level Security.</td>
                </tr>
                <tr>
                  <td><strong>Vercel</strong></td>
                  <td>Alojamiento seguro de la aplicación web bajo HTTPS.</td>
                </tr>
                <tr>
                  <td><strong>Brevo</strong></td>
                  <td>Entrega de correos transaccionales (códigos OTP, confirmación de cuenta y restablecimiento de clave).</td>
                </tr>
                <tr>
                  <td><strong>Google OAuth</strong></td>
                  <td>Opcional: solo si eliges entrar con tu cuenta de Google, recibimos tu nombre y correo verificado.</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section id="retencion" className="legal-seccion">
            <h2>Cuánto tiempo los conservamos</h2>
            <p>
              Conservamos tu cuenta y tus registros mientras formes parte activa de HeadQuarters. Si dejas de utilizar el panel o solicitas la eliminación de tu cuenta, eliminaremos tus datos personales de forma definitiva de nuestros servidores en un plazo máximo de 7 días.
            </p>
          </section>

          <section id="ia" className="legal-seccion">
            <h2>Uso de inteligencia artificial</h2>
            <p>
              El ecosistema de HeadQuarters puede utilizar modelos de inteligencia artificial para analizar señales deportivas o de mercado y resumir estadísticas. En todos los casos, la IA actúa únicamente como apoyo informativo: <strong>siempre existe una persona tomando la decisión final</strong> y tus credenciales personales nunca se utilizan para entrenar modelos externos.
            </p>
          </section>

          <section id="seguridad" className="legal-seccion">
            <h2>Cómo protegemos tu información</h2>
            <p>
              Aplicamos buenas prácticas de seguridad en toda la plataforma: todas las conexiones viajan cifradas mediante HTTPS/TLS, las contraseñas se almacenan con hash seguro en Supabase Auth, las funciones críticas de base de datos están blindadas contra acceso público y cada tabla exige políticas estrictas por usuario (RLS).
            </p>
          </section>

          <section id="cookies" className="legal-seccion">
            <h2>Cookies y almacenamiento local</h2>
            <p>
              HeadQuarters no utiliza cookies publicitarias ni rastreadores de terceros. Solo empleamos almacenamiento técnico del navegador (<code>localStorage</code> y tokens de sesión de Supabase) estrictamente necesario para mantener tu sesión abierta, recordar tu último método de acceso y conservar preferencias de interfaz.
            </p>
          </section>

          <section id="contacto" className="legal-seccion">
            <h2>Cómo contactarnos</h2>
            <div className="legal-contacto">
              <h3>¿Preguntas o solicitudes sobre tus datos?</h3>
              <p>
                Si deseas consultar, corregir o eliminar tu cuenta y tus datos de HeadQuarters, escribe directamente al administrador del proyecto en{" "}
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
