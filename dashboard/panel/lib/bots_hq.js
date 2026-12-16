// Cliente ligero de Supabase para el puente en tiempo real entre los bots y HeadQuarters.
// Lee public.bots_estado, public.bots_grupos_config, public.senales_hq y public.bots_comandos.
import { supabase, SUPABASE_ACTIVO } from "@/lib/supabase";

export function esBotVivo(ultimoLatidoIso, ventanaSegundos = 180) {
  if (!ultimoLatidoIso) return false;
  const ts = Date.parse(ultimoLatidoIso);
  if (Number.isNaN(ts)) return false;
  return (Date.now() - ts) / 1000 <= ventanaSegundos;
}

export async function cargarEstadoBots() {
  if (!SUPABASE_ACTIVO || !supabase) {
    return { ok: false, bots: [], comandos: [], gruposConfig: {}, gruposError: false };
  }
  const [{ data: bots, error: e1 }, { data: comandos, error: e2 }, { data: gCfg, error: e3 }] = await Promise.all([
    supabase.from("bots_estado").select("*").order("actualizado_en", { ascending: false }),
    supabase.from("bots_comandos").select("*").order("creado_en", { ascending: false }).limit(15),
    supabase.from("bots_grupos_config").select("bot_id, grupos_ids"),
  ]);
  if (e1 || e2) {
    return {
      ok: false,
      error: (e1 || e2)?.message || "Error leyendo bots",
      bots: [],
      comandos: [],
      gruposConfig: {},
      gruposError: Boolean(e3),
    };
  }
  const gruposConfig = {};
  if (!e3) {
    for (const row of gCfg || []) {
      gruposConfig[row.bot_id] = Array.isArray(row.grupos_ids) ? row.grupos_ids.map(Number).filter(Number.isFinite) : [];
    }
  }
  return {
    ok: true,
    bots: bots || [],
    comandos: comandos || [],
    gruposConfig,
    gruposError: Boolean(e3),
    gruposErrorMensaje: e3?.message || "",
  };
}

export async function guardarGruposBot({ botId, gruposIds, usuario }) {
  if (!SUPABASE_ACTIVO || !supabase) {
    return { ok: false, error: "Supabase no está configurado." };
  }
  if (!usuario?.id) {
    return { ok: false, error: "Inicia sesión para editar los grupos del bot." };
  }
  const limpios = Array.from(new Set((gruposIds || []).map(Number).filter(Number.isFinite)));
  const { error } = await supabase.from("bots_grupos_config").upsert(
    {
      bot_id: botId,
      grupos_ids: limpios,
      actualizado_por: usuario.id,
      actualizado_en: new Date().toISOString(),
    },
    { onConflict: "bot_id" }
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true, gruposIds: limpios };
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

export async function cargarOrdenesBoleto(usuarioId = null, limite = 20) {
  if (!SUPABASE_ACTIVO || !supabase) return { ok: false, ordenes: [] };
  let uid = usuarioId;
  let lim = limite;
  if (typeof usuarioId === "number") {
    lim = usuarioId;
    uid = null;
  }
  let query = supabase
    .from("ordenes_boleto")
    .select("*")
    .order("creado_en", { ascending: false })
    .limit(lim);
  if (uid) {
    query = query.eq("usuario_id", uid);
  }
  const { data, error } = await query;
  if (error) return { ok: false, error: error.message, ordenes: [] };
  return { ok: true, ordenes: data || [] };
}

export async function enviarOrdenBoleto({ usuario, senalId, casa = "KingDeportes", evento, seleccion, deporte = "", cuotaEsperada = null, monto }) {
  if (!SUPABASE_ACTIVO || !supabase) {
    return { ok: false, error: "Supabase no está configurado en este entorno." };
  }
  if (!usuario?.id) {
    return { ok: false, error: "Inicia sesión para preparar boletos." };
  }
  const montoNum = Number(monto);
  if (!montoNum || montoNum <= 0) {
    return { ok: false, error: "Escribe un monto mayor a 0." };
  }
  const { data, error } = await supabase
    .from("ordenes_boleto")
    .insert({
      usuario_id: usuario.id,
      usuario_nombre: usuario.nombre || usuario.correo || "Socio",
      senal_id: senalId || null,
      casa,
      evento,
      seleccion,
      deporte,
      cuota_esperada: cuotaEsperada != null ? Number(cuotaEsperada) : null,
      monto: montoNum,
      estado: "pendiente",
      mensaje_estado:
        casa === "Cloudbet"
          ? "Buscando partido exacto vía API de Cloudbet…"
          : "Esperando a tu asistente local de KingDeportes…",
    })
    .select("*")
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, orden: data };
}

export async function actualizarEstadoOrdenBoleto({ ordenId, estado, mensajeEstado = "" }) {
  if (!SUPABASE_ACTIVO || !supabase || !ordenId) return { ok: false };
  const { error } = await supabase
    .from("ordenes_boleto")
    .update({
      estado,
      mensaje_estado: mensajeEstado,
      actualizado_en: new Date().toISOString(),
    })
    .eq("id", ordenId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

