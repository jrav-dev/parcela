import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { apartados, user } from "@/db/schema";
import { getApartado, getApartados, getOpciones, getSaldos } from "@/lib/consultas";
import {
  archivarCuenta, borrarApartado, borrarCuenta, cerrarApartado, guardarApartado, guardarCuenta, moverDinero, reabrirApartado,
} from "@/lib/cuentas";
import { crearDemo } from "@/lib/datos-iniciales";
import { guardarMovimiento } from "@/lib/movimientos";
import { crearBase, crearUsuario } from "./base";

let db: BaseDatos;
beforeAll(async () => {
  db = await crearBase();
});
// Cada prueba parte de usuarios recién creados; borrarlos se lleva todo lo suyo.
beforeEach(async () => {
  await db.delete(user);
  for (const u of ["ana", "blas"]) await crearDemo(db, await crearUsuario(db, u), "2026-12-26");
  await crearUsuario(db, "nueva");
});

const reparto = async (u = "ana") => {
  const [g] = await getApartados(db, u);
  return { ...Object.fromEntries(g.apartados.map((a) => [a.nombre, a.saldoCent])), Libre: g.libreCent } as Record<string, number>;
};
const total = async (u = "ana") => (await getSaldos(db, u)).reduce((s, c) => s + c.saldoCent, 0);
const cuenta = async (n: string, u = "ana") => (await getOpciones(db, u)).cuentas.find((c) => c.nombre === n)!.id;
const apartado = async (n: string, u = "ana") => (await getOpciones(db, u)).apartados.find((a) => a.nombre === n)!.id;
const nuevoApartado = async (cambio = {}) => ({
  nombre: "Moto", cuentaId: await cuenta("Ahorro"), objetivo: "3.000", recibeIntereses: false, inicial: "", ...cambio,
});

describe("cuentas", () => {
  it("se crean desde cero, también en negativo, y se editan", async () => {
    const r = await guardarCuenta(db, "nueva", null, { nombre: " Banco ", tipo: "corriente", saldoInicial: "-120,50" });
    expect(r).toMatchObject({ ok: true });
    const [c] = await getSaldos(db, "nueva");
    expect(c).toMatchObject({ nombre: "Banco", saldoCent: -12050, activa: true });
    await guardarCuenta(db, "nueva", c.id, { nombre: "Banco", tipo: "ahorro", saldoInicial: "" });
    expect((await getSaldos(db, "nueva"))[0]).toMatchObject({ tipo: "ahorro", saldoCent: 0 });
  });

  it("rechaza nombres vacíos o repetidos y saldos mal escritos", async () => {
    const base = { nombre: "Otra", tipo: "corriente", saldoInicial: "" };
    expect(await guardarCuenta(db, "ana", null, { ...base, nombre: "  " })).toMatchObject({ errores: { nombre: expect.any(String) } });
    expect(await guardarCuenta(db, "ana", null, { ...base, nombre: "AHORRO" })).toMatchObject({ errores: { nombre: expect.any(String) } });
    expect(await guardarCuenta(db, "ana", null, { ...base, saldoInicial: "mil" })).toMatchObject({ errores: { saldoInicial: expect.any(String) } });
    expect(await guardarCuenta(db, "ana", null, { ...base, tipo: "cripto" })).toMatchObject({ errores: { tipo: expect.any(String) } });
  });

  it("no se archiva con dinero ni se borra con movimientos", async () => {
    const dia = await cuenta("Día a día");
    expect((await archivarCuenta(db, "ana", dia, true)).ok).toBe(false);
    expect((await borrarCuenta(db, "ana", dia)).ok).toBe(false);
    const r = await guardarCuenta(db, "ana", null, { nombre: "Vacía", tipo: "corriente", saldoInicial: "" });
    const id = (r as { id: number }).id;
    expect((await archivarCuenta(db, "ana", id, true)).ok).toBe(true);
    expect((await getSaldos(db, "ana")).find((c) => c.id === id)!.activa).toBe(false);
    expect((await borrarCuenta(db, "ana", id)).ok).toBe(true);
  });
});

