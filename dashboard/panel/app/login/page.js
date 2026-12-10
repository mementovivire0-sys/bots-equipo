"use client";

// INICIO DE SESIÓN Y REGISTRO — HeadQuarters (HQ)
// Flujo completo estilo Shopify en 2 pasos:
//   - Login Paso 1 ("correo"): correo + Continuar, Código al correo (OTP), Google OAuth y Empezar ->
//   - Login Paso 2 ("password"): correo en caja gris + Cambiar, contraseña con botón ojo y ¿Olvidaste tu contraseña?
//   - Registro Paso 1 ("registro-correo"): título blanco fuera de la tarjeta + correo + Continuar + Google
//   - Registro Paso 2 ("registro"): correo en caja gris + Nombre/Apellidos + contraseña con ojo y barra de fuerza (min 8)
//   - Recuperación ("olvide", "recuperar-correo", "nueva-clave")
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import FondoParticulas from "@/components/FondoParticulas";
import Icono from "@/components/Icono";
import LogoHQ from "@/components/LogoHQ";
import { CUENTAS_DEMO, useSesion } from "@/components/SesionContext";
import { colorDe, dinero, iniciales } from "@/lib/formato";
import { alternarSonidos, sonidoEntrar, sonidoExito, sonidoPaso, sonidosActivos } from "@/lib/sonidos";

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

function IconoCorreo() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="4.5" width="19" height="15" rx="3" />
      <path d="M3.5 6.5 12 13l8.5-6.5" />
    </svg>
  );
}

