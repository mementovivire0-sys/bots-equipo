"use client";

// Gráficos hechos con SVG (sin librerías): línea con área y comparación, barras y mini-línea.
import { useState } from "react";

const ANCHO = 640;

function escala(valores, alto, margen = 8) {
  const min = Math.min(0, ...valores);
  const max = Math.max(...valores, min + 1);
  return (v) => alto - margen - ((v - min) / (max - min)) * (alto - margen * 2);
}

export function GraficoLineas({ datos, clave, clavePrevia, etiqueta, formato = (v) => v, alto = 220, rotulos = 5 }) {
  const [punto, setPunto] = useState(null);
  const valores = datos.flatMap((d) => [d[clave], clavePrevia ? d[clavePrevia] : d[clave]]);
  const y = escala(valores, alto - 24);
  const x = (i) => 40 + (i / Math.max(1, datos.length - 1)) * (ANCHO - 48);
  const camino = (k) => datos.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join(" ");
  const area = `${camino(clave)} L${x(datos.length - 1)},${y(Math.min(0, ...valores))} L${x(0)},${y(Math.min(0, ...valores))} Z`;
  const min = Math.min(0, ...valores);
  const max = Math.max(...valores);
  const marcas = Array.from({ length: 4 }, (_, i) => min + ((max - min) * i) / 3);
  const paso = Math.ceil(datos.length / rotulos);

  return (
    <div style={{ position: "relative" }}>
      <svg
        className="grafico"
        viewBox={`0 0 ${ANCHO} ${alto}`}
        role="img"
        aria-label={etiqueta}
        onMouseLeave={() => setPunto(null)}
        onMouseMove={(e) => {
          const caja = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - caja.left) / caja.width) * ANCHO;
          const i = Math.round(((px - 40) / (ANCHO - 48)) * (datos.length - 1));
          setPunto(Math.max(0, Math.min(datos.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id="degradado-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#4b9bf5" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4b9bf5" stopOpacity="0" />
          </linearGradient>
        </defs>
        {marcas.map((m) => (
          <g key={m}>
            <line className="eje" x1="40" x2={ANCHO} y1={y(m)} y2={y(m)} strokeDasharray="2 4" />
            <text className="rotulo" x="34" y={y(m) + 4} textAnchor="end">
              {Math.round(m)}
            </text>
          </g>
        ))}
        {clavePrevia ? <path className="linea previa" d={camino(clavePrevia)} /> : null}
        <path className="area" d={area} />
        <path className="linea" d={camino(clave)} />
        {datos.map((d, i) =>
          i % paso === 0 ? (
            <text key={d.dia} className="rotulo" x={x(i)} y={alto - 4} textAnchor="middle">
              {d.dia.slice(8, 10)}/{d.dia.slice(5, 7)}
            </text>
          ) : null
        )}
        {punto !== null ? (
          <g>
            <line x1={x(punto)} x2={x(punto)} y1="0" y2={alto - 24} stroke="#8a8a8a" strokeDasharray="3 3" />
            <circle cx={x(punto)} cy={y(datos[punto][clave])} r="4.5" fill="#fff" stroke="#4b9bf5" strokeWidth="2" />
          </g>
        ) : null}
      </svg>
      {punto !== null ? (
        <div
          className="tarjeta chico"
          style={{
            position: "absolute",
            top: 0,
            left: `${(x(punto) / ANCHO) * 100}%`,
            transform: `translateX(${punto > datos.length / 2 ? "-110%" : "10%"})`,
            padding: "8px 10px",
            boxShadow: "var(--sombra-flotante)",
            pointerEvents: "none",
            minWidth: 150,
          }}
        >
          <div className="fuerte">{datos[punto].dia}</div>
          <div className="fila entre">
            <span>
              <i style={{ display: "inline-block", width: 10, height: 3, background: "#4b9bf5", marginRight: 6, verticalAlign: "middle" }} />
              Actual
            </span>
            <span className="num">{formato(datos[punto][clave])}</span>
          </div>
          {clavePrevia ? (
            <div className="fila entre suave">
              <span>Periodo anterior</span>
              <span className="num">{formato(datos[punto][clavePrevia])}</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function GraficoBarras({ datos, clave, alto = 160, formato = (v) => v }) {
  const [activo, setActivo] = useState(null);
  const valores = datos.map((d) => d[clave]);
  const y = escala(valores, alto - 20, 4);
  const ancho = (ANCHO - 40) / datos.length;
  const cero = y(0);
  return (
    <svg className="grafico" viewBox={`0 0 ${ANCHO} ${alto}`} role="img" onMouseLeave={() => setActivo(null)}>
      <line className="eje" x1="20" x2={ANCHO} y1={cero} y2={cero} />
      {datos.map((d, i) => {
        const v = d[clave];
        const top = Math.min(y(v), cero);
        return (
          <g key={d.dia || i} onMouseEnter={() => setActivo(i)}>
            <rect
              className="barra-g"
              x={24 + i * ancho + ancho * 0.18}
              y={top}
              width={ancho * 0.64}
              height={Math.max(1, Math.abs(y(v) - cero))}
              rx="3"
              style={{ fill: v < 0 ? "#e8a598" : undefined, opacity: activo === null || activo === i ? 1 : 0.45 }}
            />
            {activo === i ? (
              <text className="rotulo" x={24 + i * ancho + ancho / 2} y={top - 6} textAnchor="middle" style={{ fill: "#303030", fontWeight: 650 }}>
                {formato(v)}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export function MiniLinea({ valores, ancho = 96, alto = 28, color }) {
  const y = escala(valores, alto, 3);
  const x = (i) => (i / Math.max(1, valores.length - 1)) * ancho;
  const d = valores.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const sube = valores[valores.length - 1] >= valores[0];
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} aria-hidden>
      <path d={d} fill="none" stroke={color || (sube ? "#29845a" : "#e51c00")} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Racha de aciertos: ● verde ganado, ● rojo perdido.
export function Racha({ valores }) {
  return (
    <span className="fila" style={{ gap: 3 }} aria-label="Últimos resultados">
      {valores.map((v, i) => (
        <span key={i} style={{ width: 8, height: 8, borderRadius: 2, background: v ? "#29845a" : "#e51c00", opacity: 0.85 }} />
      ))}
    </span>
  );
}
