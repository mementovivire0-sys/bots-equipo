// Jugadas que sube el lector de WhatsApp (bots/lector_jugadas) a Supabase (tabla jugadas_hq).
// Solo se leen con la sesión de un manager. Sin Supabase (modo demo) devuelve lista vacía.
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";
import { MERCADOS } from "@/lib/mercados";

export const HQ_ACTIVO = SUPABASE_ACTIVO;

export async function leerJugadas({ desde, hasta } = {}) {
  if (!SUPABASE_ACTIVO || !supabase) return { ok: false, demo: true, jugadas: [] };
  let q = supabase.from("jugadas_hq").select("*").order("fecha_partido", { ascending: false }).order("creada", { ascending: false });
  if (desde) q = q.gte("fecha_partido", desde);
  if (hasta) q = q.lte("fecha_partido", hasta);
  const { data, error } = await q.limit(5000);
  if (error) return { ok: false, error: error.message, jugadas: [] };
  return { ok: true, jugadas: data || [] };
}

/** Enlace temporal (1 h) a la captura privada. */
export async function urlCaptura(ruta) {
  if (!ruta || !supabase) return "";
  const { data } = await supabase.storage.from("capturas-jugadas").createSignedUrl(ruta, 3600);
  return (data && data.signedUrl) || "";
}

/** Revisión de un manager: estado («verificada» / «descartada») o resultado corregido. */
export async function revisarJugada(id, cambios, usuarioId) {
  if (!supabase) return { ok: false };
  const { error } = await supabase.from("jugadas_hq").update({ ...cambios, revisada_por: usuarioId || null }).eq("id", id);
  return { ok: !error, error: error && error.message };
}

export const textoTipo = (j) => {
  const m = MERCADOS.find((x) => x.tipo === j.tipo);
  if (!m) return j.mercado || "Otro";
  return m.linea && j.linea != null ? m.texto.replace("…", String(j.linea)) : m.texto;
};

/** Grupo de mercado para las estadísticas (over 2.5 y over 1.5 van por separado). */
export const grupoMercado = (j) => (j.tipo === "over" || j.tipo === "under") && j.linea != null ? textoTipo(j) : textoTipo({ tipo: j.tipo });

/**
 * % de acierto. Solo cuentan las «verificadas» ya resueltas: acierto = ganadas / (ganadas + perdidas)
 * (las nulas se devuelven el dinero y no cuentan).
 */
export function estadisticas(jugadas, clave) {
  const grupos = new Map();
  for (const j of jugadas) {
    if (j.estado !== "verificada") continue;
    const k = clave(j) || "—";
    const g = grupos.get(k) || { grupo: k, total: 0, ganadas: 0, perdidas: 0, nulas: 0, pendientes: 0 };
    g.total++;
    if (j.resultado === "ganada") g.ganadas++;
    else if (j.resultado === "perdida") g.perdidas++;
    else if (j.resultado === "nula") g.nulas++;
    else g.pendientes++;
    grupos.set(k, g);
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, id: g.grupo, acierto: g.ganadas + g.perdidas ? g.ganadas / (g.ganadas + g.perdidas) : null }))
    .sort((a, b) => b.total - a.total);
}

export const porcentaje = (x) => (x == null ? "—" : `${Math.round(x * 100)} %`);
