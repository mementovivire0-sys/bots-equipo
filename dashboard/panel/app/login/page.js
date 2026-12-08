"use client";

// INICIO DE SESIÓN — HeadQuarters (HQ)
// Pantalla limpia estilo Shopify 2026: correo + contraseña (Supabase Auth) y acceso rápido demo si aún no se configura .env.local.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Icono from "@/components/Icono";
import { CUENTAS_DEMO, useSesion } from "@/components/SesionContext";
import { colorDe, dinero, iniciales } from "@/lib/formato";

export default function Login() {
  const router = useRouter();
  const { usuario, iniciarSesion, registrar, supabaseActivo } = useSesion();
  const [modo, setModo] = useState("login"); // "login" | "registro"
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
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
    const res =
      modo === "login"
        ? await iniciarSesion({ correo, password })
        : await registrar({ nombre, correo, password });
    setEnviando(false);
    if (!res.ok) return setError(res.error || "No se pudo iniciar sesión.");
    if (res.aviso) setAviso(res.aviso);
    else router.replace("/");
  };

  const entrarDemo = async (id) => {
    await iniciarSesion({ cuentaDemoId: id });
    router.replace("/");
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0b0b0b",
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
    >
      <div
        className="tarjeta aparecer"
        style={{
          width: "min(100%, 420px)",
          borderRadius: 20,
          border: "1px solid #242424",
          boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
        }}
      >
        <div className="tarjeta-cuerpo pila" style={{ padding: 28, gap: 20 }}>
          {/* Marca */}
          <div className="fila entre">
            <div className="fila" style={{ gap: 10 }}>
              <span className="logo-marca" style={{ width: 32, height: 32, borderRadius: 9 }}>
                <Icono nombre="rayo" tam={17} />
              </span>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.02em" }}>HeadQuarters</div>
                <div className="chico suave">Acceso independiente por socio</div>
              </div>
            </div>
            <span className={`insignia ${supabaseActivo ? "exito" : "info"}`}>
              {supabaseActivo ? "Supabase" : "Modo demo"}
            </span>
          </div>

          {/* Pestañas Login / Crear cuenta */}
          <div className="fila" style={{ background: "var(--superficie-hundida)", padding: 3, borderRadius: 999 }}>
            <button
              type="button"
              className={`pestana ${modo === "login" ? "activa" : ""}`}
              style={{ flex: 1 }}
              onClick={() => { setModo("login"); setError(""); }}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              className={`pestana ${modo === "registro" ? "activa" : ""}`}
              style={{ flex: 1 }}
              onClick={() => { setModo("registro"); setError(""); }}
            >
              Crear cuenta
            </button>
          </div>

          {error ? <div className="banner critico">{error}</div> : null}
          {aviso ? <div className="banner exito">{aviso}</div> : null}

          <form className="pila" style={{ gap: 12 }} onSubmit={enviar}>
            {modo === "registro" ? (
              <div>
                <label className="etiqueta" htmlFor="login-nombre">Tu nombre</label>
                <div className="campo">
                  <input
                    id="login-nombre"
                    required
                    placeholder="Ej. Samuel"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                  />
                </div>
              </div>
            ) : null}

            <div>
              <label className="etiqueta" htmlFor="login-correo">Correo electrónico</label>
              <div className="campo">
                <input
                  id="login-correo"
                  type="email"
                  required
                  placeholder="tu@correo.com"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="etiqueta" htmlFor="login-pass">Contraseña</label>
              <div className="campo">
                <input
                  id="login-pass"
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <button
              id="login-submit"
              type="submit"
              disabled={enviando}
              className="boton primario"
              style={{ height: 38, width: "100%", marginTop: 4, fontSize: 13 }}
            >
              {enviando ? "Entrando…" : modo === "login" ? "Entrar a HeadQuarters" : "Crear mi cuenta"}
            </button>
          </form>

          {/* Acceso rápido de prueba cuando Supabase aún no está configurado en .env.local */}
          {!supabaseActivo ? (
            <div style={{ borderTop: "1px solid var(--borde)", paddingTop: 16 }}>
              <div className="chico suave" style={{ marginBottom: 10 }}>
                Acceso rápido (sesiones independientes de prueba):
              </div>
              <div className="pila" style={{ gap: 6 }}>
                {CUENTAS_DEMO.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    id={`demo-${c.id}`}
                    onClick={() => entrarDemo(c.id)}
                    className="lista-item"
                    style={{
                      border: "1px solid var(--borde)",
                      borderRadius: 10,
                      padding: "8px 12px",
                      background: "#fff",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span className="avatar" style={{ background: colorDe(c.nombre), width: 26, height: 26 }}>
                      {iniciales(c.nombre)}
                    </span>
                    <div className="crece">
                      <div className="fuerte chico">{c.nombre}</div>
                      <div className="chico tenue">{c.rol}</div>
                    </div>
                    <span className="chico num suave">{dinero(c.bankroll)}</span>
                  </button>
                ))}
              </div>
              <p className="chico tenue" style={{ marginTop: 10 }}>
                Para activar auth real, pega tus claves de Supabase en <span className="codigo">.env.local</span> y corre <span className="codigo">dashboard/supabase/schema.sql</span>.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
