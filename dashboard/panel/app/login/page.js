"use client";

// INICIO DE SESIÓN — HeadQuarters (HQ)
// Soporta 3 modos reales con Supabase Auth:
//   1) Correo + contraseña
//   2) Código de verificación de 6 dígitos enviado al correo (OTP)
//   3) Crear cuenta nueva (envía correo de verificación automáticamente)
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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

  return (
    <div style={{ minHeight: "100vh", background: "#0b0b0b", display: "grid", placeItems: "center", padding: 20 }}>
      <div className="tarjeta aparecer" style={{ width: "min(100%, 440px)", borderRadius: 20, border: "1px solid #242424", boxShadow: "0 24px 60px rgba(0,0,0,0.45)" }}>
        <div className="tarjeta-cuerpo pila" style={{ padding: 28, gap: 18 }}>
          <div className="fila entre">
            <div className="fila" style={{ gap: 10 }}>
              <span className="logo-marca" style={{ width: 32, height: 32, borderRadius: 9 }}>
                <Icono nombre="rayo" tam={17} />
              </span>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.02em" }}>HeadQuarters</div>
                <div className="chico suave">Sesiones independientes por socio</div>
              </div>
            </div>
            <span className={`insignia ${supabaseActivo ? "exito" : "info"}`}>
              {supabaseActivo ? "Supabase activo" : "Modo demo"}
            </span>
          </div>

          {cuentaCreadaCorreo ? (
            <div className="pila" style={{ gap: 16, padding: "10px 4px 4px", textAlign: "center", alignItems: "center" }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "50%",
                  background: "var(--exito-fondo)",
                  color: "var(--exito-texto)",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <Icono nombre="check" tam={22} />
              </div>
              <div className="pila" style={{ gap: 6 }}>
                <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em" }}>¡Revisa tu correo!</div>
                <p className="suave" style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>
                  Creamos tu cuenta y enviamos un enlace de confirmación a:
                </p>
                <div
                  style={{
                    margin: "6px auto 0",
                    padding: "6px 14px",
                    borderRadius: 999,
                    background: "var(--superficie-hundida)",
                    border: "1px solid var(--borde)",
                    fontSize: 13,
                    fontWeight: 600,
                    wordBreak: "break-all",
                  }}
                >
                  {cuentaCreadaCorreo}
                </div>
                <p className="chico tenue" style={{ margin: "6px 0 0", lineHeight: 1.5 }}>
                  Abre el enlace desde tu bandeja de entrada (o Spam) para activar tu sesión en HeadQuarters.
                </p>
              </div>
              <div className="pila" style={{ width: "100%", gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="boton primario"
                  style={{ height: 38, width: "100%", fontSize: 13 }}
                  onClick={() => {
                    setCuentaCreadaCorreo("");
                    setModo("login");
                    setError("");
                    setAviso("");
                  }}
                >
                  Ir a iniciar sesión
                </button>
                <button
                  type="button"
                  className="boton"
                  style={{ height: 36, width: "100%", fontSize: 12 }}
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
              <div className="fila" style={{ background: "var(--superficie-hundida)", padding: 3, borderRadius: 999 }}>
                {[
                  ["login", "Contraseña"],
                  ["codigo", "Código al correo"],
                  ["registro", "Crear cuenta"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`pestana ${modo === id ? "activa" : ""}`}
                    style={{ flex: 1, fontSize: 11 }}
                    onClick={() => { setModo(id); setError(""); setAviso(""); setCodigoEnviado(false); }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {error ? <div className="banner critico" style={{ lineHeight: 1.5, padding: "12px 14px" }}>{error}</div> : null}
              {aviso ? <div className="banner exito" style={{ lineHeight: 1.5, padding: "12px 14px" }}>{aviso}</div> : null}

              <form key={modo} className="pila" style={{ gap: 12 }} onSubmit={enviar} autoComplete="on">
            {modo === "registro" ? (
              <div>
                <label className="etiqueta" htmlFor="login-nombre">Tu nombre</label>
                <div className="campo">
                  <input id="login-nombre" name="name" autoComplete="name" required placeholder="Ej. Samuel" value={nombre} onChange={(e) => setNombre(e.target.value)} />
                </div>
              </div>
            ) : null}

            <div>
              <label className="etiqueta" htmlFor="login-correo">Correo electrónico</label>
              <div className="campo">
                <input
                  id="login-correo"
                  name="email"
                  type="email"
                  autoComplete={modo === "registro" ? "email" : "username"}
                  required
                  placeholder="tu@correo.com"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                />
              </div>
            </div>

            {modo !== "codigo" ? (
              <div>
                <label className="etiqueta" htmlFor="login-pass">Contraseña</label>
                <div className="campo">
                  <input
                    id="login-pass"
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
              </div>
            ) : codigoEnviado ? (
              <div>
                <label className="etiqueta" htmlFor="login-codigo">Código de verificación (6 dígitos)</label>
                <div className="campo">
                  <input
                    id="login-codigo"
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
              </div>
            ) : null}

            <button id="login-submit" type="submit" disabled={enviando} className="boton primario" style={{ height: 38, width: "100%", marginTop: 4, fontSize: 13 }}>
              {enviando
                ? "Procesando…"
                : modo === "codigo"
                ? codigoEnviado
                  ? "Verificar código y entrar"
                  : "Enviar código a mi correo"
                : modo === "login"
                ? "Entrar a HeadQuarters"
                : "Crear mi cuenta"}
              </button>
            </form>
            </>
          )}

          {!supabaseActivo ? (
            <div style={{ borderTop: "1px solid var(--borde)", paddingTop: 14 }}>
              <div className="chico suave" style={{ marginBottom: 8 }}>Acceso rápido de prueba:</div>
              <div className="pila" style={{ gap: 6 }}>
                {CUENTAS_DEMO.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    id={`demo-${c.id}`}
                    onClick={() => entrarDemo(c.id)}
                    className="lista-item"
                    style={{ border: "1px solid var(--borde)", borderRadius: 10, padding: "8px 12px", background: "#fff", cursor: "pointer", textAlign: "left" }}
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
        </div>
      </div>
    </div>
  );
}
