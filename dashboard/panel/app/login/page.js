"use client";

// INICIO DE SESIÓN — HeadQuarters (HQ)
// Flujo completo estilo Shopify en 2 pasos:
//   - Paso 1 ("correo"): solo correo + Continuar, llave de acceso/biométrico, Google OAuth, Código OTP y Crear cuenta
//   - Paso 2 ("password"): correo en caja gris + Cambiar correo, contraseña con ver/ocultar (ojo) y ¿Olvidaste tu contraseña?
//   - "olvide": restablecimiento por correo (Supabase resetPasswordForEmail) + Recuperar cuenta
//   - "recuperar-correo": ayuda de recuperación para equipo privado
//   - "nueva-clave": definir nueva contraseña al volver desde el correo de recuperación
//   - "codigo": acceso sin contraseña por código OTP de 6 dígitos
//   - "registro": crear cuenta nueva con pantalla dedicada de confirmación
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import FondoParticulas from "@/components/FondoParticulas";
import Icono from "@/components/Icono";
import LogoHQ from "@/components/LogoHQ";
import { CUENTAS_DEMO, useSesion } from "@/components/SesionContext";
import { colorDe, dinero, iniciales } from "@/lib/formato";

const STORAGE_ULTIMO_METODO = "hq_ultimo_metodo_login";

function IconoGoogle() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.12A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.27A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.27V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.12Z" />
      <path fill="#EA4335" d="M12 4.78c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.12c.95-2.84 3.6-4.95 6.72-4.95Z" />
    </svg>
  );
}

function IconoOjo({ visible }) {
  return visible ? (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-3.17 4.28" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconoBiometrico() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 3H5a2 2 0 0 0-2 2v2m14-4h2a2 2 0 0 1 2 2v2M7 21H5a2 2 0 0 1-2-2v-2m14 4h2a2 2 0 0 0 2-2v-2" />
      <circle cx="9.5" cy="9.5" r="0.8" fill="currentColor" />
      <circle cx="14.5" cy="9.5" r="0.8" fill="currentColor" />
      <path d="M9.5 14.5c.8.8 1.6 1.2 2.5 1.2s1.7-.4 2.5-1.2" />
    </svg>
  );
}

