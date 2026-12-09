// Cliente ligero de Supabase para el puente en tiempo real entre los bots (Opción B) y HeadQuarters.
// Lee public.bots_estado, public.senales_hq y public.bots_comandos, y envía comandos permitidos.
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";

export function esBotVivo(ultimoLatidoIso, ventanaSegundos = 180) {
  if (!ultimoLatidoIso) return false;
  const ts = Date.parse(ultimoLatidoIso);
  if (Number.isNaN(ts)) return false;
  return (Date.now() - ts) / 1000 <= ventanaSegundos;
}

export async function cargarEstadoBots() {
  if (!SUPABASE_ACTIVO || !supabase) return { ok: false, bots: [], comandos: [] };
  const [{ data: bots, error: e1 }, { data: comandos, error: e2 }] = await Promise.all([
    supabase.from("bots_estado").select("*").order("actualizado_en", { ascending: false }),
    supabase.from("bots_comandos").select("*").order("creado_en", { ascending: false }).limit(15),
  ]);
  if (e1 || e2) {
    return { ok: false, error: (e1 || e2)?.message || "Error leyendo bots", bots: [], comandos: [] };
  }
  return { ok: true, bots: bots || [], comandos: comandos || [] };
}

export async function cargarSenalesReales(limite = 60) {
  if (!SUPABASE_ACTIVO || !supabase) return { ok: false, senales: [] };
  const { data, error } = await supabase
    .from("senales_hq")
    .select("*")
    .order("creado_en", { ascending: false })
    .limit(limite);
  if (error) return { ok: false, error: error.message, senales: [] };
  return { ok: true, senales: data || [] };
}

export async function enviarComandoBot({ botId, comando, usuario, payload = {} }) {
  if (!SUPABASE_ACTIVO || !supabase) {
    return { ok: false, error: "Supabase no está configurado en este entorno." };
  }
  if (!usuario?.id) {
    return { ok: false, error: "Inicia sesión para enviar comandos al bot." };
  }
  const { error } = await supabase.from("bots_comandos").insert({
    bot_id: botId,
    comando,
    payload,
    solicitado_por: usuario.id,
    solicitado_por_nombre: usuario.nombre || usuario.correo || "Socio",
    estado: "pendiente",
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
