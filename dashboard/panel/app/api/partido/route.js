// API de la Jugada del día: tarjeta + ficha del partido desde ESPN (gratis, sin clave).
//   GET /api/partido?local=…&visitante=…&fecha=AAAA-MM-DD&tipo=over&linea=2.5  → tarjeta del partido
//   GET /api/partido?dia=AAAA-MM-DD                                             → partidos de fútbol de ESE día (para elegir)
// Solo recibe equipos, fecha y mercado. Nunca recibe lo que se navega en el mini navegador.
import { partidoVivo, partidosDelDia } from "@/lib/partido_espn";

export const dynamic = "force-dynamic";

const corto = (v) => String(v || "").slice(0, 80);

export async function GET(req) {
  const q = new URL(req.url).searchParams;
  const dia = q.get("dia");
  if (dia) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return Response.json({ ok: false, motivo: "fecha no válida" }, { status: 400 });
    try {
      return Response.json({ ok: true, partidos: await partidosDelDia(dia) });
    } catch (e) {
      return Response.json({ ok: false, motivo: `ESPN no responde (${e.name})` });
    }
  }
  const j = { local: corto(q.get("local")), visitante: corto(q.get("visitante")), fecha: corto(q.get("fecha")),
    tipo: corto(q.get("tipo")), linea: corto(q.get("linea")) };
  return Response.json(await partidoVivo(j));
}
