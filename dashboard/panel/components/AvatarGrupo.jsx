// Avatar visual para cada grupo de Telegram o Pick Propio IA en HeadQuarters.
// Prioridad:
//   1. avatarUrl subido automáticamente por el bot desde Telegram (Supabase Storage)
//   2. Foto oficial guardada en public/avatares/ para grupos conocidos
//   3. Logo oficial HQ sobre degradado esmeralda para Picks Propios IA
//   4. Iniciales con color consistente (Miniatura)
import LogoHQ from "./LogoHQ";
import { Miniatura } from "./ui";

function avatarLocalDe(nombre) {
  const n = String(nombre || "").toLowerCase();
  if (n.includes("tipsanalistas")) return "/avatares/tipsanalistas.jpg";
  if (n.includes("grupo vip diciembre")) return "/avatares/grupo-vip-diciembre.jpg";
  return null;
}

export default function AvatarGrupo({ origen, nombre, avatarUrl, grande = false }) {
  const tam = grande ? 44 : 34;

  if (origen === "propio" || String(nombre || "").toLowerCase().includes("picks propios")) {
    return (
      <span
        className={`miniatura ${grande ? "grande" : ""}`}
        title="Pick propio generado por la IA de HeadQuarters"
        style={{
          background: "linear-gradient(135deg, #064e3b, #10b981)",
          borderColor: "transparent",
          display: "inline-grid",
          placeItems: "center",
          flexShrink: 0,
        }}
      >
        <LogoHQ tam={grande ? 28 : 22} />
      </span>
    );
  }

  const src = avatarUrl || avatarLocalDe(nombre);
  if (src) {
    return (
      <img
        src={src}
        alt={nombre || "Grupo"}
        width={tam}
        height={tam}
        style={{
          width: tam,
          height: tam,
          borderRadius: 10,
          objectFit: "cover",
          border: "1px solid rgba(0, 0, 0, 0.08)",
          flexShrink: 0,
          display: "block",
        }}
      />
    );
  }

  return <Miniatura texto={nombre} grande={grande} />;
}
