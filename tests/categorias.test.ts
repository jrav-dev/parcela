import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { categorias, repetidos, user } from "@/db/schema";
import { borrarCategoria, getCategorias, guardarCategoria, MAX_CATEGORIAS, ordenarCategorias, type DatosCategoria } from "@/lib/categorias";
import { getMovimiento, getMovimientos, getResumenMensual, getSaldos } from "@/lib/consultas";
import { crearCategorias } from "@/lib/datos-iniciales";
import { guardarCuenta } from "@/lib/cuentas";
import { CLAVES_ICONO } from "@/lib/iconos";
import { guardarMovimiento, type DatosMovimiento } from "@/lib/movimientos";
import { crearBase, crearUsuario } from "./base";

let db: BaseDatos;
let cuentaId: number;
let ids: Map<string, number>;
const cat = (clave: string) => ids.get(clave)!;
const datos: DatosCategoria = { nombre: "Gimnasio", grupo: "gasto_fijo", icono: "gimnasio" };
const guardar = (id: number | null, c: object = {}, u = "ana") => guardarCategoria(db, u, id, { ...datos, ...c });
const ver = async (id: number, u = "ana") => (await getCategorias(db, u)).find((c) => c.id === id);
const crear = async (cambio: Partial<DatosMovimiento>) => {
  const r = await guardarMovimiento(db, "ana", null, {
    tipo: "gasto_variable", importe: "10", fecha: "2026-12-10", periodo: "2026-12", cuentaId, cuentaDestinoId: null,
    categoriaId: cat("gasto_variable/Ocio"), apartadoId: null, descripcion: "", ...cambio,
  });
  if (!r.ok) throw new Error(JSON.stringify(r.errores));
  return r.id;
};
const repetir = async (categoriaId: number) => {
  const [r] = await db
    .insert(repetidos)
    .values({ userId: "ana", tipo: "gasto_variable", cuentaId, categoriaId, importeCent: 500, frecuencia: "mensual", dia: 1, desde: "2027-01" })
    .returning();
  return async () => (await db.select().from(repetidos).where(eq(repetidos.id, r.id)))[0];
};

beforeEach(async () => {
  db ??= await crearBase();
  await db.delete(user);
  for (const u of ["ana", "blas"]) await crearUsuario(db, u);
  ids = await crearCategorias(db, "ana");
  const r = await guardarCuenta(db, "ana", null, { nombre: "Banco", tipo: "corriente", saldoInicial: "100" });
  cuentaId = r.ok ? r.id : 0;
});

describe("crear y editar", () => {
  it("la nueva va al final de su grupo", async () => {
    const r = await guardar(null, { nombre: "  Gimnasio ", extraordinaria: true });
    expect(r.ok).toBe(true);
    const fijas = (await getCategorias(db, "ana")).filter((c) => c.grupo === "gasto_fijo");
    // Extraordinario solo puede ser un ingreso.
    expect(fijas.at(-1)).toMatchObject({ nombre: "Gimnasio", icono: "gimnasio", extraordinaria: false, movimientos: 0, repetidos: 0 });
  });

  it("no repite nombre en el mismo tipo, pero sí en otro", async () => {
    expect(await guardar(null, { nombre: "alquiler" })).toMatchObject({ errores: { nombre: expect.any(String) } });
    expect(await guardar(cat("gasto_fijo/Suministros"), { nombre: "Alquiler" })).toMatchObject({ ok: false });
    expect(await guardar(cat("gasto_fijo/Alquiler"), { nombre: "ALQUILER" })).toMatchObject({ ok: true });
    expect(await guardar(null, { nombre: "Alquiler", grupo: "ingreso" })).toMatchObject({ ok: true });
  });

  it("rechaza lo que no vale", async () => {
    for (const [c, campo] of [[{ nombre: " " }, "nombre"], [{ nombre: "x".repeat(41) }, "nombre"], [{ icono: "nada" }, "icono"], [{ icono: "traspaso" }, "icono"], [{ grupo: "traspaso" }, "grupo"]] as const) {
      expect(await guardar(null, c)).toMatchObject({ errores: { [campo]: expect.any(String) } });
    }
    expect(await guardar(cat("ingreso/Nómina"), { grupo: "gasto_fijo" })).toMatchObject({ errores: { grupo: expect.any(String) } });
    expect(await guardar(999999)).toMatchObject({ ok: false });
    await db.insert(categorias).values(Array.from({ length: MAX_CATEGORIAS - ids.size }, (_, i) => ({ userId: "ana", nombre: `c${i}`, grupo: "ingreso" as const })));
    expect(await guardar(null)).toMatchObject({ errores: { general: expect.any(String) } });
  });

  it("los iconos de las categorías de partida se pueden elegir", async () => {
    for (const c of await getCategorias(db, "ana")) expect(CLAVES_ICONO).toContain(c.icono);
  });

  it("al pasar de variable a fija también cambia lo apuntado, y solo lo suyo", async () => {
    const ocio = cat("gasto_variable/Ocio");
    const normal = await crear({});
    const otro = await crear({ categoriaId: cat("gasto_variable/Ropa") });
    const repetido = await repetir(ocio);
    expect(await ver(ocio)).toMatchObject({ movimientos: 1, repetidos: 1 });
    await guardar(ocio, { nombre: "Ocio", icono: "ocio" });
    expect((await getMovimiento(db, "ana", normal))!.tipo).toBe("gasto_fijo");
    expect((await repetido()).tipo).toBe("gasto_fijo");
    expect((await getMovimiento(db, "ana", otro))!.tipo).toBe("gasto_variable");
  });

  it("marcar un ingreso como extraordinario lo saca del ahorro", async () => {
    const id = cat("ingreso/Otros");
    await crear({ tipo: "ingreso", categoriaId: id });
    expect((await getResumenMensual(db, "ana"))[0]).toMatchObject({ ahorroCent: 1000, extraCent: 0 });
    await guardar(id, { nombre: "Otros", grupo: "ingreso", icono: "otros", extraordinaria: true });
    expect((await getResumenMensual(db, "ana"))[0]).toMatchObject({ ahorroCent: 0, extraCent: 1000 });
  });
});

