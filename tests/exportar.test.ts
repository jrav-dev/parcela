import { beforeAll, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { getApartados, getOpciones, getSaldos } from "@/lib/consultas";
import { cerrarApartado, moverDinero } from "@/lib/cuentas";
import { crearDemo } from "@/lib/datos-iniciales";
import { exportar } from "@/lib/exportar";
import { importar } from "@/lib/importar";
import { confirmarMes, getRepetidos, omitirMes, ponerAlDia } from "@/lib/repetidos";
import { crearBase, crearUsuario } from "./base";

let db: BaseDatos;
beforeAll(async () => {
  db = await crearBase();
  await crearDemo(db, await crearUsuario(db, "ana"), "2026-12-26");
  await crearUsuario(db, "copia");
  await crearUsuario(db, "vacia");
});
const reparto = async (u: string) =>
  (await getApartados(db, u)).map((g) => ({ cuenta: g.cuenta.nombre, libre: g.libreCent, partes: g.apartados.map((a) => [a.nombre, a.saldoCent]) }));

it("lo descargado se puede volver a importar y queda idéntico", async () => {
  const { apartados } = await getOpciones(db, "ana");
  const [colchon, viaje] = apartados;
  await moverDinero(db, "ana", { cuentaId: colchon.cuentaId, origenId: colchon.id, destinoId: viaje.id, importe: "50" });
  await cerrarApartado(db, "ana", apartados[2].id);

  // Un repetido confirmado, otro omitido: la copia no debe volver a apuntarlos.
  const reps = await getRepetidos(db, "ana", "2027-01-30");
  const de = (d: string) => reps.find((r) => r.descripcion === d)!.id;
  await confirmarMes(db, "ana", de("Luz y gas"), "2026-12", "70", "2027-01-30");
  await omitirMes(db, "ana", de("Música"), "2027-01", "2027-01-30");

  const copia = JSON.parse(JSON.stringify(await exportar(db, "ana")));
  await importar(db, "copia", copia);
  expect(JSON.parse(JSON.stringify(await exportar(db, "copia")))).toEqual(copia);
  expect(await ponerAlDia(db, "copia", "2027-01-30")).toBe(await ponerAlDia(db, "ana", "2027-01-30"));
  expect(await reparto("copia")).toEqual(await reparto("ana"));
  expect((await getSaldos(db, "copia")).map((c) => c.saldoCent)).toEqual((await getSaldos(db, "ana")).map((c) => c.saldoCent));
});

it("solo incluye lo del propio usuario y ningún identificador interno", async () => {
  expect(await exportar(db, "vacia")).toMatchObject({ cuentas: [], movimientos: [], apartados: [] });
  const texto = JSON.stringify(await exportar(db, "ana"));
  expect(texto).not.toMatch(/userId|"id"|email/);
});
