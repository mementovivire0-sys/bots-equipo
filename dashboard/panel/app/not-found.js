import { Boton, Pagina, Tarjeta, Vacio } from "@/components/ui";

export default function NoEncontrada() {
  return (
    <Pagina titulo="Página no encontrada">
      <Tarjeta>
        <Vacio titulo="Esta sección no existe" texto="Revisa la dirección o usa el menú de la izquierda." accion={<Boton href="/">Ir al inicio</Boton>} />
      </Tarjeta>
    </Pagina>
  );
}
