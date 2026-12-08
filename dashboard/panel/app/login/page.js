"use client";

// INICIO DE SESIÓN — HeadQuarters (HQ)
// Estética limpia estilo Shopify 2026 con los 3 modos reales de Supabase Auth:
//   1) Correo + contraseña
//   2) Código de verificación de 6 dígitos enviado al correo (OTP)
//   3) Crear cuenta nueva (pantalla dedicada de confirmación)
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import FondoParticulas from "@/components/FondoParticulas";
import Icono from "@/components/Icono";
import { CUENTAS_DEMO, useSesion } from "@/components/SesionContext";
import { colorDe, dinero, iniciales } from "@/lib/formato";

export default function Login() {
  const router = useRouter();
  const { usuario, iniciarSesion, enviarCodigoCorreo, verificarCodigoCorreo, registrar, supabaseActivo } = useSesion();
  const [modo, setModo] = useState("login"); // "login" | "codigo" | "registro"
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [codigo, setCodigo] = useState("");
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [cuentaCreadaCorreo, setCuentaCreadaCorreo] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (usuario) router.replace("/");
  }, [usuario, router]);

  const cambiarModo = (nuevoModo) => {
    setModo(nuevoModo);
    setError("");
    setAviso("");
    setCodigoEnviado(false);
  };

  const enviar = async (e) => {
    e.preventDefault();
    setError("");
    setAviso("");
    setEnviando(true);

    let res;
    if (modo === "codigo") {
      if (!codigoEnviado) {
        res = await enviarCodigoCorreo(correo);
        setEnviando(false);
        if (!res.ok) return setError(res.error || "No se pudo enviar el código.");
        setCodigoEnviado(true);
        return setAviso(res.aviso);
      }
      res = await verificarCodigoCorreo({ correo, codigo });
    } else if (modo === "login") {
      res = await iniciarSesion({ correo, password });
    } else {
      res = await registrar({ nombre, correo, password });
    }

    setEnviando(false);
    if (!res.ok) return setError(res.error || "No se pudo iniciar sesión.");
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
      : "Iniciar sesión";

  const subtitulo =
    modo === "registro"
      ? "Empieza en HeadQuarters con tu cuenta personal"
      : modo === "codigo"
      ? "Te enviaremos un código de 6 dígitos a tu correo"
      : "Continuar a HeadQuarters";

  return (
    <div className="auth-fondo">
      <FondoParticulas />
      <header className="auth-marca">
        <div className="auth-marca-izq">
          <span className="auth-logo">
            <Icono nombre="rayo" tam={15} />
          </span>
          <span>HeadQuarters</span>
        </div>
        {!supabaseActivo ? (
          <span className="insignia info">Modo demo</span>
        ) : null}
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
                  cambiarModo("login");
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

              {modo !== "codigo" ? (
                <div>
                  <label className="auth-etiqueta" htmlFor="login-pass">Contraseña</label>
                  <input
                    id="login-pass"
                    className="auth-input"
                    name={modo === "registro" ? "new-password" : "password"}
                    type="password"
                    autoComplete={modo === "registro" ? "new-password" : "current-password"}
                    required
                    minLength={6}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              ) : codigoEnviado ? (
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

              <button id="login-submit" type="submit" disabled={enviando} className="auth-btn-primario" style={{ marginTop: 2 }}>
                {enviando
                  ? "Procesando…"
                  : modo === "codigo"
                  ? codigoEnviado
                    ? "Verificar código y entrar"
                    : "Enviar código al correo"
                  : modo === "login"
                  ? "Continuar con correo"
                  : "Crear mi cuenta"}
              </button>
            </form>

            <div className="auth-divisor">o</div>

            {modo === "codigo" ? (
              <button type="button" className="auth-btn-secundario" onClick={() => cambiarModo("login")}>
                <Icono nombre="llave" tam={15} />
                Entrar con contraseña
              </button>
            ) : (
              <button type="button" className="auth-btn-secundario" onClick={() => cambiarModo("codigo")}>
                <span className="auth-etiqueta-pill">Sin contraseña</span>
                <Icono nombre="llave" tam={15} />
                Entrar con código al correo
              </button>
            )}

            <div style={{ marginTop: 22, fontSize: 13, color: "#616161", display: "flex", alignItems: "center", gap: 6 }}>
              {modo === "registro" ? (
                <>
                  <span>¿Ya tienes cuenta?</span>
                  <button type="button" className="auth-link" onClick={() => cambiarModo("login")}>
                    Iniciar sesión →
                  </button>
                </>
              ) : (
                <>
                  <span>¿Nuevo en HeadQuarters?</span>
                  <button type="button" className="auth-link" onClick={() => cambiarModo("registro")}>
                    Crear cuenta →
                  </button>
                </>
              )}
            </div>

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
