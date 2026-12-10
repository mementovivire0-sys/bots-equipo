"use client";

// Tabla índice al estilo Shopify: pestañas arriba, buscador, orden por columna, selección múltiple y paginación.
// Uso (desde una página "use client"):
//   <Tabla filas={...} columnas={[{ clave, titulo, render?, derecha?, ordenable? }]}
//          pestanas={[{ titulo, filtro: (fila) => bool }]} buscarEn={["campo1","campo2"]}
//          enlace={(fila) => "/ruta/" + fila.id} accionesMasivas={["Pausar", "Exportar"]} />
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Icono from "./Icono";

export default function Tabla({
  filas,
  columnas,
  pestanas = [{ titulo: "Todas" }],
  buscarEn = [],
  enlace,
  porPagina = 15,
  accionesMasivas = ["Exportar"],
  textoVacio = "No hay nada que mostrar con estos filtros.",
  id = "tabla",
}) {
  const router = useRouter();
  const [pestana, setPestana] = useState(0);
  const [buscando, setBuscando] = useState(false);
  const [texto, setTexto] = useState("");
  const [orden, setOrden] = useState(null); // { clave, asc }
  const [pagina, setPagina] = useState(0);
  const [seleccion, setSeleccion] = useState(() => new Set());
  const [aviso, setAviso] = useState("");

  const visibles = useMemo(() => {
    let lista = filas;
    const f = pestanas[pestana]?.filtro;
    if (f) lista = lista.filter(f);
    const t = texto.trim().toLowerCase();
    if (t) lista = lista.filter((fila) => buscarEn.some((c) => String(fila[c] ?? "").toLowerCase().includes(t)));
    if (orden) {
      lista = [...lista].sort((a, b) => {
        const va = a[orden.clave];
        const vb = b[orden.clave];
        const r = typeof va === "number" && typeof vb === "number" ? va - vb : String(va ?? "").localeCompare(String(vb ?? ""), "es");
        return orden.asc ? r : -r;
      });
    }
    return lista;
  }, [filas, pestanas, pestana, texto, buscarEn, orden]);

  const totalPaginas = Math.max(1, Math.ceil(visibles.length / porPagina));
  const pag = Math.min(pagina, totalPaginas - 1);
  const trozo = visibles.slice(pag * porPagina, pag * porPagina + porPagina);
  const todasMarcadas = trozo.length > 0 && trozo.every((f) => seleccion.has(f.id));

  const alternar = (fid) =>
    setSeleccion((s) => {
      const n = new Set(s);
      n.has(fid) ? n.delete(fid) : n.add(fid);
      return n;
    });
  const alternarTodas = () =>
    setSeleccion((s) => {
      const n = new Set(s);
      trozo.forEach((f) => (todasMarcadas ? n.delete(f.id) : n.add(f.id)));
      return n;
    });
  const ordenarPor = (clave) => setOrden((o) => (o?.clave === clave ? { clave, asc: !o.asc } : { clave, asc: false }));
  const accion = (nombre) => {
    setAviso(`“${nombre}” sobre ${seleccion.size} elemento(s) — disponible cuando conectemos los bots reales.`);
    setTimeout(() => setAviso(""), 3200);
  };

  return (
    <section className="tarjeta" id={id}>
      <div className="pestanas" role="tablist">
        {pestanas.map((p, i) => (
          <button
            key={p.titulo}
            role="tab"
            aria-selected={i === pestana}
            className={`pestana ${i === pestana ? "activa" : ""}`}
            onClick={() => {
              setPestana(i);
              setPagina(0);
            }}
          >
            {p.titulo}
          </button>
        ))}
        <div className="herramientas">
          <button
            type="button"
            className="boton plano"
            style={{ width: "auto", padding: "0 8px", gap: 4 }}
            aria-label="Buscar y filtrar"
            aria-expanded={buscando}
            onClick={() => setBuscando((v) => !v)}
            title="Buscar y filtrar"
          >
            <Icono nombre="buscar" tam={16} />
            <Icono nombre="filtro" tam={16} />
          </button>
        </div>
      </div>

      {buscando ? (
        <div className="filtro aparecer">
          <label className="campo">
            <Icono nombre="buscar" tam={16} />
            <input
              autoFocus
              id={`${id}-buscar`}
              placeholder="Buscar en todas las columnas"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setPagina(0);
              }}
            />
          </label>
          <button
            type="button"
            className="boton plano"
            onClick={() => {
              setTexto("");
              setBuscando(false);
            }}
          >
            Cancelar
          </button>
        </div>
      ) : null}

      {seleccion.size ? (
        <div className="barra-seleccion aparecer">
          <input type="checkbox" className="casilla" checked readOnly onClick={() => setSeleccion(new Set())} aria-label="Quitar selección" />
          <span className="fuerte">{seleccion.size} seleccionado(s)</span>
          <div className="fila" style={{ marginLeft: "auto" }}>
            {accionesMasivas.map((a) => (
              <button key={a} type="button" className="boton" onClick={() => accion(a)}>
                {a}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {aviso ? <div className="banner aparecer" style={{ borderRadius: 0, boxShadow: "none" }}>{aviso}</div> : null}

      <div className="tabla-envoltura">
        <table className="tabla">
          <thead>
            <tr>
              <th className="check">
                <input type="checkbox" className="casilla" checked={todasMarcadas} onChange={alternarTodas} aria-label="Seleccionar todo" />
              </th>
              {columnas.map((c) => {
                const ordenable = c.ordenable !== false;
                const ariaSort = ordenable
                  ? orden?.clave === c.clave
                    ? orden.asc
                      ? "ascending"
                      : "descending"
                    : "none"
                  : undefined;
                return (
                  <th
                    key={c.clave}
                    aria-sort={ariaSort}
                    className={`${ordenable ? "ordenable" : ""} ${c.derecha ? "derecha" : ""}`}
                    onClick={() => ordenable && ordenarPor(c.clave)}
                  >
                    {c.titulo}
                    {orden?.clave === c.clave ? (orden.asc ? " ↑" : " ↓") : ""}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {trozo.map((fila) => (
              <tr
                key={fila.id}
                className={seleccion.has(fila.id) ? "seleccionada" : ""}
                style={{ cursor: enlace ? "pointer" : "default" }}
                onClick={(e) => {
                  if (!enlace || e.target.closest("input,button,a")) return;
                  router.push(enlace(fila));
                }}
              >
                <td className="check">
                  <input type="checkbox" className="casilla" checked={seleccion.has(fila.id)} onChange={() => alternar(fila.id)} aria-label={`Seleccionar ${fila.id}`} />
                </td>
                {columnas.map((c) => (
                  <td key={c.clave} className={c.derecha ? "derecha num" : ""}>
                    {c.render ? c.render(fila) : fila[c.clave]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!trozo.length ? (
          <div className="vacio">
            <h3>Sin resultados</h3>
            <p>{textoVacio}</p>
          </div>
        ) : null}
      </div>

      {totalPaginas > 1 ? (
        <div className="tabla-pie">
          <button className="boton icono" aria-label="Página anterior" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>
            <Icono nombre="flecha_izq" tam={16} />
          </button>
          <span className="chico suave" style={{ alignSelf: "center", padding: "0 8px" }}>
            {pag * porPagina + 1}–{Math.min(visibles.length, (pag + 1) * porPagina)} de {visibles.length}
          </span>
          <button className="boton icono" aria-label="Página siguiente" disabled={pag >= totalPaginas - 1} onClick={() => setPagina(pag + 1)}>
            <Icono nombre="flecha_der" tam={16} />
          </button>
        </div>
      ) : null}
    </section>
  );
}
