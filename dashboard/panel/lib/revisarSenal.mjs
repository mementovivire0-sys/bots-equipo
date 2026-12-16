const limpiar = valor => typeof valor === "string" ? valor.trim().replace(/\s+/gu, " ") : "";
const incompleto = valor => !valor || /^(?:[-—?]+|n\/a|null|undefined|pendiente|por definir|sin datos)$/iu.test(valor);

export function revisarSenal(s, cuota, monto, casa) {
  const evento = limpiar(s?.evento);
  const seleccion = limpiar(s?.seleccion);
  const errores = [];
  if (incompleto(evento)) errores.push("Falta el evento.");
  if (incompleto(seleccion)) errores.push("Falta la selección.");
  else if (evento.toLowerCase() === seleccion.toLowerCase()) errores.push("La selección repite el evento.");
  const pendiente = (casa === "KingDeportes" || casa === "Cloudbet") && cuota === null && String(s?.cuota ?? "").trim() === "";
  if (!pendiente && (!Number.isFinite(cuota) || cuota <= 1)) errores.push("Revisa la cuota decimal. Debe ser mayor que 1.");
  if (!Number.isFinite(monto) || monto <= 0 || Number(monto.toFixed(2)) !== monto)
    errores.push("Revisa el monto. Usa un valor positivo con hasta dos decimales.");
  const error = errores.join(" ");
  const resumen = error ? "" : [evento, seleccion, pendiente ? `Cuota por verificar en ${casa}` : "Cuota decimal " + cuota, "Monto $" + monto.toFixed(2)].join("\n");
  return { evento, seleccion, error, resumen };
}
