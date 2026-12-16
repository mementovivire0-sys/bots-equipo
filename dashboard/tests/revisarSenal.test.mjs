import test from "node:test";
import assert from "node:assert/strict";
import { revisarSenal } from "../panel/lib/revisarSenal.mjs";
const s = {evento:"  A vs   B ", seleccion:"Total 2-4"};
test("limpia espacios y conserva cuota y centavos", () => {
  assert.equal(revisarSenal(s,1.518,0.1).resumen, "A vs B\nTotal 2-4\nCuota decimal 1.518\nMonto $0.10");
});
for (const [i,args] of [
  [null,2,1],[{...s,evento:" "},2,1],[{...s,seleccion:"pendiente"},2,1],
  [{...s,seleccion:"a vs b"},2,1],[s,1,1],[s,NaN,1],[s,-193,1],
  [s,2,Infinity],[s,2,0],[s,2,0.001]
].entries()) test("rechaza datos inválidos " + i, () => {
  const r = revisarSenal(...args);
  assert.ok(r.error);
  assert.equal(r.resumen,"");
});
test("KingDeportes puede fijar la cuota cuando falta en la señal", () => {
  const r = revisarSenal(s, null, 1, "KingDeportes");
  assert.equal(r.error, "");
  assert.match(r.resumen, /Cuota por verificar/);
});
test("una cuota inválida no equivale a una cuota pendiente", () => {
  for (const cuota of [0, "texto", -193, 1])
    assert.ok(revisarSenal({...s, cuota}, Number(cuota) || null, 1, "KingDeportes").error);
  assert.ok(revisarSenal(s, null, 1, "Otra casa").error);
});

test("permite cuota pendiente cuando la casa elegida es Cloudbet", () => {
  const res = revisarSenal({ evento: "Brentford vs Newcastle", seleccion: "Más de 2.5 goles" }, null, 5, "Cloudbet");
  assert.equal(res.error, "");
  assert.match(res.resumen, /Cuota por verificar en Cloudbet/);
  assert.match(res.resumen, /Monto \$5\.00/);
});