describe("ordenar", () => {
  const fijas = async () => (await getCategorias(db, "ana")).filter((c) => c.grupo === "gasto_fijo").map((c) => c.id);
  it("guarda el orden de un grupo sin tocar los demás", async () => {
    const todas = await getCategorias(db, "ana");
    const alReves = (await fijas()).reverse();
    expect(await ordenarCategorias(db, "ana", "gasto_fijo", alReves)).toMatchObject({ ok: true });
    expect(await fijas()).toEqual(alReves);
    const otras = (l: typeof todas) => l.filter((c) => c.grupo !== "gasto_fijo" && c.grupo === "ingreso").map((c) => c.id);
    expect(otras(await getCategorias(db, "ana"))).toEqual(otras(todas));
  });

  it("no acepta listas incompletas, repetidas o ajenas", async () => {
    const buenas = await fijas();
    const deBlas = [...(await crearCategorias(db, "blas")).values()];
    for (const lista of [buenas.slice(1), [...buenas.slice(1), buenas[1]], [...buenas.slice(1), deBlas[0]], [], "todas"]) {
      expect(await ordenarCategorias(db, "ana", "gasto_fijo", lista)).toMatchObject({ ok: false });
    }
    expect(await ordenarCategorias(db, "ana", "otro", buenas)).toMatchObject({ ok: false });
    expect(await fijas()).toEqual(buenas);
  });
});

describe("borrar", () => {
  it("si no se usa, se borra sin más", async () => {
    expect(await borrarCategoria(db, "ana", cat("gasto_variable/Ropa"))).toMatchObject({ ok: true });
    expect(await ver(cat("gasto_variable/Ropa"))).toBeUndefined();
  });

  it("si se usa, pide a dónde pasa lo apuntado y no pierde nada", async () => {
    const ocio = cat("gasto_variable/Ocio");
    const id = await crear({});
    const repetido = await repetir(ocio);
    const saldo = (await getSaldos(db, "ana"))[0].saldoCent;
    for (const mal of [undefined, ocio, 999999, cat("ingreso/Nómina"), "x"]) {
      expect(await borrarCategoria(db, "ana", ocio, mal)).toMatchObject({ errores: { destino: expect.any(String) } });
    }
    const suscripciones = cat("gasto_fijo/Suscripciones");
    expect(await borrarCategoria(db, "ana", ocio, suscripciones)).toMatchObject({ ok: true });
    expect(await getMovimiento(db, "ana", id)).toMatchObject({ categoriaId: suscripciones, tipo: "gasto_fijo" });
    expect(await repetido()).toMatchObject({ categoriaId: suscripciones, tipo: "gasto_fijo" });
    expect(await borrarCategoria(db, "ana", suscripciones, null)).toMatchObject({ ok: true });
    expect(await getMovimiento(db, "ana", id)).toMatchObject({ categoriaId: null, tipo: "gasto_fijo" });
    expect(await repetido()).toMatchObject({ categoriaId: null });
    expect(await getMovimientos(db, "ana")).toHaveLength(1);
    expect((await getSaldos(db, "ana"))[0].saldoCent).toBe(saldo);
  });

  it("basta con un repetido para que esté en uso", async () => {
    await repetir(cat("gasto_variable/Ropa"));
    expect(await borrarCategoria(db, "ana", cat("gasto_variable/Ropa"))).toMatchObject({ ok: false });
  });
});

it("nadie toca las categorías de otra persona", async () => {
  const ocio = cat("gasto_variable/Ocio");
  const deBlas = await crearCategorias(db, "blas");
  await crear({});
  expect(await guardar(ocio, {}, "blas")).toMatchObject({ ok: false });
  expect(await borrarCategoria(db, "blas", ocio, null)).toMatchObject({ ok: false });
  expect(await borrarCategoria(db, "ana", ocio, deBlas.get("gasto_variable/Ocio"))).toMatchObject({ ok: false });
  expect(await ver(ocio)).toMatchObject({ nombre: "Ocio", movimientos: 1 });
  expect(await db.$count(categorias, and(eq(categorias.userId, "blas")))).toBe(ids.size);
});
