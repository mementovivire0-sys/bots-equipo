"use client";

// Contexto de sesión y datos reales de HeadQuarters (HQ).
// - Con Supabase configurado (.env.local / Vercel): usa Auth real (contraseña o código OTP al correo)
//   y guarda/lee perfiles y participaciones reales en Supabase.
// - Sin Supabase configurado: funciona en modo demo completo guardando entradas y bankroll en localStorage
//   separados por socio (Samuel, Rafa, Italo).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { MOVIMIENTOS } from "@/lib/demo";

const STORAGE_SESION = "hq_sesion_demo";
const STORAGE_ALCANCE = "hq_alcance";
const STORAGE_ENTRADAS_DEMO = "hq_entradas_demo_v1";
const STORAGE_BANKROLL_DEMO = "hq_bankroll_demo_v1";

export const CUENTAS_DEMO = [
  { id: "samuel", nombre: "Samuel", correo: "samuel@hq.equipo", rol: "Socio · Dashboard", bankroll: 4200, factorStake: 1.0, filtroModulo: 1 },
  { id: "rafa", nombre: "Rafa", correo: "rafa@hq.equipo", rol: "Socio · Analista", bankroll: 8650, factorStake: 1.8, filtroModulo: 2 },
  { id: "italo", nombre: "Italo", correo: "italo@hq.equipo", rol: "Socio · Copytrading", bankroll: 7871.25, factorStake: 1.4, filtroModulo: 3 },
];

const SesionContext = createContext(null);

function calcularResultado(estado, monto, cuota) {
  const m = Number(monto) || 0;
  const c = Number(cuota) || 2;
  if (estado === "Ganada" || estado === "Cerrada en ganancia") return Math.round(m * (c - 1) * 100) / 100;
  if (estado === "Perdida" || estado === "Cerrada en pérdida") return -Math.round(m * 100) / 100;
  return 0;
}

function filaSupabaseAMovimiento(fila, nombresPorId) {
  return {
    id: fila.movimiento_ref || "#" + String(fila.id).slice(0, 6).toUpperCase(),
    dbId: fila.id,
    numero: fila.id,
    usuarioId: fila.usuario_id,
    socio: nombresPorId[fila.usuario_id] || "Socio",
    tipo: fila.tipo || "Apuesta",
    fecha: fila.creado_en,
    fuente: fila.fuente || "Manual",
    titulo: fila.titulo,
    detalle: fila.detalle || "",
    casa: fila.casa || "Bet365",
    cuota: fila.cuota_tomada != null ? Number(fila.cuota_tomada) : null,
    stake: Number(fila.monto_apostado) || 0,
    veredicto: fila.veredicto || "BUENA",
    estado: fila.estado || "Pendiente",
    resultado: Number(fila.resultado) || 0,
    esReal: true,
  };
}

