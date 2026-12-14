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
