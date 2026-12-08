"use client";

// INFORMES (Shopify: Reports) — lista de informes agrupados por categoría.
import Tabla from "@/components/Tabla";
import { Boton, Insignia, Pagina } from "@/components/ui";
import { INFORMES, AHORA } from "@/lib/demo";
import { hace } from "@/lib/formato";

const filas = INFORMES.map((x, i) => ({ ...x, id: "i" + i }));
const grupos = [...new Set(INFORMES.map((x) => x.grupo))];

export default function Informes() {
  return (
    <Pagina titulo="Informes" volver="/analitica" ancho="ancha" acciones={<Boton tipo="primario" icono="mas">Nuevo informe</Boton>}>
      <Tabla
        id="tabla-informes"
        filas={filas}
        buscarEn={["nombre", "grupo"]}
        accionesMasivas={["Exportar CSV", "Programar envío"]}
        pestanas={[{ titulo: "Todos" }, ...grupos.map((g) => ({ titulo: g, filtro: (x) => x.grupo === g }))]}
        columnas={[
          { clave: "nombre", titulo: "Informe", render: (x) => <span className="enlace">{x.nombre}</span> },
          { clave: "grupo", titulo: "Categoría", render: (x) => <Insignia>{x.grupo}</Insignia> },
          { clave: "actualizado", titulo: "Datos actualizados", render: (x) => <span className="suave">{hace(x.actualizado, AHORA)}</span> },
          { clave: "autor", titulo: "Creado por", render: () => <span className="suave">Panel</span>, ordenable: false },
        ]}
      />
    </Pagina>
  );
}
