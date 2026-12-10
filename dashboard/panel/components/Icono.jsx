// Iconos del panel (SVG dibujados a mano, trazo de 1.5px como los de Polaris).
// Uso: <Icono nombre="inicio" />   — si el nombre no existe se dibuja un punto.

const TRAZOS = {
  inicio: "M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1V9.5Z",
  pedidos: "M5 3h10a1 1 0 0 1 1 1v13l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3L4 17V4a1 1 0 0 1 1-1Zm2.5 4.5h5m-5 3h5m-5 3h3",
  bots: "M10 2.8v2.4M6 6.5h8a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2Zm1.6 4h.01m4.8 0h.01M8 13.2h4M2.5 10v2m15-2v2",
  fuentes: "M7.5 9a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5ZM2.5 16.5c.4-2.8 2.4-4.5 5-4.5s4.6 1.7 5 4.5M13 4a2.6 2.6 0 0 1 0 5m1.8 3.2c1.5.6 2.4 2 2.7 4.3",
  senales: "M4 4.5h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H9l-3.5 3v-3H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Zm3 4h6m-6 2.5h4",
  analitica: "M4 16.5V11m4 5.5V7m4 9.5V9.5m4 7v-12M3 16.5h14",
  difusion: "M3.5 8v4a1 1 0 0 0 1 1H6l5 3.5v-13L6 7H4.5a1 1 0 0 0-1 1Zm11-.5a3.5 3.5 0 0 1 0 5M6.5 13l.8 3.5",
  limites: "M10 2.8 16 5v4.6c0 3.6-2.5 6.3-6 7.6-3.5-1.3-6-4-6-7.6V5l6-2.2Zm-2.3 7.4 1.6 1.6 3.2-3.4",
  casas: "M3 8 10 3.5 17 8M4.5 8v7.5m3.67-7.5v7.5m3.66-7.5v7.5M15.5 8v7.5M3 16.5h14",
  integraciones: "M4 4h4.5v4.5H4V4Zm7.5 0H16v4.5h-4.5V4ZM4 11.5h4.5V16H4v-4.5Zm9.75 0v4.5m-2.25-2.25H16",
  configuracion: "M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm6.2-1.3.1-1.2-.1-1.2 1.6-1.3-1.6-2.8-2 .7a6 6 0 0 0-2-1.2L11.8 2H8.2l-.4 2.2a6 6 0 0 0-2 1.2l-2-.7-1.6 2.8L3.8 8.8 3.7 10l.1 1.2-1.6 1.3 1.6 2.8 2-.7a6 6 0 0 0 2 1.2l.4 2.2h3.6l.4-2.2a6 6 0 0 0 2-1.2l2 .7 1.6-2.8-1.6-1.3Z",
  buscar: "M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm4.3-1.7L17 17",
  campana: "M5 13.5V9a5 5 0 0 1 10 0v4.5l1.5 2h-13l1.5-2ZM8.3 17.5a1.9 1.9 0 0 0 3.4 0",
  mas: "M10 4.5v11M4.5 10h11",
  flecha_abajo: "M6 8l4 4 4-4",
  flecha_der: "M8 6l4 4-4 4",
  flecha_izq: "M12 6l-4 4 4 4",
  volver: "M16 10H4m5-5-5 5 5 5",
  filtro: "M3.5 5.5h13M6 10h8m-5.5 4.5h3",
  ordenar: "M7 4v12m0 0-3-3m3 3 3-3m3 3V4m0 0-3 3m3-3 3 3",
  exportar: "M10 3v9m0-9L6.5 6.5M10 3l3.5 3.5M4 12v3.5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V12",
  puntos: "M5 10h.01M10 10h.01M15 10h.01",
  sube: "M10 15V5m0 0-4 4m4-4 4 4",
  baja: "M10 5v10m0 0-4-4m4 4 4-4",
  check: "M5 10.5 8.5 14 15 6.5",
  cerrar: "M5.5 5.5l9 9m0-9-9 9",
  menu: "M3.5 6h13M3.5 10h13M3.5 14h13",
  calendario: "M4 5.5h12a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1ZM3 9h14M7 3.5v3m6-3v3",
  rayo: "M11 2.5 4.5 11H10l-1 6.5L15.5 9H10l1-6.5Z",
  ojo: "M2.5 10S5 4.5 10 4.5 17.5 10 17.5 10 15 15.5 10 15.5 2.5 10 2.5 10Zm7.5 2.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z",
  llave: "M12.5 9a3.5 3.5 0 1 0-3.2 2.1L4 16.5V18h2.5v-1.5H8V15h1.5l1.3-1.3",
  telegram: "M17 3.5 2.8 9l4.7 1.7 1.7 5.3 2.5-3 4 3L17 3.5Zm-9.5 7.2 7-4.7",
  archivo: "M5.5 2.5h6l4 4v10a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Zm6 0v4h4",
  reloj: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm0-10.5V10l2.5 1.5",
  alerta: "M10 3 2.5 16.5h15L10 3Zm0 5v3.5m0 2.5h.01",
  info: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm0-7.5v4m0-6.5h.01",
  ia: "M10 3l1.6 3.9L15.5 8.5l-3.9 1.6L10 14l-1.6-3.9L4.5 8.5l3.9-1.6L10 3Zm5 9 .8 1.7 1.7.8-1.7.8L15 17l-.8-1.7-1.7-.8 1.7-.8L15 12Z",
  usuario: "M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM4 17c.5-3.2 2.9-5 6-5s5.5 1.8 6 5",
  pausa: "M7.5 5v10m5-10v10",
  play: "M6.5 4.5v11l9-5.5-9-5.5Z",
  copiar: "M7 7V4.5a1 1 0 0 1 1-1h7.5a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H13M4.5 7H12a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z",
  mercados: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm-6.6-7h13.2M10 3c2 2 2.8 4.4 2.8 7S12 15 10 17c-2-2-2.8-4.4-2.8-7S8 5 10 3Z",
  finanzas: "M3 7.5h14M4.5 5h11A1.5 1.5 0 0 1 17 6.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 13.5v-7A1.5 1.5 0 0 1 4.5 5Zm2.5 6h3",
  sidebar: "M4 4.5h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm4.5 0v11",
  jugada: "M6 3.5h8v4a4 4 0 0 1-8 0v-4Zm-2 1h2v2.5A2.5 2.5 0 0 1 4 4.5Zm12 0h-2v2.5a2.5 2.5 0 0 0 2-2.5ZM10 11.5V16m-3 0h6",
  espejo: "M2.5 10S5 4.5 10 4.5 17.5 10 17.5 10 15 15.5 10 15.5 2.5 10 2.5 10Zm7.5 2.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z",
  historial: "M4 10a6 6 0 1 1 1.8 4.3M4 6.5V10h3.5M10 7v3.2l2.2 1.3",
  sonido: "M3.5 8h3l4-3.5v11l-4-3.5h-3V8Zm10-1.5a4.5 4.5 0 0 1 0 7m2.2-9.2a7.5 7.5 0 0 1 0 11.4",
  silencio: "M3.5 8h3l4-3.5v11l-4-3.5h-3V8Zm10 0 4 4m0-4-4 4",
};

export default function Icono({ nombre, tam = 20, className = "", titulo }) {
  const d = TRAZOS[nombre];
  return (
    <svg
      width={tam}
      height={tam}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={titulo ? undefined : true}
      role={titulo ? "img" : undefined}
    >
      {titulo ? <title>{titulo}</title> : null}
      {d ? <path d={d} /> : <circle cx="10" cy="10" r="2" />}
    </svg>
  );
}
