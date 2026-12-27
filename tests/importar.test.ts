import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { movimientos, user } from "@/db/schema";
import { getApartados, getMovimientos, getSaldos } from "@/lib/consultas";
import { crearDemo } from "@/lib/datos-iniciales";
import { importar, type DatosImportacion } from "@/lib/importar";
import { crearBase, crearUsuario } from "./base";

let db: BaseDatos;
const ejemplo = (): DatosImportacion => JSON.parse(readFileSync("docs/ejemplo-importacion.json", "utf8"));
beforeAll(async () => {
  db = await crearBase();
});
beforeEach(async () => {
  await db.delete(user);
  await crearUsuario(db, "ana");
});
const vacio = async () => expect(await getSaldos(db, "ana")).toEqual([]);

it("importa el ejemplo de la documentación y cuadra", async () => {
  expect(await importar(db, "ana", ejemplo())).toEqual({ cuentas: 2, categorias: 2, apartados: 1, movimientos: 3 });
  expect((await getSaldos(db, "ana")).map((c) => c.saldoCent)).toEqual([225475, 20000]);
  expect((await getApartados(db, "ana"))[0].apartados[0]).toMatchObject({ nombre: "Vacaciones", saldoCent: 20000 });
  expect((await getMovimientos(db, "ana")).find((m) => m.categoria === "Nómina")).toMatchObject({ fecha: "2026-01-30", periodo: "2026-02" });
});

it("con soloProbar no guarda nada", async () => {
  await importar(db, "ana", ejemplo(), { soloProbar: true });
  await vacio();
});

describe("no guarda nada si", () => {
  const mov = (d: DatosImportacion, i: number, cambio: object) => Object.assign(d.movimientos[i], cambio);
  it.each<[string, (d: DatosImportacion) => unknown, RegExp]>([
    ["un saldo no cuadra", (d) => (d.comprobar!.saldosCent!.Banco = 1), /Saldo de Banco: sale 2254.75/],
    ["un mes no cuadra", (d) => (d.comprobar!.meses![0].variablesCent = 1), /2026-02, variablesCent/],
    ["falta un mes esperado", (d) => (d.comprobar!.meses![0].periodo = "2026-03"), /2026-03.*nada/],
    ["la cuenta no existe", (d) => mov(d, 2, { cuenta: "Otra" }), /Movimiento 3.*«Otra»/],
    ["la categoría es de otro tipo", (d) => mov(d, 2, { categoria: "Nómina" }), /«Nómina»/],
    ["el apartado es de otra cuenta", (d) => mov(d, 2, { apartado: "Vacaciones" }), /«Vacaciones»/],
    ["un traspaso no tiene destino", (d) => mov(d, 1, { destino: undefined, apartado: undefined }), /destino/],
    ["una fecha no existe", (d) => mov(d, 0, { fecha: "2026-02-31" }), /movimientos.0.fecha/],
    ["un importe tiene decimales", (d) => mov(d, 0, { importeCent: 12.5 }), /movimientos.0.importeCent/],
    ["hay un campo desconocido", (d) => mov(d, 0, { importe: 3 }), /movimientos.0/],
  ])("%s", async (_, romper, mensaje) => {
    const d = ejemplo();
    romper(d);
    await expect(importar(db, "ana", d)).rejects.toThrow(mensaje);
    await vacio();
  });
});

it("no pisa datos sin permiso, y al reemplazar no toca los de otros", async () => {
  await importar(db, "ana", ejemplo());
  await crearDemo(db, await crearUsuario(db, "blas"), "2026-12-26");
  const blas = await getSaldos(db, "blas");
  await expect(importar(db, "ana", ejemplo())).rejects.toThrow(/reemplazar/);
  await importar(db, "ana", ejemplo(), { reemplazar: true });
  expect((await getMovimientos(db, "ana")).length).toBe(3);
  expect(await getSaldos(db, "blas")).toEqual(blas);

  // Si el reemplazo falla, los datos anteriores siguen ahí.
  const malo = ejemplo();
  malo.comprobar!.saldosCent!.Hucha = 1;
  const antes = await db.$count(movimientos);
  await expect(importar(db, "ana", malo, { reemplazar: true })).rejects.toThrow(/Hucha/);
  expect(await db.$count(movimientos)).toBe(antes);
});
