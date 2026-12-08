// Cliente de Supabase para HeadQuarters (HQ).
// Si todavía no existen NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local,
// devuelve null y el panel funciona en modo demo sin romperse.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const SUPABASE_ACTIVO = Boolean(url && anonKey);

export const supabase = SUPABASE_ACTIVO ? createClient(url, anonKey) : null;
