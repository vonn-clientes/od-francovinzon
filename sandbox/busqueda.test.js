import { test } from "node:test";
import assert from "node:assert";
import { buscar } from "./buscador.js";
import { buscarObraSocial } from "./obrassociales.js";
test("busca sin tildes ni mayúsculas", () => {
  const l = [{ nombre: "Pérez Ana" }, { nombre: "Gómez Luis" }];
  assert.strictEqual(buscar(l, "perez").length, 1);
  assert.strictEqual(buscar(l, "PEREZ").length, 1);
  assert.strictEqual(buscar(l, "Pérez").length, 1);
  assert.deepStrictEqual(buscarObraSocial(["Obra Médica", "Otra"], "MEDICA"), ["Obra Médica"]);
});
