import { beforeEach, describe, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { getMovimiento, getMovimientos, getOpciones, getRedondeo, getSaldos } from "@/lib/consultas";
import { archivarCuenta, borrarCuenta, guardarCuenta } from "@/lib/cuentas";
import { exportar } from "@/lib/exportar";
import { importar } from "@/lib/importar";
import { borrarMovimiento, guardarMovimiento, type DatosMovimiento } from "@/lib/movimientos";
import { redondeoDe } from "@/lib/redondeo";
import { crearBase, crearUsuario } from "./base";
import { user } from "@/db/schema";

let db: BaseDatos;
let tarjeta: number, hucha: number, otra: number;
let base: DatosMovimiento;

const crearCuenta = async (nombre: string, extra = {}, u = "ana") => {
  const r = await guardarCuenta(db, u, null, { nombre, tipo: "corriente", saldoInicial: "100", ...extra });
  if (!r.ok) throw new Error(JSON.stringify(r.errores));
  return r.id;
};
const saldos = async (u = "ana") => (await getSaldos(db, u)).map((c) => c.saldoCent);
const guardar = async (cambio: Partial<DatosMovimiento> = {}, id: number | null = null) => {
  const r = await guardarMovimiento(db, "ana", id, { ...base, ...cambio });
  if (!r.ok) throw new Error(JSON.stringify(r.errores));
  return r.id;
};

beforeEach(async () => {
  db ??= await crearBase();
  await db.delete(user);
  for (const u of ["ana", "blas"]) await crearUsuario(db, u);
  hucha = await crearCuenta("Hucha");
  tarjeta = await crearCuenta("Tarjeta", { redondeoDestinoId: hucha });
  otra = await crearCuenta("Otra");
  base = {
    tipo: "gasto_variable", importe: "12,40", fecha: "2026-12-30", periodo: "2027-01", cuentaId: tarjeta, cuentaDestinoId: null,
    categoriaId: null, apartadoId: null, descripcion: "Pan", redondear: true,
  };
});

it("redondea hasta el siguiente euro, y 1 € si es exacto", () => {
  expect([1240, 899, 1050, 800, 1].map(redondeoDe)).toEqual([60, 1, 50, 100, 99]);
});

describe("al guardar un gasto", () => {
  it("crea, corrige y borra su redondeo con él", async () => {
    const id = await guardar();
    expect(await getRedondeo(db, "ana", id)).toMatchObject({
      tipo: "traspaso", importeCent: 60, cuentaId: tarjeta, cuentaDestinoId: hucha, fecha: "2026-12-30", periodo: "2027-01", descripcion: "Redondeo",
    });
    expect(await saldos()).toEqual([10060, 8700, 10000]);

    await guardar({ importe: "8", fecha: "2027-01-02" }, id);
    expect(await getRedondeo(db, "ana", id)).toMatchObject({ importeCent: 100, fecha: "2027-01-02" });
    expect(await getMovimientos(db, "ana")).toHaveLength(2);

    await borrarMovimiento(db, "ana", id);
    expect(await getMovimientos(db, "ana")).toEqual([]);
    expect(await saldos()).toEqual([10000, 10000, 10000]);
  });

  it("se puede quitar y volver a poner", async () => {
    const id = await guardar({ redondear: false });
    expect(await getRedondeo(db, "ana", id)).toBeUndefined();
    await guardar({}, id);
    expect(await getRedondeo(db, "ana", id)).toMatchObject({ importeCent: 60 });
    await guardar({ redondear: false }, id);
    expect(await getMovimientos(db, "ana")).toHaveLength(1);
  });

  it("solo en gastos, también ajenos, y solo en cuentas que redondean", async () => {
    await guardar({ tipo: "ingreso" });
    await guardar({ tipo: "traspaso", cuentaDestinoId: otra });
    await guardar({ cuentaId: otra });
    expect(await getMovimientos(db, "ana")).toHaveLength(3);
    const id = await guardar({ tipo: "gasto_ajeno" });
    expect(await getRedondeo(db, "ana", id)).toBeDefined();
    // Al pasar a otra cuenta o dejar de ser un gasto, el redondeo sobra.
    await guardar({ cuentaId: otra }, id);
    expect(await getRedondeo(db, "ana", id)).toBeUndefined();
    await guardar({}, id);
    await guardar({ tipo: "ingreso" }, id);
    expect(await getRedondeo(db, "ana", id)).toBeUndefined();
  });

  it("sin pedirlo no redondea", async () => {
    const id = await guardar({ redondear: undefined });
    expect(await getRedondeo(db, "ana", id)).toBeUndefined();
  });

  it("el redondeo no se edita por su cuenta, pero sí se puede borrar", async () => {
    const id = await guardar();
    const { id: suyo } = (await getRedondeo(db, "ana", id))!;
    expect(await guardarMovimiento(db, "ana", suyo, { ...base, importe: "5" })).toMatchObject({ ok: false });
    expect(await borrarMovimiento(db, "ana", suyo)).toBe("2027-01");
    expect(await getMovimiento(db, "ana", id)).toBeDefined();
  });
});

describe("ajuste de la cuenta", () => {
  const datos = { nombre: "Tarjeta", tipo: "corriente", saldoInicial: "100" };

  it("rechaza la propia cuenta, una ajena o una archivada", async () => {
    const ajena = await crearCuenta("Suya", {}, "blas");
    const vacia = await crearCuenta("Vacía", { saldoInicial: "" });
    await archivarCuenta(db, "ana", vacia, true);
    for (const redondeoDestinoId of [tarjeta, ajena, vacia, 999999]) {
      expect(await guardarCuenta(db, "ana", tarjeta, { ...datos, redondeoDestinoId })).toMatchObject({ errores: { redondeoDestinoId: expect.any(String) } });
    }
  });

  it("cambiarlo no mueve los redondeos ya apuntados", async () => {
    const id = await guardar();
    await guardarCuenta(db, "ana", tarjeta, { ...datos, redondeoDestinoId: otra });
    await guardar({ importe: "3,30" }, id);
    expect(await getRedondeo(db, "ana", id)).toMatchObject({ cuentaDestinoId: hucha, importeCent: 70 });
    await guardarCuenta(db, "ana", tarjeta, { ...datos, redondeoDestinoId: null });
    await guardar({ importe: "3,20" }, id);
    expect(await getRedondeo(db, "ana", id)).toMatchObject({ cuentaDestinoId: hucha, importeCent: 80 });
    expect(await getRedondeo(db, "ana", await guardar())).toBeUndefined();
  });

  it("al archivar o borrar el destino, se deja de redondear", async () => {
    const destino = async () => (await getOpciones(db, "ana")).cuentas.find((c) => c.id === tarjeta)!.redondeoDestinoId;
    const vacia = await crearCuenta("Vacía", { saldoInicial: "" });
    await guardarCuenta(db, "ana", tarjeta, { ...datos, redondeoDestinoId: vacia });
    expect((await archivarCuenta(db, "ana", vacia, true)).ok).toBe(true);
    expect(await destino()).toBeNull();
    await archivarCuenta(db, "ana", vacia, false);
    await guardarCuenta(db, "ana", tarjeta, { ...datos, redondeoDestinoId: vacia });
    expect((await borrarCuenta(db, "ana", vacia)).ok).toBe(true);
    expect(await destino()).toBeNull();
  });
});

it("la copia de seguridad conserva los redondeos unidos a su gasto", async () => {
  await guardar();
  await guardar({ importe: "7,10", fecha: "2026-12-01", periodo: "2026-12" });
  const copia = JSON.parse(JSON.stringify(await exportar(db, "ana")));
  await importar(db, "blas", copia);
  expect(JSON.parse(JSON.stringify(await exportar(db, "blas")))).toEqual(copia);
  const gasto = (await getMovimientos(db, "blas", { texto: "pan" }))[0];
  await borrarMovimiento(db, "blas", gasto.id);
  expect(await getMovimientos(db, "blas")).toHaveLength(2);

  const gastoMal = structuredClone(copia);
  gastoMal.movimientos.find((m: { redondeoDe?: number }) => m.redondeoDe).redondeoDe = 99;
  await expect(importar(db, "blas", gastoMal, { reemplazar: true })).rejects.toThrow("no apunta a un gasto");
});
