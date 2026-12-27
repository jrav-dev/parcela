import { beforeEach, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { apartados, categorias, movimientos, user } from "@/db/schema";
import { MAX_ELEGIDOS } from "@/lib/cambios";
import { getMovimiento, getMovimientos, getRedondeo, getSaldos } from "@/lib/consultas";
import { guardarCuenta } from "@/lib/cuentas";
import { guardarMovimiento, type DatosMovimiento } from "@/lib/movimientos";
import { borrarVarios, cambiarVarios } from "@/lib/varios";
import { crearBase, crearUsuario } from "./base";

let db: BaseDatos;
let tarjeta: number, hucha: number, otra: number, comida: number, luz: number, sueldo: number, viaje: number;
let base: DatosMovimiento;

const crearCuenta = async (nombre: string, extra = {}, u = "ana") => {
  const r = await guardarCuenta(db, u, null, { nombre, tipo: "corriente", saldoInicial: "100", ...extra });
  if (!r.ok) throw new Error(JSON.stringify(r.errores));
  return r.id;
};
const crear = async (cambio: Partial<DatosMovimiento> = {}, u = "ana") => {
  const r = await guardarMovimiento(db, u, null, { ...base, ...cambio });
  if (!r.ok) throw new Error(JSON.stringify(r.errores));
  return r.id;
};
const ver = (id: number) => getMovimiento(db, "ana", id);
const saldos = async () => (await getSaldos(db, "ana")).map((c) => c.saldoCent);
const cambiar = (ids: unknown, c: unknown, u = "ana") => cambiarVarios(db, u, ids, c);

beforeEach(async () => {
  db ??= await crearBase();
  await db.delete(user);
  for (const u of ["ana", "blas"]) await crearUsuario(db, u);
  hucha = await crearCuenta("Hucha");
  tarjeta = await crearCuenta("Tarjeta", { redondeoDestinoId: hucha });
  otra = await crearCuenta("Otra");
  const cats = await db
    .insert(categorias)
    .values([
      { userId: "ana", nombre: "Comida", grupo: "gasto_variable" },
      { userId: "ana", nombre: "Luz", grupo: "gasto_fijo" },
      { userId: "ana", nombre: "Sueldo", grupo: "ingreso" },
    ])
    .returning();
  [comida, luz, sueldo] = cats.map((c) => c.id);
  [{ id: viaje }] = await db.insert(apartados).values({ userId: "ana", cuentaId: hucha, nombre: "Viaje" }).returning();
  base = {
    tipo: "gasto_variable", importe: "12,40", fecha: "2026-12-10", periodo: "2026-12", cuentaId: otra, cuentaDestinoId: null,
    categoriaId: comida, apartadoId: null, descripcion: "Algo", redondear: false,
  };
});

it("convierte ingresos en traspasos hacia la cuenta en la que estaban", async () => {
  const ingreso = { tipo: "ingreso", cuentaId: hucha, categoriaId: sueldo } as const;
  const a = await crear({ ...ingreso, importe: "0,60" });
  const b = await crear({ ...ingreso, importe: "1", apartadoId: viaje });
  expect(await saldos()).toEqual([10160, 10000, 10000]);
  expect(await cambiar([a, b], { clase: "traspaso" })).toMatchObject({ errores: { cuentaId: expect.any(String) } });
  expect(await cambiar([a, b], { clase: "traspaso", cuentaId: hucha })).toMatchObject({ errores: { cuentaDestinoId: expect.any(String) } });

  expect(await cambiar([a, b], { clase: "traspaso", cuentaId: tarjeta })).toMatchObject({ ok: true });
  expect(await saldos()).toEqual([10160, 9840, 10000]);
  expect(await ver(a)).toMatchObject({ tipo: "traspaso", cuentaId: tarjeta, cuentaDestinoId: hucha, categoriaId: null, importeCent: 60 });
  expect(await ver(b)).toMatchObject({ apartadoId: viaje, descripcion: "Algo", fecha: "2026-12-10" });

  // Y vuelta: el dinero sigue entrando en la misma cuenta.
  await cambiar([a, b], { clase: "ingreso" });
  expect(await ver(a)).toMatchObject({ tipo: "ingreso", cuentaId: hucha, cuentaDestinoId: null });
  await cambiar([a, b], { clase: "traspaso", cuentaId: tarjeta });
  await cambiar([a, b], { clase: "gasto" });
  expect(await ver(a)).toMatchObject({ tipo: "gasto_variable", cuentaId: tarjeta, cuentaDestinoId: null });
});

it("un gasto pasa a ser un traspaso desde su cuenta", async () => {
  const id = await crear();
  expect(await cambiar([id], { clase: "traspaso" })).toMatchObject({ errores: { cuentaDestinoId: expect.any(String) } });
  await cambiar([id], { clase: "traspaso", cuentaDestinoId: hucha });
  expect(await ver(id)).toMatchObject({ tipo: "traspaso", cuentaId: otra, cuentaDestinoId: hucha });
});

it("la categoría decide si el gasto es fijo o variable, y no toca lo demás", async () => {
  const a = await crear();
  const b = await crear({ categoriaId: null, tipo: "gasto_fijo", cuentaId: hucha, apartadoId: viaje });
  await cambiar([a, b], { categoriaId: luz });
  expect(await ver(a)).toMatchObject({ tipo: "gasto_fijo", categoriaId: luz, cuentaId: otra });
  expect(await ver(b)).toMatchObject({ tipo: "gasto_fijo", categoriaId: luz, cuentaId: hucha, apartadoId: viaje });
  await cambiar([a, b], { categoriaId: null });
  expect(await ver(a)).toMatchObject({ tipo: "gasto_fijo", categoriaId: null });
});

it("al cambiar de cuenta suelta el apartado que no es suyo", async () => {
  const a = await crear({ cuentaId: hucha, apartadoId: viaje });
  await cambiar([a], { cuentaId: otra });
  expect(await ver(a)).toMatchObject({ cuentaId: otra, apartadoId: null, categoriaId: comida });
  expect(await cambiar([a], { apartadoId: viaje })).toMatchObject({ errores: { apartadoId: expect.any(String) } });
  await cambiar([a], { cuentaId: hucha, apartadoId: viaje });
  expect(await ver(a)).toMatchObject({ apartadoId: viaje });
  await cambiar([a], { apartadoId: null });
  expect(await ver(a)).toMatchObject({ apartadoId: null });
});

it("si uno no se puede cambiar, no cambia ninguno", async () => {
  const gasto = await crear();
  const ingreso = await crear({ tipo: "ingreso", categoriaId: sueldo });
  const ajeno = await crear({ tipo: "gasto_ajeno" });
  const traspaso = await crear({ tipo: "traspaso", cuentaDestinoId: hucha });
  const antes = await getMovimientos(db, "ana");
  for (const [ids, c] of [
    [[gasto, ingreso], { categoriaId: luz }],
    [[gasto, ajeno], { categoriaId: luz }],
    [[gasto, traspaso], { categoriaId: null }],
    [[gasto, traspaso], { cuentaId: hucha }],
    [[gasto, 999999], { categoriaId: luz }],
    [[gasto], { categoriaId: 999999 }],
    [[gasto], { cuentaId: 999999 }],
    [[gasto], { clase: "regalo" }],
    [[gasto], {}],
    [[], { categoriaId: luz }],
    [Array(MAX_ELEGIDOS + 1).fill(gasto), { categoriaId: luz }],
    ["todos", { categoriaId: luz }],
  ]) {
    expect(await cambiar(ids, c), JSON.stringify(c)).toMatchObject({ ok: false });
  }
  expect(await getMovimientos(db, "ana")).toEqual(antes);
});

it("los redondeos siguen a su gasto", async () => {
  const id = await crear({ cuentaId: tarjeta, redondear: true });
  const { id: redondeo } = (await getRedondeo(db, "ana", id))!;
  expect(await cambiar([redondeo], { cuentaId: otra })).toMatchObject({ ok: false });
  await cambiar([id, redondeo], { categoriaId: luz });
  expect(await getRedondeo(db, "ana", id)).toMatchObject({ id: redondeo, cuentaId: tarjeta, cuentaDestinoId: hucha, importeCent: 60 });

  const nueva = await crearCuenta("Nueva", { redondeoDestinoId: otra });
  await cambiar([id, redondeo], { cuentaId: nueva });
  expect(await getRedondeo(db, "ana", id)).toMatchObject({ cuentaId: nueva, cuentaDestinoId: otra, importeCent: 60 });
  await cambiar([id], { cuentaId: hucha });
  expect(await getRedondeo(db, "ana", id)).toBeUndefined();
  // No se inventa un redondeo que el gasto no tenía.
  await cambiar([id], { cuentaId: tarjeta });
  expect(await getRedondeo(db, "ana", id)).toBeUndefined();
});

it("borra varios, con sus redondeos", async () => {
  const a = await crear({ cuentaId: tarjeta, redondear: true });
  const b = await crear({ cuentaId: tarjeta, redondear: true });
  const queda = await crear();
  const { id: suyo } = (await getRedondeo(db, "ana", a))!;
  expect(await borrarVarios(db, "ana", [a, suyo, b, b])).toMatchObject({ ok: true });
  expect((await getMovimientos(db, "ana")).map((m) => m.id)).toEqual([queda]);
  expect(await saldos()).toEqual([10000, 10000, 8760]);
  expect(await borrarVarios(db, "ana", [])).toMatchObject({ ok: false });
});

it("nadie toca lo de otra persona", async () => {
  const id = await crear();
  const suya = await crearCuenta("Suya", {}, "blas");
  const deBlas = await crear({ cuentaId: suya, categoriaId: null }, "blas");
  expect(await cambiar([id], { categoriaId: null }, "blas")).toMatchObject({ ok: false });
  expect(await cambiar([id, deBlas], { categoriaId: null })).toMatchObject({ ok: false });
  expect(await cambiar([id], { cuentaId: suya })).toMatchObject({ ok: false });
  await borrarVarios(db, "blas", [id]);
  expect(await ver(id)).toMatchObject({ cuentaId: otra, categoriaId: comida });
  expect(await db.$count(movimientos)).toBe(2);
});
