"use client";

// Contexto de sesión de HeadQuarters (HQ).
// - Conecta con Supabase Auth cuando .env.local tiene las claves.
// - Si Supabase aún no está configurado, permite probar el sistema completo de sesiones
//   independientes (Samuel, Rafa, Italo) con números propios distintos por usuario.
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { MOVIMIENTOS } from "@/lib/demo";

const STORAGE_SESION = "hq_sesion_demo";
const STORAGE_ALCANCE = "hq_alcance";

// Perfiles de ejemplo para probar sesiones independientes sin configurar Supabase todavía.
// Cada socio tiene su propio bankroll, multiplicador de apuesta y porcentaje de picks que decide tomar.
export const CUENTAS_DEMO = [
  { id: "samuel", nombre: "Samuel", correo: "samuel@hq.equipo", rol: "Socio · Dashboard", bankroll: 4200, factorStake: 1.0, filtroModulo: 1 },
  { id: "rafa", nombre: "Rafa", correo: "rafa@hq.equipo", rol: "Socio · Analista", bankroll: 8650, factorStake: 1.8, filtroModulo: 2 },
  { id: "italo", nombre: "Italo", correo: "italo@hq.equipo", rol: "Socio · Copytrading", bankroll: 7871.25, factorStake: 1.4, filtroModulo: 3 },
];

const SesionContext = createContext(null);

export function SesionProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);
  // Por defecto "personal" ("Mi cuenta"), con botón para cambiar a "equipo" ("Todo el equipo").
  const [alcance, setAlcanceState] = useState("personal");

  useEffect(() => {
    const guardado = typeof window !== "undefined" ? localStorage.getItem(STORAGE_ALCANCE) : null;
    if (guardado === "personal" || guardado === "equipo") setAlcanceState(guardado);

    if (SUPABASE_ACTIVO && supabase) {
      supabase.auth.getSession().then(({ data }) => {
        const u = data?.session?.user;
        if (u) {
          setUsuario({
            id: u.id,
            nombre: u.user_metadata?.nombre || u.email.split("@")[0],
            correo: u.email,
            rol: "Miembro",
            bankroll: 4200,
            factorStake: 1,
            filtroModulo: 1,
            real: true,
          });
        }
        setCargando(false);
      });
      const { data: sub } = supabase.auth.onAuthStateChange((_ev, sesion) => {
        const u = sesion?.user;
        setUsuario(
          u
            ? {
                id: u.id,
                nombre: u.user_metadata?.nombre || u.email.split("@")[0],
                correo: u.email,
                rol: "Miembro",
                bankroll: 4200,
                factorStake: 1,
                filtroModulo: 1,
                real: true,
              }
            : null
        );
      });
      return () => sub?.subscription?.unsubscribe();
    } else {
      const demo = typeof window !== "undefined" ? localStorage.getItem(STORAGE_SESION) : null;
      if (demo) {
        try {
          setUsuario(JSON.parse(demo));
        } catch {}
      }
      setCargando(false);
    }
  }, []);

  const setAlcance = (nuevo) => {
    setAlcanceState(nuevo);
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_ALCANCE, nuevo);
  };

  const iniciarSesion = async ({ correo, password, cuentaDemoId }) => {
    if (SUPABASE_ACTIVO && supabase && !cuentaDemoId) {
      const { error } = await supabase.auth.signInWithPassword({ email: correo, password });
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    }
    const elegida =
      CUENTAS_DEMO.find((c) => c.id === cuentaDemoId) ||
      CUENTAS_DEMO.find((c) => c.correo.toLowerCase() === String(correo || "").trim().toLowerCase()) ||
      {
        id: "personal",
        nombre: (correo || "Usuario").split("@")[0],
        correo: correo || "usuario@hq.equipo",
        rol: "Socio",
        bankroll: 3500,
        factorStake: 1,
        filtroModulo: 1,
      };
    setUsuario(elegida);
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_SESION, JSON.stringify(elegida));
    return { ok: true };
  };

  const registrar = async ({ nombre, correo, password }) => {
    if (SUPABASE_ACTIVO && supabase) {
      const { error } = await supabase.auth.signUp({
        email: correo,
        password,
        options: { data: { nombre } },
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true, aviso: "Cuenta creada. Si Supabase pide confirmar tu correo, revisa tu bandeja." };
    }
    const nueva = {
      id: "u-" + Date.now(),
      nombre: nombre || correo.split("@")[0],
      correo,
      rol: "Socio",
      bankroll: 2500,
      factorStake: 1,
      filtroModulo: 1,
    };
    setUsuario(nueva);
    if (typeof window !== "undefined") localStorage.setItem(STORAGE_SESION, JSON.stringify(nueva));
    return { ok: true };
  };

  const cerrarSesion = async () => {
    if (SUPABASE_ACTIVO && supabase) await supabase.auth.signOut();
    if (typeof window !== "undefined") localStorage.removeItem(STORAGE_SESION);
    setUsuario(null);
  };

  // Calcula los movimientos visibles según el alcance ("Mi cuenta" vs "Todo el equipo").
  // En "Mi cuenta", cada socio ve SOLO las apuestas en las que entró y el monto exacto que decidió meter.
  const datosVista = useMemo(() => {
    if (alcance === "equipo" || !usuario) {
      const cerradas = MOVIMIENTOS.filter((m) => !["Pendiente", "Abierta"].includes(m.estado));
      const apostado = cerradas.reduce((a, m) => a + m.stake, 0);
      const beneficio = cerradas.reduce((a, m) => a + m.resultado, 0);
      return {
        movimientos: MOVIMIENTOS,
        pendientes: MOVIMIENTOS.filter((m) => ["Pendiente", "Abierta"].includes(m.estado)),
        beneficio: Math.round(beneficio * 100) / 100,
        apostado: Math.round(apostado * 100) / 100,
        roi: apostado ? beneficio / apostado : 0,
        acierto: cerradas.filter((m) => m.resultado > 0).length / Math.max(1, cerradas.length),
        bankroll: CUENTAS_DEMO.reduce((a, c) => a + c.bankroll, 0),
        esPersonal: false,
      };
    }

    const f = usuario.factorStake || 1;
    const mod = usuario.filtroModulo || 1;
    const propios = MOVIMIENTOS.filter((m, idx) => (idx + mod) % 3 !== 0).map((m) => ({
      ...m,
      stake: Math.round(m.stake * f * 100) / 100,
      resultado: Math.round(m.resultado * f * 100) / 100,
    }));
    const cerradas = propios.filter((m) => !["Pendiente", "Abierta"].includes(m.estado));
    const apostado = cerradas.reduce((a, m) => a + m.stake, 0);
    const beneficio = cerradas.reduce((a, m) => a + m.resultado, 0);
    return {
      movimientos: propios,
      pendientes: propios.filter((m) => ["Pendiente", "Abierta"].includes(m.estado)),
      beneficio: Math.round(beneficio * 100) / 100,
      apostado: Math.round(apostado * 100) / 100,
      roi: apostado ? beneficio / apostado : 0,
      acierto: cerradas.filter((m) => m.resultado > 0).length / Math.max(1, cerradas.length),
      bankroll: usuario.bankroll || 4200,
      esPersonal: true,
    };
  }, [alcance, usuario]);

  return (
    <SesionContext.Provider
      value={{
        usuario,
        cargando,
        alcance,
        setAlcance,
        iniciarSesion,
        registrar,
        cerrarSesion,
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