export function SesionProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [alcance, setAlcanceState] = useState("personal");
  const [entradasReales, setEntradasReales] = useState([]);
  const [perfilesEquipo, setPerfilesEquipo] = useState([]);
  const [entradasDemoExtra, setEntradasDemoExtra] = useState({});
  const [bankrollDemoOverride, setBankrollDemoOverride] = useState({});

  const cargarDatosSupabase = useCallback(async (user) => {
    if (!SUPABASE_ACTIVO || !supabase || !user) return;
    let { data: perf } = await supabase.from("perfiles").select("id, nombre, bankroll_inicial, moneda");
    let listaPerfiles = perf || [];
    let miPerfil = listaPerfiles.find((p) => p.id === user.id);
    if (!miPerfil) {
      const { data: creado } = await supabase
        .from("perfiles")
        .upsert({ id: user.id, nombre: user.nombre || "Socio" }, { onConflict: "id" })
        .select("id, nombre, bankroll_inicial, moneda")
        .maybeSingle();
      if (creado) {
        miPerfil = creado;
        listaPerfiles = [...listaPerfiles, creado];
      }
    }
    const { data: parts } = await supabase
      .from("participaciones")
      .select("*")
      .order("creado_en", { ascending: false })
      .limit(200);
    setPerfilesEquipo(listaPerfiles);
    const nombres = Object.fromEntries(listaPerfiles.map((p) => [p.id, p.nombre]));
    if (miPerfil) {
      setUsuario((prev) => (prev ? { ...prev, nombre: miPerfil.nombre, bankroll: Number(miPerfil.bankroll_inicial) } : prev));
    }
    setEntradasReales((parts || []).map((f) => filaSupabaseAMovimiento(f, nombres)));
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const guardado = localStorage.getItem(STORAGE_ALCANCE);
      if (guardado === "personal" || guardado === "equipo") setAlcanceState(guardado);
      try { setEntradasDemoExtra(JSON.parse(localStorage.getItem(STORAGE_ENTRADAS_DEMO) || "{}")); } catch {}
      try { setBankrollDemoOverride(JSON.parse(localStorage.getItem(STORAGE_BANKROLL_DEMO) || "{}")); } catch {}
    }

    if (SUPABASE_ACTIVO && supabase) {
      const armarUsuario = (u) =>
        u
          ? {
              id: u.id,
              nombre: u.user_metadata?.nombre || u.email.split("@")[0],
              correo: u.email,
              rol: "Socio",
              bankroll: 1000,
              real: true,
            }
          : null;

      supabase.auth.getSession().then(async ({ data }) => {
        const u = armarUsuario(data?.session?.user);
        setUsuario(u);
        if (u) await cargarDatosSupabase(u);
        setCargando(false);
      });
      const { data: sub } = supabase.auth.onAuthStateChange(async (_ev, sesion) => {
        const u = armarUsuario(sesion?.user);
        setUsuario(u);
        if (u) await cargarDatosSupabase(u);
        else setEntradasReales([]);
      });
      return () => sub?.subscription?.unsubscribe();
    } else {
      const demo = typeof window !== "undefined" ? localStorage.getItem(STORAGE_SESION) : null;
      if (demo) {
        try { setUsuario(JSON.parse(demo)); } catch {}
      }
      setCargando(false);
    }
  }, [cargarDatosSupabase]);

  const setAlcance = (nuevo) => {
    setAlcanceState(nuevo);
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_ALCANCE, nuevo);
  };

  const iniciarSesion = async ({ correo, password, cuentaDemoId }) => {
    const emailLimpio = String(correo || "").trim();
    if (SUPABASE_ACTIVO && supabase && !cuentaDemoId) {
      const { error } = await supabase.auth.signInWithPassword({ email: emailLimpio, password });
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    }
    const elegida =
      CUENTAS_DEMO.find((c) => c.id === cuentaDemoId) ||
      CUENTAS_DEMO.find((c) => c.correo.toLowerCase() === emailLimpio.toLowerCase()) ||
      { id: "personal", nombre: (emailLimpio || "Usuario").split("@")[0], correo: emailLimpio || "usuario@hq.equipo", rol: "Socio", bankroll: 3500, factorStake: 1, filtroModulo: 1 };
    setUsuario(elegida);
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_SESION, JSON.stringify(elegida));
    return { ok: true };
  };

  const enviarCodigoCorreo = async (correo) => {
    const emailLimpio = String(correo || "").trim();
    if (!SUPABASE_ACTIVO || !supabase) {
      return { ok: true, aviso: "Modo demo: usa cualquier código de 6 dígitos (ej. 123456) para entrar." };
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: emailLimpio,
      options: typeof window !== "undefined" ? { emailRedirectTo: `${window.location.origin}/login` } : undefined,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, aviso: `Enviamos un código de verificación a ${emailLimpio}.` };
  };

  const verificarCodigoCorreo = async ({ correo, codigo }) => {
    const emailLimpio = String(correo || "").trim();
    const tokenLimpio = String(codigo || "").trim();
    if (!SUPABASE_ACTIVO || !supabase) {
      return iniciarSesion({ correo: emailLimpio });
    }
    const { error } = await supabase.auth.verifyOtp({ email: emailLimpio, token: tokenLimpio, type: "email" });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const registrar = async ({ nombre, correo, password }) => {
    const emailLimpio = String(correo || "").trim();
    const nombreLimpio = String(nombre || "").trim();
    if (SUPABASE_ACTIVO && supabase) {
      const { error } = await supabase.auth.signUp({
        email: emailLimpio,
        password,
        options: {
          data: { nombre: nombreLimpio || emailLimpio.split("@")[0] },
          ...(typeof window !== "undefined" ? { emailRedirectTo: `${window.location.origin}/login` } : {}),
        },
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true, aviso: "Cuenta creada. Revisa tu correo para verificar tu cuenta y entrar." };
    }
    const nueva = { id: "u-" + Date.now(), nombre: nombreLimpio || emailLimpio.split("@")[0], correo: emailLimpio, rol: "Socio", bankroll: 2500, factorStake: 1, filtroModulo: 1 };
    setUsuario(nueva);
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_SESION, JSON.stringify(nueva));
    return { ok: true };
  };

  const cerrarSesion = async () => {
    if (SUPABASE_ACTIVO && supabase) await supabase.auth.signOut();
    if (typeof window !== "undefined") localStorage.removeItem(STORAGE_SESION);
    setUsuario(null);
  };

  const iniciarConGoogle = async () => {
    if (!SUPABASE_ACTIVO || !supabase) {
      return { ok: false, error: "Google OAuth requiere Supabase activo." };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: typeof window !== "undefined" ? { redirectTo: `${window.location.origin}/` } : undefined,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  const enviarRestablecimiento = async (correo) => {
    const emailLimpio = String(correo || "").trim();
    if (!emailLimpio) return { ok: false, error: "Escribe tu correo electrónico." };
    if (!SUPABASE_ACTIVO || !supabase) {
      return { ok: true, aviso: `Modo demo: enviamos instrucciones de restablecimiento a ${emailLimpio}.` };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(emailLimpio, {
      redirectTo: typeof window !== "undefined" ? `${window.location.origin}/login?modo=nueva-clave` : undefined,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, aviso: `Enviamos las instrucciones para restablecer tu contraseña a ${emailLimpio}.` };
  };

  const actualizarContrasena = async (nuevaPassword) => {
    if (!nuevaPassword || nuevaPassword.length < 6) {
      return { ok: false, error: "La nueva contraseña debe tener al menos 6 caracteres." };
    }
    if (!SUPABASE_ACTIVO || !supabase) {
      return { ok: true, aviso: "Contraseña actualizada (modo demo)." };
    }
    const { error } = await supabase.auth.updateUser({ password: nuevaPassword });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  };

  // Registrar una nueva entrada personal (guarda en Supabase o en localStorage en demo)
  const registrarEntrada = async ({ titulo, tipo = "Apuesta", detalle = "", fuente = "Manual", casa = "Bet365", monto, cuota, veredicto = "BUENA", notas = "" }) => {
    if (!usuario) return { ok: false, error: "Inicia sesión primero." };
    const montoNum = Number(monto);
    const cuotaNum = cuota ? Number(cuota) : null;
    if (!titulo?.trim() || !montoNum || montoNum <= 0) return { ok: false, error: "Escribe el evento y un monto mayor a 0." };

    if (SUPABASE_ACTIVO && supabase) {
      const { error } = await supabase.from("participaciones").insert({
        usuario_id: usuario.id,
        tipo,
        titulo: titulo.trim(),
        detalle: detalle.trim(),
        fuente: fuente.trim() || "Manual",
        casa: casa.trim() || "Bet365",
        veredicto,
        monto_apostado: montoNum,
        cuota_tomada: cuotaNum,
        estado: tipo === "Operación" ? "Abierta" : "Pendiente",
        resultado: 0,
        notas: notas.trim() || null,
      });
      if (error) return { ok: false, error: error.message };
      await cargarDatosSupabase(usuario);
      return { ok: true };
    }

    const nueva = {
      id: "#" + (1200 + Math.floor(Math.random() * 800)),
      dbId: "demo-" + Date.now(),
      numero: Date.now(),
      usuarioId: usuario.id,
      socio: usuario.nombre,
      tipo,
      fecha: new Date().toISOString(),
      fuente: fuente.trim() || "Manual",
      titulo: titulo.trim(),
      detalle: detalle.trim() || (cuotaNum ? `@${cuotaNum}` : "Entrada manual"),
      casa: casa.trim() || "Bet365",
      cuota: cuotaNum,
      stake: montoNum,
      veredicto,
      estado: tipo === "Operación" ? "Abierta" : "Pendiente",
      resultado: 0,
      esPropiaDemo: true,
    };
    setEntradasDemoExtra((prev) => {
      const next = { ...prev, [usuario.id]: [nueva, ...(prev[usuario.id] || [])] };
      if (typeof window !== "undefined") localStorage.setItem(STORAGE_ENTRADAS_DEMO, JSON.stringify(next));
      return next;
    });
    return { ok: true };
  };

  // Marcar resultado de una entrada (Ganada / Perdida / Nula / Pendiente)
  const marcarResultado = async (movimiento, nuevoEstado) => {
    const res = calcularResultado(nuevoEstado, movimiento.stake, movimiento.cuota);
    if (SUPABASE_ACTIVO && supabase && movimiento.dbId) {
      const { error } = await supabase
        .from("participaciones")
        .update({ estado: nuevoEstado, resultado: res })
        .eq("id", movimiento.dbId);
      if (!error) await cargarDatosSupabase(usuario);
      return { ok: !error, error: error?.message };
    }
    if (!usuario) return { ok: false };
    setEntradasDemoExtra((prev) => {
      const lista = (prev[usuario.id] || []).map((x) => (x.dbId === movimiento.dbId ? { ...x, estado: nuevoEstado, resultado: res } : x));
      const next = { ...prev, [usuario.id]: lista };
      if (typeof window !== "undefined") localStorage.setItem(STORAGE_ENTRADAS_DEMO, JSON.stringify(next));
      return next;
    });
    return { ok: true };
  };

  // Actualizar bankroll inicial del usuario activo
  const actualizarBankroll = async (nuevoMonto) => {
    const val = Number(nuevoMonto);
    if (!usuario || Number.isNaN(val) || val < 0) return { ok: false, error: "Monto inválido." };
    if (SUPABASE_ACTIVO && supabase) {
      const { error } = await supabase.from("perfiles").update({ bankroll_inicial: val }).eq("id", usuario.id);
      if (error) return { ok: false, error: error.message };
      await cargarDatosSupabase(usuario);
      return { ok: true };
    }
    setBankrollDemoOverride((prev) => {
      const next = { ...prev, [usuario.id]: val };
      if (typeof window !== "undefined") localStorage.setItem(STORAGE_BANKROLL_DEMO, JSON.stringify(next));
      return next;
    });
    return { ok: true };
  };

  // Vista consolidada (Mi cuenta vs Todo el equipo)
  const datosVista = useMemo(() => {
    if (SUPABASE_ACTIVO && usuario) {
      const lista = alcance === "personal" ? entradasReales.filter((e) => e.usuarioId === usuario.id) : entradasReales;
      const cerradas = lista.filter((m) => !["Pendiente", "Abierta"].includes(m.estado));
      const apostado = cerradas.reduce((a, m) => a + m.stake, 0);
      const beneficio = cerradas.reduce((a, m) => a + m.resultado, 0);
      const bankrollBase =
        alcance === "personal"
          ? usuario.bankroll || 1000
          : perfilesEquipo.reduce((a, p) => a + (Number(p.bankroll_inicial) || 0), 0) || (usuario.bankroll || 1000);
      return {
        movimientos: lista,
        pendientes: lista.filter((m) => ["Pendiente", "Abierta"].includes(m.estado)),
        beneficio: Math.round(beneficio * 100) / 100,
        apostado: Math.round(apostado * 100) / 100,
        roi: apostado ? beneficio / apostado : 0,
        acierto: cerradas.filter((m) => m.resultado > 0).length / Math.max(1, cerradas.length),
        bankrollInicial: bankrollBase,
        bankroll: Math.round((bankrollBase + beneficio) * 100) / 100,
        esPersonal: alcance === "personal",
      };
    }

    // Modo demo: combina entradas creadas por el usuario en localStorage + datos demo por socio
    const todasExtras = Object.values(entradasDemoExtra).flat();
    if (alcance === "equipo" || !usuario) {
      const lista = [...todasExtras, ...MOVIMIENTOS];
      const cerradas = lista.filter((m) => !["Pendiente", "Abierta"].includes(m.estado));
      const apostado = cerradas.reduce((a, m) => a + m.stake, 0);
      const beneficio = cerradas.reduce((a, m) => a + m.resultado, 0);
      const bk = CUENTAS_DEMO.reduce((a, c) => a + (bankrollDemoOverride[c.id] ?? c.bankroll), 0);
      return {
        movimientos: lista,
        pendientes: lista.filter((m) => ["Pendiente", "Abierta"].includes(m.estado)),
        beneficio: Math.round(beneficio * 100) / 100,
        apostado: Math.round(apostado * 100) / 100,
        roi: apostado ? beneficio / apostado : 0,
        acierto: cerradas.filter((m) => m.resultado > 0).length / Math.max(1, cerradas.length),
        bankrollInicial: bk,
        bankroll: Math.round((bk + beneficio) * 100) / 100,
        esPersonal: false,
      };
    }

    const f = usuario.factorStake || 1;
    const mod = usuario.filtroModulo || 1;
    const propiosDemo = MOVIMIENTOS.filter((_, idx) => (idx + mod) % 3 !== 0).map((m) => ({
      ...m,
      stake: Math.round(m.stake * f * 100) / 100,
      resultado: Math.round(m.resultado * f * 100) / 100,
    }));
    const lista = [...(entradasDemoExtra[usuario.id] || []), ...propiosDemo];
    const cerradas = lista.filter((m) => !["Pendiente", "Abierta"].includes(m.estado));
    const apostado = cerradas.reduce((a, m) => a + m.stake, 0);
    const beneficio = cerradas.reduce((a, m) => a + m.resultado, 0);
    const bk = bankrollDemoOverride[usuario.id] ?? (usuario.bankroll || 4200);
    return {
      movimientos: lista,
      pendientes: lista.filter((m) => ["Pendiente", "Abierta"].includes(m.estado)),
      beneficio: Math.round(beneficio * 100) / 100,
      apostado: Math.round(apostado * 100) / 100,
      roi: apostado ? beneficio / apostado : 0,
      acierto: cerradas.filter((m) => m.resultado > 0).length / Math.max(1, cerradas.length),
      bankrollInicial: bk,
      bankroll: Math.round((bk + beneficio) * 100) / 100,
      esPersonal: true,
    };
  }, [alcance, usuario, entradasReales, perfilesEquipo, entradasDemoExtra, bankrollDemoOverride]);

  return (
    <SesionContext.Provider
      value={{
        usuario,
        cargando,
        alcance,
        setAlcance,
        iniciarSesion,
        iniciarConGoogle,
        enviarCodigoCorreo,
        verificarCodigoCorreo,
        enviarRestablecimiento,
        actualizarContrasena,
        registrar,
        cerrarSesion,
        registrarEntrada,
        marcarResultado,
        actualizarBankroll,
        supabaseActivo: SUPABASE_ACTIVO,
        datosVista,
      }}
    >
      {children}
    </SesionContext.Provider>
  );
}

export function useSesion() {
  const ctx = useContext(SesionContext);
  if (!ctx) throw new Error("useSesion debe usarse dentro de SesionProvider");
  return ctx;
}