describe("apartados", () => {
  it("al crear reserva de lo libre sin cambiar el total", async () => {
    const [antes, t] = [await reparto(), await total()];
    expect(await guardarApartado(db, "ana", null, await nuevoApartado({ inicial: "500" }))).toMatchObject({ ok: true });
    expect(await reparto()).toEqual({ ...antes, Moto: 50000, Libre: antes.Libre - 50000 });
    expect(await total()).toBe(t);
  });

  it("no deja reservar ni mover más de lo que hay", async () => {
    const antes = await reparto();
    const mucho = String((antes.Libre + 1) / 100).replace(".", ",");
    expect(await guardarApartado(db, "ana", null, await nuevoApartado({ inicial: mucho }))).toMatchObject({ errores: { inicial: expect.any(String) } });
    const mover = { cuentaId: await cuenta("Ahorro"), origenId: await apartado("Viaje a Lisboa"), destinoId: null };
    expect(await moverDinero(db, "ana", { ...mover, importe: "814,01" })).toMatchObject({ errores: { importe: expect.any(String) } });
    expect(await moverDinero(db, "ana", { ...mover, importe: "0" })).toMatchObject({ errores: { importe: expect.any(String) } });
    expect(await moverDinero(db, "ana", { ...mover, destinoId: mover.origenId, importe: "1" })).toMatchObject({ errores: { destinoId: expect.any(String) } });
    expect(await reparto()).toEqual(antes);
  });

  it("mueve dinero entre apartados y hacia libre", async () => {
    const antes = await reparto();
    const mover = { cuentaId: await cuenta("Ahorro"), origenId: await apartado("Viaje a Lisboa") };
    expect((await moverDinero(db, "ana", { ...mover, destinoId: await apartado("Colchón"), importe: "14" })).ok).toBe(true);
    expect((await moverDinero(db, "ana", { ...mover, destinoId: null, importe: "800" })).ok).toBe(true);
    expect(await reparto()).toEqual({ ...antes, "Viaje a Lisboa": 0, "Colchón": antes["Colchón"] + 1400, Libre: antes.Libre + 80000 });
  });

  it("dos cambios a la vez no gastan el mismo dinero", async () => {
    const mover = { cuentaId: await cuenta("Ahorro"), origenId: await apartado("Portátil nuevo"), destinoId: null, importe: "900" };
    const r = await Promise.all([moverDinero(db, "ana", mover), moverDinero(db, "ana", mover)]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect((await reparto())["Portátil nuevo"]).toBe(6000);
  });

  it("al cerrar devuelve lo que queda, conserva el historial y se puede reabrir", async () => {
    const antes = await reparto();
    const id = await apartado("Viaje a Lisboa");
    expect((await cerrarApartado(db, "ana", id)).ok).toBe(true);
    const { "Viaje a Lisboa": viaje, ...resto } = antes;
    expect(await reparto()).toEqual({ ...resto, Libre: antes.Libre + viaje });
    expect(await getApartado(db, "ana", id)).toMatchObject({ cerrado: true, saldoCent: 0 });
    expect((await getApartado(db, "ana", id))!.historial.length).toBeGreaterThan(10);
    await reabrirApartado(db, "ana", id);
    expect((await reparto())["Viaje a Lisboa"]).toBe(0);
  });

  it("al cerrar uno gastado de más, el hueco sale de lo libre", async () => {
    const id = await apartado("Viaje a Lisboa");
    await guardarMovimiento(db, "ana", null, {
      tipo: "gasto_variable", importe: "900", fecha: "2026-12-26", periodo: "2026-12", cuentaId: await cuenta("Ahorro"),
      cuentaDestinoId: null, categoriaId: null, apartadoId: id, descripcion: "",
    });
    const antes = await reparto();
    expect(antes["Viaje a Lisboa"]).toBe(-8600);
    await cerrarApartado(db, "ana", id);
    expect((await reparto()).Libre).toBe(antes.Libre - 8600);
  });

  it("solo borra los que no tienen movimientos, sin tocar el saldo de otros", async () => {
    expect((await borrarApartado(db, "ana", await apartado("Colchón"))).ok).toBe(false);
    const antes = await reparto();
    const { id } = (await guardarApartado(db, "ana", null, await nuevoApartado({ inicial: "100" }))) as { id: number };
    await moverDinero(db, "ana", { cuentaId: await cuenta("Ahorro"), origenId: id, destinoId: await apartado("Colchón"), importe: "40" });
    expect((await borrarApartado(db, "ana", id)).ok).toBe(true);
    expect(await reparto()).toEqual({ ...antes, "Colchón": antes["Colchón"] + 4000, Libre: antes.Libre - 4000 });
  });

  it("solo uno por cuenta recibe los intereses", async () => {
    await guardarApartado(db, "ana", null, await nuevoApartado({ recibeIntereses: true }));
    const quienes = (await getOpciones(db, "ana")).apartados.filter((a) => a.recibeIntereses).map((a) => a.nombre);
    expect(quienes).toEqual(["Moto"]);
    expect((await getOpciones(db, "blas")).apartados.filter((a) => a.recibeIntereses)).toHaveLength(1);
  });

  it("el saldo del detalle coincide con el del reparto", async () => {
    for (const [nombre, cent] of Object.entries(await reparto())) {
      if (nombre !== "Libre") expect((await getApartado(db, "ana", await apartado(nombre)))!.saldoCent).toBe(cent);
    }
  });
});

it("nadie toca las cuentas ni los apartados de otro", async () => {
  const [antes, filas] = [await reparto("blas"), await db.$count(apartados)];
  const cta = await cuenta("Ahorro", "blas");
  const ap = await apartado("Colchón", "blas");
  const intentos = [
    guardarCuenta(db, "ana", cta, { nombre: "Mía", tipo: "corriente", saldoInicial: "" }),
    archivarCuenta(db, "ana", cta, true),
    borrarCuenta(db, "ana", cta),
    guardarApartado(db, "ana", null, await nuevoApartado({ cuentaId: cta })),
    guardarApartado(db, "ana", ap, await nuevoApartado({ cuentaId: cta })),
    guardarApartado(db, "ana", ap, await nuevoApartado()),
    moverDinero(db, "ana", { cuentaId: cta, origenId: ap, destinoId: null, importe: "10" }),
    moverDinero(db, "ana", { cuentaId: await cuenta("Ahorro"), origenId: null, destinoId: ap, importe: "10" }),
    cerrarApartado(db, "ana", ap),
    reabrirApartado(db, "ana", ap),
    borrarApartado(db, "ana", ap),
  ];
  for (const r of await Promise.all(intentos)) expect(r.ok).toBe(false);
  expect(await getApartado(db, "ana", ap)).toBeUndefined();
  expect(await reparto("blas")).toEqual(antes);
  expect(await db.$count(apartados)).toBe(filas);
});