export default function Login() {
  const router = useRouter();
  const {
    usuario,
    iniciarSesion,
    iniciarConGoogle,
    enviarCodigoCorreo,
    verificarCodigoCorreo,
    enviarRestablecimiento,
    actualizarContrasena,
    registrar,
    supabaseActivo,
  } = useSesion();

  const [modo, setModo] = useState("correo"); // "correo" | "password" | "codigo" | "registro" | "olvide" | "recuperar-correo" | "nueva-clave"
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [mostrarPass, setMostrarPass] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [cuentaCreadaCorreo, setCuentaCreadaCorreo] = useState("");
  const [ultimoMetodo, setUltimoMetodo] = useState("correo");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const guardado = localStorage.getItem(STORAGE_ULTIMO_METODO);
    if (guardado) setUltimoMetodo(guardado);
    const params = new URLSearchParams(window.location.search);
    if (params.get("modo") === "nueva-clave") {
      setModo("nueva-clave");
    }
  }, []);

  useEffect(() => {
    if (usuario && modo !== "nueva-clave") router.replace("/");
  }, [usuario, modo, router]);

  const guardarUltimoMetodo = (metodo) => {
    setUltimoMetodo(metodo);
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_ULTIMO_METODO, metodo);
  };

  const cambiarModo = (nuevoModo) => {
    setModo(nuevoModo);
    setError("");
    setAviso("");
    setMostrarPass(false);
    if (nuevoModo !== "codigo") setCodigoEnviado(false);
  };

  const alEntrarConGoogle = async () => {
    setError("");
    setAviso("");
    setEnviando(true);
    guardarUltimoMetodo("google");
    const res = await iniciarConGoogle();
    setEnviando(false);
    if (!res.ok) {
      setError(
        res.error?.toLowerCase().includes("provider is not enabled")
          ? "Activa el proveedor Google en Supabase (Authentication → Providers → Google) para usar este botón."
          : res.error || "No se pudo iniciar sesión con Google."
      );
    }
  };

  const alEntrarBiometrico = async () => {
    setError("");
    setAviso("");
    if (typeof window === "undefined" || !window.PublicKeyCredential) {
      return setError("Tu navegador actual no soporta llave de acceso ni biometría (Face ID / Touch ID).");
    }
    try {
      const disponible = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.();
      if (!disponible) {
        return setError("No detectamos Face ID, Touch ID ni huella configurada en este dispositivo.");
      }
      guardarUltimoMetodo("passkey");
      const reto = new Uint8Array(32);
      window.crypto.getRandomValues(reto);
      await navigator.credentials.get({
        publicKey: {
          challenge: reto,
          rpId: window.location.hostname,
          userVerification: "required",
          timeout: 45000,
        },
      });
      setAviso("Llave de acceso verificada. Para terminar de vincular Passkeys con Supabase Auth, entra con correo o código al correo.");
    } catch (err) {
      if (err?.name === "NotAllowedError") {
        setAviso("Aún no hay una llave de acceso vinculada en este dispositivo. Entra primero con correo o código al correo.");
      } else {
        setError("No se pudo iniciar la verificación biométrica en este dispositivo.");
      }
    }
  };

  const enviar = async (e) => {
    e.preventDefault();
    setError("");
    setAviso("");

    if (modo === "correo") {
      if (!correo.trim()) return setError("Escribe tu correo electrónico.");
      cambiarModo("password");
      return;
    }

    setEnviando(true);
    let res;

    if (modo === "password") {
      guardarUltimoMetodo("correo");
      res = await iniciarSesion({ correo, password });
    } else if (modo === "codigo") {
      guardarUltimoMetodo("codigo");
      if (!codigoEnviado) {
        res = await enviarCodigoCorreo(correo);
        setEnviando(false);
        if (!res.ok) return setError(res.error || "No se pudo enviar el código.");
        setCodigoEnviado(true);
        return setAviso(res.aviso);
      }
      res = await verificarCodigoCorreo({ correo, codigo });
    } else if (modo === "registro") {
      guardarUltimoMetodo("correo");
      res = await registrar({ nombre, correo, password });
    } else if (modo === "olvide") {
      res = await enviarRestablecimiento(correo);
      setEnviando(false);
      if (!res.ok) return setError(res.error || "No se pudo enviar el correo de restablecimiento.");
      return setAviso(res.aviso);
    } else if (modo === "nueva-clave") {
      res = await actualizarContrasena(password);
      setEnviando(false);
      if (!res.ok) return setError(res.error || "No se pudo actualizar la contraseña.");
      setPassword("");
      setAviso("¡Contraseña actualizada! Ya puedes entrar a HeadQuarters.");
      setTimeout(() => router.replace("/"), 900);
      return;
    }

    setEnviando(false);
    if (!res?.ok) return setError(res?.error || "No se pudo iniciar sesión.");
    if (modo === "registro" && res.aviso) {
      setCuentaCreadaCorreo(correo.trim());
      setPassword("");
      return;
    }
    if (res.aviso) setAviso(res.aviso);
    else router.replace("/");
  };

  const entrarDemo = async (id) => {
    await iniciarSesion({ cuentaDemoId: id });
    router.replace("/");
  };

  const titulo =
    modo === "registro"
      ? "Crear cuenta"
      : modo === "codigo"
      ? "Entrar con código"
      : modo === "olvide"
      ? "¿Olvidaste tu contraseña?"
      : modo === "recuperar-correo"
      ? "Recuperar cuenta"
      : modo === "nueva-clave"
      ? "Nueva contraseña"
      : modo === "password"
      ? "Inicia sesión"
      : "Iniciar sesión";

  const subtitulo =
    modo === "registro"
      ? "Empieza en HeadQuarters con tu cuenta personal"
      : modo === "codigo"
      ? "Te enviaremos un código de 6 dígitos a tu correo"
      : modo === "olvide"
      ? `Te enviaremos a ${correo.trim() || "tu correo"} instrucciones para restablecerla`
      : modo === "recuperar-correo"
      ? "Si perdiste acceso a tu correo electrónico, te ayudamos a recuperar tu cuenta del equipo"
      : modo === "nueva-clave"
      ? "Elige una contraseña nueva para tu cuenta de HeadQuarters"
      : "Continuar a HeadQuarters";

  return (
    <div className="auth-fondo">
      <FondoParticulas />
      <header className="auth-marca">
        <div className="auth-marca-izq">
          <LogoHQ tam={30} />
          <span>HeadQuarters</span>
        </div>
        {!supabaseActivo ? <span className="insignia info">Modo demo</span> : null}
      </header>

      <main className="auth-tarjeta aparecer">
        {cuentaCreadaCorreo ? (
          <div className="pila" style={{ gap: 16, textAlign: "center", alignItems: "center", padding: "6px 0" }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: "50%",
                background: "var(--exito-fondo)",
                color: "var(--exito-texto)",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Icono nombre="check" tam={24} />
            </div>
            <div className="pila" style={{ gap: 6 }}>
              <h1 className="auth-titulo" style={{ fontSize: 22 }}>¡Revisa tu correo!</h1>
              <p className="auth-subtitulo" style={{ marginTop: 2 }}>
                Creamos tu cuenta y enviamos un enlace de confirmación a:
              </p>
              <div
                style={{
                  margin: "8px auto 0",
                  padding: "7px 14px",
                  borderRadius: 999,
                  background: "#f4f4f5",
                  border: "1px solid #e4e4e7",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#1a1a1a",
                  wordBreak: "break-all",
                }}
              >
                {cuentaCreadaCorreo}
              </div>
              <p style={{ margin: "6px 0 0", fontSize: 12, color: "#707070", lineHeight: 1.5 }}>
                Ábrelo desde tu bandeja de entrada (o Spam) para activar tu sesión en HeadQuarters.
              </p>
            </div>
            <div className="pila" style={{ width: "100%", gap: 10, marginTop: 6 }}>
              <button
                type="button"
                className="auth-btn-primario"
                onClick={() => {
                  setCuentaCreadaCorreo("");
                  cambiarModo("correo");
                }}
              >
                Ir a iniciar sesión
              </button>
              <button
                type="button"
                className="auth-btn-secundario"
                onClick={() => {
                  setCuentaCreadaCorreo("");
                  setCorreo("");
                  setError("");
                  setAviso("");
                }}
              >
                Usar otro correo
              </button>
            </div>
          </div>
        ) : modo === "recuperar-correo" ? (
          <div className="pila" style={{ gap: 16 }}>
            <div>
              <h1 className="auth-titulo">{titulo}</h1>
              <p className="auth-subtitulo">{subtitulo}</p>
            </div>
            <div
              style={{
                padding: "14px 16px",
                borderRadius: 12,
                background: "#f6f8f7",
                border: "1px solid #e2e8e4",
                fontSize: 13,
                lineHeight: 1.6,
                color: "#374151",
              }}
            >
              Como <strong>HeadQuarters</strong> es un panel privado del equipo (Samuel, Rafa e Italo), si perdiste acceso a tu correo anterior solo avisa a un administrador para actualizar tu dirección directamente en Supabase Auth sin perder tu historial ni tu bankroll.
            </div>
            <button type="button" className="auth-btn-primario" onClick={() => cambiarModo("correo")}>
              Volver a iniciar sesión
            </button>
          </div>
        ) : (
          <>
            <div style={{ marginBottom: 22 }}>
              <h1 className="auth-titulo">{titulo}</h1>
              <p className="auth-subtitulo">{subtitulo}</p>
            </div>

            {error ? (
              <div className="banner critico" style={{ marginBottom: 16, lineHeight: 1.5, padding: "12px 14px" }}>
                {error}
              </div>
            ) : null}
            {aviso ? (
              <div className="banner exito" style={{ marginBottom: 16, lineHeight: 1.5, padding: "12px 14px" }}>
                {aviso}
              </div>
            ) : null}

            {/* Caja de correo seleccionado estilo Shopify (en paso Contraseña y Olvidé contraseña) */}
            {(modo === "password" || modo === "olvide") && correo.trim() ? (
              <div className="auth-correo-caja">
                <span className="auth-correo-texto" title={correo.trim()}>{correo.trim()}</span>
                <button
                  type="button"
                  className="auth-link"
                  style={{ flexShrink: 0 }}
                  onClick={() => cambiarModo("correo")}
                >
                  Cambiar correo electrónico
                </button>
              </div>
            ) : null}

            <form key={modo} className="pila" style={{ gap: 14 }} onSubmit={enviar} autoComplete="on">
              {modo === "registro" ? (
                <div>
                  <label className="auth-etiqueta" htmlFor="login-nombre">Tu nombre</label>
                  <input
                    id="login-nombre"
                    className="auth-input"
                    name="name"
                    autoComplete="name"
                    required
                    placeholder="Ej. Samuel"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                  />
                </div>
              ) : null}

              {modo === "correo" || modo === "codigo" || modo === "registro" || (modo === "olvide" && !correo.trim()) ? (
                <div>
                  <label className="auth-etiqueta" htmlFor="login-correo">Correo electrónico</label>
                  <input
                    id="login-correo"
                    className="auth-input"
                    name="email"
                    type="email"
                    autoComplete={modo === "registro" ? "email" : "username"}
                    required
                    placeholder="tu@correo.com"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                  />
                </div>
              ) : null}

              {modo === "password" || modo === "registro" || modo === "nueva-clave" ? (
                <div>
                  <label className="auth-etiqueta" htmlFor="login-pass">
                    {modo === "nueva-clave" ? "Nueva contraseña" : "Contraseña"}
                  </label>
                  <div className="auth-pass-wrap">
                    <input
                      id="login-pass"
                      className="auth-input"
                      name={modo === "registro" || modo === "nueva-clave" ? "new-password" : "password"}
                      type={mostrarPass ? "text" : "password"}
                      autoComplete={modo === "registro" || modo === "nueva-clave" ? "new-password" : "current-password"}
                      required
                      minLength={6}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="auth-ojo"
                      aria-label={mostrarPass ? "Ocultar contraseña" : "Ver contraseña"}
                      onClick={() => setMostrarPass((v) => !v)}
                    >
                      <IconoOjo visible={mostrarPass} />
                    </button>
                  </div>
                  {modo === "password" ? (
                    <div style={{ marginTop: 8 }}>
                      <button type="button" className="auth-link" onClick={() => cambiarModo("olvide")}>
                        ¿Olvidaste tu contraseña?
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {modo === "codigo" && codigoEnviado ? (
                <div>
                  <label className="auth-etiqueta" htmlFor="login-codigo">Código de verificación (6 dígitos)</label>
                  <input
                    id="login-codigo"
                    className="auth-input"
                    name="one-time-code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    required
                    maxLength={8}
                    placeholder="123456"
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                  />
                </div>
              ) : null}

              <div style={{ position: "relative", marginTop: 2 }}>
                {modo === "correo" && ultimoMetodo === "correo" ? (
                  <span className="auth-etiqueta-pill" style={{ top: -9, right: 12 }}>Último uso</span>
                ) : null}
                <button id="login-submit" type="submit" disabled={enviando} className="auth-btn-primario">
                  {enviando
                    ? "Procesando…"
                    : modo === "correo"
                    ? "Continuar con correo electrónico"
                    : modo === "password"
                    ? "Iniciar sesión"
                    : modo === "codigo"
                    ? codigoEnviado
                      ? "Verificar código y entrar"
                      : "Enviar código al correo"
                    : modo === "olvide"
                    ? "Enviar restablecimiento de contraseña por correo"
                    : modo === "nueva-clave"
                    ? "Guardar nueva contraseña"
                    : "Crear mi cuenta"}
                </button>
              </div>
            </form>

            {modo === "olvide" ? (
              <div style={{ marginTop: 22, fontSize: 13, color: "#616161", display: "flex", flexDirection: "column", gap: 4 }}>
                <span>¿Has perdido el acceso al correo electrónico?</span>
                <div>
                  <button type="button" className="auth-link" onClick={() => cambiarModo("recuperar-correo")}>
                    Recuperar cuenta <span className="auth-flecha">→</span>
                  </button>
                </div>
              </div>
            ) : null}

            {modo === "correo" ? (
              <>
                <div className="auth-divisor">o</div>

                <button type="button" className="auth-btn-secundario" onClick={alEntrarBiometrico} disabled={enviando}>
                  {ultimoMetodo === "passkey" ? <span className="auth-etiqueta-pill">Último uso</span> : null}
                  <IconoBiometrico />
                  Iniciar sesión con llave de acceso / biométrico
                </button>

                <div className="auth-social-fila">
                  <button type="button" className="auth-social-btn" onClick={alEntrarConGoogle} disabled={enviando}>
                    {ultimoMetodo === "google" ? <span className="auth-etiqueta-pill">Último uso</span> : null}
                    <IconoGoogle />
                    Google
                  </button>
                  <button type="button" className="auth-social-btn" onClick={() => cambiarModo("codigo")} disabled={enviando}>
                    {ultimoMetodo === "codigo" ? <span className="auth-etiqueta-pill">Último uso</span> : null}
                    <Icono nombre="llave" tam={15} />
                    Código al correo
                  </button>
                </div>

                <div style={{ marginTop: 22, fontSize: 13, color: "#616161", display: "flex", alignItems: "center", gap: 6 }}>
                  <span>¿Primera vez en HeadQuarters?</span>
                  <button type="button" className="auth-link" onClick={() => cambiarModo("registro")}>
                    Empezar <span className="auth-flecha">→</span>
                  </button>
                </div>
              </>
            ) : null}

            {modo === "codigo" || modo === "registro" ? (
              <div style={{ marginTop: 22, fontSize: 13, color: "#616161", display: "flex", alignItems: "center", gap: 6 }}>
                <span>{modo === "registro" ? "¿Ya tienes cuenta?" : "¿Prefieres entrar con contraseña?"}</span>
                <button type="button" className="auth-link" onClick={() => cambiarModo("correo")}>
                  Iniciar sesión <span className="auth-flecha">→</span>
                </button>
              </div>
            ) : null}

            {!supabaseActivo ? (
              <div style={{ borderTop: "1px solid #ececec", marginTop: 20, paddingTop: 16 }}>
                <div style={{ fontSize: 12, color: "#707070", marginBottom: 8 }}>Acceso rápido de prueba:</div>
                <div className="pila" style={{ gap: 6 }}>
                  {CUENTAS_DEMO.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      id={`demo-${c.id}`}
                      onClick={() => entrarDemo(c.id)}
                      className="lista-item"
                      style={{ border: "1px solid #e5e5e5", borderRadius: 10, padding: "8px 12px", background: "#fff", cursor: "pointer", textAlign: "left" }}
                    >
                      <span className="avatar" style={{ background: colorDe(c.nombre), width: 26, height: 26 }}>{iniciales(c.nombre)}</span>
                      <div className="crece">
                        <div className="fuerte chico">{c.nombre}</div>
                        <div className="chico tenue">{c.rol}</div>
                      </div>
                      <span className="chico num suave">{dinero(c.bankroll)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </main>

      <footer className="auth-pie">
        HeadQuarters (HQ) · Acceso privado del equipo
      </footer>
    </div>
  );
}