function calcularFuerza(clave) {
  if (!clave) return { pct: 4, color: "#111111", texto: "Debe tener al menos 8 caracteres." };
  let pts = 0;
  if (clave.length >= 8) pts += 1;
  if (clave.length >= 12) pts += 1;
  if (/[A-Z]/.test(clave) && /[a-z]/.test(clave)) pts += 1;
  if (/[0-9]/.test(clave) || /[^A-Za-z0-9]/.test(clave)) pts += 1;

  if (clave.length < 8) {
    return { pct: Math.max(12, clave.length * 4), color: "#111111", texto: "Debe tener al menos 8 caracteres." };
  }
  if (pts <= 2) return { pct: 55, color: "#f59e0b", texto: "Contraseña aceptable — agrega números o mayúsculas." };
  if (pts === 3) return { pct: 80, color: "#10b981", texto: "Buena contraseña." };
  return { pct: 100, color: "#158052", texto: "Contraseña segura." };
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

  // "correo" | "password" | "codigo" | "registro-correo" | "registro" | "olvide" | "recuperar-correo" | "nueva-clave"
  const [modo, setModo] = useState("correo");
  const [nombre, setNombre] = useState("");
  const [apellidos, setApellidos] = useState("");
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
  const [saliendo, setSaliendo] = useState(false);
  const saliendoRef = useRef(false);
  const [conSonido, setConSonido] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setConSonido(sonidosActivos());
    const guardado = localStorage.getItem(STORAGE_ULTIMO_METODO);
    if (guardado) setUltimoMetodo(guardado);
    const params = new URLSearchParams(window.location.search);
    if (params.get("modo") === "nueva-clave") {
      setModo("nueva-clave");
    }
  }, []);

  const entrarConZoom = () => {
    if (saliendoRef.current || saliendo) return;
    saliendoRef.current = true;
    setSaliendo(true);
    sonidoEntrar();
    setTimeout(() => router.replace("/"), 270);
  };

  useEffect(() => {
    if (usuario && modo !== "nueva-clave" && !saliendoRef.current) {
      entrarConZoom();
    }
  }, [usuario, modo]);

  const guardarUltimoMetodo = (metodo) => {
    setUltimoMetodo(metodo);
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_ULTIMO_METODO, metodo);
  };

  const cambiarModo = (nuevoModo) => {
    sonidoPaso();
    setModo(nuevoModo);
    setError("");
    setAviso("");
    setMostrarPass(false);
    if (nuevoModo !== "codigo") setCodigoEnviado(false);
  };

  const alEntrarConGoogle = async () => {
    sonidoPaso();
    setError("");
    setAviso("");
    setEnviando(true);
    guardarUltimoMetodo("google");
    const res = await iniciarConGoogle();
    setEnviando(false);
    if (!res.ok) {
      setError(
        res.error?.toLowerCase().includes("provider is not enabled")
          ? "Google todavía no está activado en Supabase (Authentication → Providers → Google)."
          : res.error || "No se pudo iniciar sesión con Google."
      );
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

    if (modo === "registro-correo") {
      if (!correo.trim()) return setError("Escribe tu correo electrónico.");
      cambiarModo("registro");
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
        sonidoExito();
        setCodigoEnviado(true);
        return setAviso(res.aviso);
      }
      res = await verificarCodigoCorreo({ correo, codigo });
    } else if (modo === "registro") {
      guardarUltimoMetodo("correo");
      const nombreCompleto = [nombre.trim(), apellidos.trim()].filter(Boolean).join(" ");
      res = await registrar({ nombre: nombreCompleto, correo, password });
    } else if (modo === "olvide") {
      res = await enviarRestablecimiento(correo);
      setEnviando(false);
      if (!res.ok) return setError(res.error || "No se pudo enviar el correo de restablecimiento.");
      sonidoExito();
      return setAviso(res.aviso);
    } else if (modo === "nueva-clave") {
      res = await actualizarContrasena(password);
      setEnviando(false);
      if (!res.ok) return setError(res.error || "No se pudo actualizar la contraseña.");
      sonidoExito();
      setPassword("");
      setAviso("¡Contraseña actualizada! Ya puedes entrar a HeadQuarters.");
      setTimeout(() => entrarConZoom(), 700);
      return;
    }

    setEnviando(false);
    if (!res?.ok) return setError(res?.error || "No se pudo iniciar sesión.");
    if (modo === "registro" && res.aviso) {
      sonidoExito();
      setCuentaCreadaCorreo(correo.trim());
      setPassword("");
      return;
    }
    if (res.aviso) {
      sonidoExito();
      setAviso(res.aviso);
    } else {
      entrarConZoom();
    }
  };

  const entrarDemo = async (id) => {
    await iniciarSesion({ cuentaDemoId: id });
    entrarConZoom();
  };

  const esFlujoRegistro = modo === "registro-correo" || modo === "registro";
  const fuerza = calcularFuerza(password);
  const registroListo = Boolean(nombre.trim() && correo.trim() && password.length >= 8);

  const titulo =
    modo === "codigo"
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
    modo === "codigo"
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
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {!supabaseActivo ? <span className="insignia info">Modo demo</span> : null}
          <button
            type="button"
            className="auth-sonido-btn"
            aria-label={conSonido ? "Silenciar sonidos" : "Activar sonidos"}
            title={conSonido ? "Silenciar sonidos" : "Activar sonidos"}
            onClick={() => setConSonido(alternarSonidos())}
          >
            <Icono nombre={conSonido ? "sonido" : "silencio"} tam={15} />
            <span>{conSonido ? "Sonido" : "Silencio"}</span>
          </button>
        </div>
      </header>

      <div style={{ width: "min(100%, 440px)", margin: "auto 0", position: "relative", zIndex: 1 }}>
        {esFlujoRegistro && !cuentaCreadaCorreo ? (
          <div className="auth-reg-cab">
            <h1 className="auth-reg-titulo">Únete a HeadQuarters</h1>
            <p className="auth-reg-sub">Tu cuenta privada del equipo · Bankroll y entradas propias</p>
          </div>
        ) : null}

        <main className={`auth-tarjeta aparecer ${saliendo ? "saliendo" : ""}`} style={{ margin: 0, width: "100%" }}>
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
                  className="auth-btn-pill"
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
              {!esFlujoRegistro ? (
                <div style={{ marginBottom: 22 }}>
                  <h1 className="auth-titulo">{titulo}</h1>
                  <p className="auth-subtitulo">{subtitulo}</p>
                </div>
              ) : null}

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

              {/* Caja gris de correo seleccionado (en Login Paso 2, Olvidé y Registro Paso 2) */}
              {(modo === "password" || modo === "olvide" || modo === "registro") && correo.trim() ? (
                <div className="auth-correo-caja" style={modo === "registro" ? { borderRadius: 12, background: "#eef1f2", border: 0 } : undefined}>
                  <div style={{ minWidth: 0 }}>
                    {modo === "registro" ? (
                      <div style={{ fontSize: 11, color: "#616161", marginBottom: 2 }}>Correo electrónico</div>
                    ) : null}
                    <div className="auth-correo-texto" title={correo.trim()}>{correo.trim()}</div>
                  </div>
                  <button
                    type="button"
                    className="auth-link"
                    style={{ flexShrink: 0, color: modo === "registro" ? "#111111" : undefined }}
                    onClick={() => cambiarModo(modo === "registro" ? "registro-correo" : "correo")}
                  >
                    {modo === "registro" ? "Cambiar" : "Cambiar correo electrónico"}
                  </button>
                </div>
              ) : null}

              {modo === "registro" ? (
                <div style={{ fontSize: 15, fontWeight: 600, color: "#111111", marginBottom: 12 }}>
                  Crea tu cuenta
                </div>
              ) : null}

              <form key={modo} className="pila" style={{ gap: 14 }} onSubmit={enviar} autoComplete="on">
                {modo === "registro" ? (
                  <div className="auth-fila-2">
                    <input
                      id="login-nombre"
                      className="auth-input"
                      name="given-name"
                      autoComplete="given-name"
                      required
                      placeholder="Nombre"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                    />
                    <input
                      id="login-apellidos"
                      className="auth-input"
                      name="family-name"
                      autoComplete="family-name"
                      placeholder="Apellidos"
                      value={apellidos}
                      onChange={(e) => setApellidos(e.target.value)}
                    />
                  </div>
                ) : null}

                {modo === "correo" || modo === "registro-correo" || modo === "codigo" || ((modo === "olvide" || modo === "registro") && !correo.trim()) ? (
                  <div>
                    <label className="auth-etiqueta" htmlFor="login-correo">Correo electrónico</label>
                    <input
                      id="login-correo"
                      className="auth-input"
                      name="email"
                      type="email"
                      autoComplete={esFlujoRegistro ? "email" : "username"}
                      required
                      placeholder="tu@correo.com"
                      value={correo}
                      onChange={(e) => setCorreo(e.target.value)}
                    />
                  </div>
                ) : null}

                {modo === "password" || modo === "registro" || modo === "nueva-clave" ? (
                  <div>
                    {modo !== "registro" ? (
                      <label className="auth-etiqueta" htmlFor="login-pass">
                        {modo === "nueva-clave" ? "Nueva contraseña" : "Contraseña"}
                      </label>
                    ) : null}
                    <div className="auth-pass-wrap">
                      <input
                        id="login-pass"
                        className="auth-input"
                        name={modo === "registro" || modo === "nueva-clave" ? "new-password" : "password"}
                        type={mostrarPass ? "text" : "password"}
                        autoComplete={modo === "registro" || modo === "nueva-clave" ? "new-password" : "current-password"}
                        required
                        minLength={modo === "registro" ? 8 : 6}
                        placeholder={modo === "registro" ? "Crea una contraseña" : "••••••••"}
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
                    {modo === "registro" ? (
                      <>
                        <div className="auth-fuerza-pista">
                          <div
                            className="auth-fuerza-relleno"
                            style={{ width: `${fuerza.pct}%`, backgroundColor: fuerza.color }}
                          />
                        </div>
                        <div style={{ fontSize: 12, color: "#616161", marginTop: 6 }}>{fuerza.texto}</div>
                      </>
                    ) : null}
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
                  <button
                    id="login-submit"
                    type="submit"
                    disabled={enviando || (modo === "registro" && !registroListo)}
                    className={esFlujoRegistro ? "auth-btn-pill" : "auth-btn-primario"}
                  >
                    {enviando
                      ? "Procesando…"
                      : modo === "correo" || modo === "registro-correo"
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
                      : "Crear cuenta"}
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

                  <button type="button" className="auth-btn-secundario" onClick={() => cambiarModo("codigo")} disabled={enviando}>
                    {ultimoMetodo === "codigo" ? (
                      <span className="auth-etiqueta-pill">Último uso</span>
                    ) : (
                      <span className="auth-etiqueta-pill neutra">Sin contraseña</span>
                    )}
                    <IconoCorreo />
                    Entrar con código al correo
                  </button>

                  <button
                    type="button"
                    className="auth-btn-secundario"
                    style={{ marginTop: 10 }}
                    onClick={alEntrarConGoogle}
                    disabled={enviando}
                  >
                    {ultimoMetodo === "google" ? <span className="auth-etiqueta-pill">Último uso</span> : null}
                    <IconoGoogle />
                    Continuar con Google
                  </button>

                  <div style={{ marginTop: 22, fontSize: 13, color: "#616161", display: "flex", alignItems: "center", gap: 6 }}>
                    <span>¿Primera vez en HeadQuarters?</span>
                    <button type="button" className="auth-link" onClick={() => cambiarModo("registro-correo")}>
                      Empezar <span className="auth-flecha">→</span>
                    </button>
                  </div>
                </>
              ) : null}

              {modo === "registro-correo" ? (
                <>
                  <div className="auth-divisor">o</div>
                  <button type="button" className="auth-btn-secundario" onClick={alEntrarConGoogle} disabled={enviando}>
                    <IconoGoogle />
                    Continuar con Google
                  </button>
                  <div style={{ marginTop: 22, fontSize: 13, color: "#616161", textAlign: "center" }}>
                    ¿Ya tienes una cuenta de HeadQuarters?{" "}
                    <button type="button" className="auth-link" onClick={() => cambiarModo("correo")}>
                      Iniciar sesión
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
      </div>

      <footer className="auth-pie">
        <span>HeadQuarters (HQ) · Acceso privado del equipo</span>
        <span className="auth-pie-enlaces">
          <a href="/privacidad">Privacidad</a>
          <span aria-hidden="true">·</span>
          <a href="/terminos">Términos</a>
        </span>
      </footer>
    </div>
  );
}
