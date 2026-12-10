// Espejo en vivo: partidos que manda la extensión de Chrome «HQ Espejo» (dashboard/extension_espejo)
// desde Flashscore y WhoScored a Supabase (tabla espejo_partidos, dashboard/supabase/espejo_hq.sql).
// Solo se leen con sesión. La extensión escribe con una llave que se crea aquí (crearCodigoExtension).
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";

export const ESPEJO_ACTIVO = SUPABASE_ACTIVO;

export async function leerEspejo({ horas = 36 } = {}) {
  if (!SUPABASE_ACTIVO || !supabase) return { ok: false, demo: true, partidos: [] };
  const desde = new Date(Date.now() - horas * 3600e3).toISOString();
  const { data, error } = await supabase
    .from("espejo_partidos")
    .select("*")
    .gte("actualizado", desde)
    .order("actualizado", { ascending: false })
    .limit(200);
  if (error) return { ok: false, error: error.message, partidos: [] };
  return { ok: true, partidos: data || [] };
}

/** Cambios al instante (Realtime). Devuelve la función para cortar la escucha. */
export function escucharEspejo(alCambiar) {
  if (!SUPABASE_ACTIVO || !supabase) return () => {};
  const canal = supabase
    .channel("espejo-hq-vivo")
    .on("postgres_changes", { event: "*", schema: "public", table: "espejo_partidos" }, (payload) => alCambiar(payload))
    .subscribe();
  return () => supabase.removeChannel(canal);
}

/** Crea una llave nueva y arma el código que se pega en la extensión («HQESPEJO1.…»). */
export async function crearCodigoExtension(nombre) {
  if (!SUPABASE_ACTIVO || !supabase) return { ok: false, error: "HQ no está conectado a Supabase." };
  const { data, error } = await supabase.rpc("espejo_crear_llave", { p_nombre: nombre || "" });
  if (error) return { ok: false, error: error.message };
  const datos = {
    u: process.env.NEXT_PUBLIC_SUPABASE_URL,
    k: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    l: data,
    n: nombre || "",
    h: typeof window !== "undefined" ? window.location.origin : "",
  };
  const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(datos)))).replace(/\+/g, "-").replace(/\//g, "_");
  return { ok: true, codigo: `HQESPEJO1.${b64}` };
}

export const FUENTES = { flashscore: "Flashscore", whoscored: "WhoScored" };

export const textoFase = (p) =>
  p.fase === "en_vivo" ? p.minuto || "En vivo"
  : p.fase === "descanso" ? "Descanso"
  : p.fase === "final" ? "Final"
  : p.fase === "aplazado" ? "Aplazado"
  : p.fase === "por_empezar" ? "Por empezar"
  : p.estado || "—";

/** Segundos desde la última lectura: si pasa de 3 min la pestaña seguramente está cerrada. */
export const segundosDesde = (iso) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));

/** Número de un valor de estadística («361 (85%)» → 361, «43%» → 43, «-» → 0). */
export function numero(v) {
  const m = String(v == null ? "" : v).replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : 0;
}
