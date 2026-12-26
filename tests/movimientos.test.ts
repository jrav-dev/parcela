import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { BaseDatos } from "@/db";
import { movimientos } from "@/db/schema";
import { getApartados, getMovimiento, getMovimientos, getOpciones, getSaldos, type Opciones } from "@/lib/consultas";
import { crearDemo } from "@/lib/datos-iniciales";
import { borrarMovimiento, guardarMovimiento, MAX_MOVIMIENTOS_DEMO, type DatosMovimiento } from "@/lib/movimientos";
import { crearBase, crearUsuario } from "./base";

let db: BaseDatos;
let ana: Opciones;
let blas: Opciones;
let base: DatosMovimiento;

const cuenta = (o: Opciones, nombre: string) => o.cuentas.find((c) => c.nombre === nombre)!.id;
const categoria = (o: Opciones, nombre: string, grupo?: string) =>
  o.categorias.find((c) => c.nombre === nombre && (!grupo || c.grupo === grupo))!.id;
const apartado = (o: Opciones, nombre: string) => o.apartados.find((a) => a.nombre === nombre)!.id;
const saldos = async () => Object.fromEntries((await getSaldos(db, "ana")).map((c) => [c.nombre, c.saldoCent]));

beforeAll(async () => {
  db = await crearBase();
  for (const u of ["ana", "blas"]) await crearDemo(db, await crearUsuario(db, u), "2026-12-26");
  ana = await getOpciones(db, "ana");
  blas = await getOpciones(db, "blas");
  base = {
    tipo: "gasto_variable", importe: "12,50", fecha: "2026-12-26", periodo: "2026-12",
    cuentaId: cuenta(ana, "Día a día"), cuentaDestinoId: null, categoriaId: categoria(ana, "Ocio"), apartadoId: null,
    descripcion: "  Concierto  ",
  };
});

async function crear(datos: Partial<DatosMovimiento> = {}) {
  const r = await guardarMovimiento(db, "ana", null, { ...base, ...datos });
  if (!r.ok) throw new Error(JSON.stringify(r.errores));
  return r.id;
}

describe("crear, editar y borrar", () => {
  it("cambia el saldo al crear, al editar y al borrar", async () => {
    const antes = await saldos();
    const id = await crear();
    expect((await saldos())["Día a día"]).toBe(antes["Día a día"] - 1250);
    expect((await getMovimiento(db, "ana", id))!.descripcion).toBe("Concierto");

    const r = await guardarMovimiento(db, "ana", id, {
      ...base, tipo: "traspaso", importe: "1.000", cuentaId: cuenta(ana, "Nómina"), cuentaDestinoId: cuenta(ana, "Ahorro"),
    });
    expect(r).toMatchObject({ ok: true, id });
    expect(await saldos()).toEqual({ ...antes, "Nómina": antes["Nómina"] - 100000, "Ahorro": antes["Ahorro"] + 100000 });
    expect((await getMovimiento(db, "ana", id))!.categoriaId).toBeNull();

    expect(await borrarMovimiento(db, "ana", id)).toBe("2026-12");
    expect(await saldos()).toEqual(antes);
    expect(await borrarMovimiento(db, "ana", id)).toBeNull();
  });

  it("al dejar de ser traspaso olvida la cuenta de destino", async () => {
    const id = await crear({ tipo: "traspaso", cuentaDestinoId: cuenta(ana, "Ahorro") });
    await guardarMovimiento(db, "ana", id, { ...base, cuentaDestinoId: cuenta(ana, "Ahorro") });
    expect(await getMovimiento(db, "ana", id)).toMatchObject({ tipo: "gasto_variable", cuentaDestinoId: null });
    await borrarMovimiento(db, "ana", id);
  });

  it("un gasto con apartado baja ese apartado y no lo libre", async () => {
    const ver = async () => (await getApartados(db, "ana"))[0];
    const antes = await ver();
    const id = await crear({ cuentaId: cuenta(ana, "Ahorro"), apartadoId: apartado(ana, "Colchón") });
    const despues = await ver();
    expect(despues.apartados[0].saldoCent).toBe(antes.apartados[0].saldoCent - 1250);
    expect(despues.libreCent).toBe(antes.libreCent);
    await borrarMovimiento(db, "ana", id);
  });
});

describe("rechaza", () => {
  it.each<[string, () => Partial<Record<keyof DatosMovimiento, unknown>>, string]>([
    ["importe vacío", () => ({ importe: "" }), "importe"],
    ["importe cero", () => ({ importe: "0,00" }), "importe"],
    ["importe con letras", () => ({ importe: "doce" }), "importe"],
    ["importe enorme", () => ({ importe: "99999999999" }), "importe"],
    ["día inexistente", () => ({ fecha: "2026-02-30" }), "fecha"],
    ["mes inexistente", () => ({ periodo: "2026-13" }), "periodo"],
    ["tipo inventado", () => ({ tipo: "regalo" }), "tipo"],
    ["traspaso sin destino", () => ({ tipo: "traspaso" }), "cuentaDestinoId"],
    ["traspaso a la misma cuenta", () => ({ tipo: "traspaso", cuentaDestinoId: base.cuentaId }), "cuentaDestinoId"],
    ["categoría de ingreso en un gasto", () => ({ categoriaId: categoria(ana, "Nómina") }), "categoriaId"],
    ["apartado de otra cuenta", () => ({ apartadoId: apartado(ana, "Colchón") }), "apartadoId"],
    ["cuenta de otro usuario", () => ({ cuentaId: cuenta(blas, "Ahorro") }), "cuentaId"],
    ["destino de otro usuario", () => ({ tipo: "traspaso", cuentaDestinoId: cuenta(blas, "Ahorro") }), "cuentaDestinoId"],
    ["categoría de otro usuario", () => ({ categoriaId: categoria(blas, "Ocio") }), "categoriaId"],
    ["apartado de otro usuario", () => ({ cuentaId: cuenta(ana, "Ahorro"), apartadoId: apartado(blas, "Colchón") }), "apartadoId"],
  ])("%s", async (_, cambio, campo) => {
    const n = await db.$count(movimientos);
    const r = await guardarMovimiento(db, "ana", null, { ...base, ...cambio() });
    expect(r.ok).toBe(false);
    expect(Object.keys((r as { errores: object }).errores)).toEqual([campo]);
    expect(await db.$count(movimientos)).toBe(n);
  });

  it("datos que no son un formulario", async () => {
    for (const basura of [null, "x", {}, []]) expect((await guardarMovimiento(db, "ana", null, basura)).ok).toBe(false);
  });

  it("ver, editar o borrar lo de otro", async () => {
    const id = await crear();
    expect(await getMovimiento(db, "blas", id)).toBeUndefined();
    const suyo = { ...base, cuentaId: cuenta(blas, "Día a día"), categoriaId: null };
    expect(await guardarMovimiento(db, "blas", id, suyo)).toMatchObject({ ok: false });
    expect(await borrarMovimiento(db, "blas", id)).toBeNull();
    expect(await getMovimiento(db, "ana", id)).toMatchObject({ importeCent: 1250, userId: "ana" });
    await borrarMovimiento(db, "ana", id);
  });

  it("más movimientos de la cuenta en una demo llena, pero deja editar", async () => {
    const id = await crear();
    const faltan = MAX_MOVIMIENTOS_DEMO - (await db.$count(movimientos, eq(movimientos.userId, "ana")));
    await db.insert(movimientos).values(Array.from({ length: faltan }, () => ({
      userId: "ana", fecha: "2020-01-01", periodo: "2020-01", tipo: "ingreso" as const, cuentaId: base.cuentaId, importeCent: 1,
    })));
    expect(await guardarMovimiento(db, "ana", null, base, { demo: true })).toMatchObject({ ok: false });
    expect(await guardarMovimiento(db, "ana", id, base, { demo: true })).toMatchObject({ ok: true });
    await db.delete(movimientos).where(eq(movimientos.periodo, "2020-01"));
  });
});

describe("buscar y filtrar", () => {
  it("ignora mayúsculas y acentos, y mira descripción, categoría y cuenta", async () => {
    const id = await crear({ descripcion: "Peluquería ÑANDÚ" });
    for (const texto of ["peluqueria", "PELUQUERÍA", "nandu"]) {
      expect((await getMovimientos(db, "ana", { texto })).map((m) => m.id)).toEqual([id]);
    }
    expect((await getMovimientos(db, "ana", { texto: "alquiler" })).length).toBe(12);
    await borrarMovimiento(db, "ana", id);
  });

  it("trata % y _ como texto normal", async () => {
    const id = await crear({ descripcion: "Rebaja 50%" });
    expect((await getMovimientos(db, "ana", { texto: "%" })).map((m) => m.id)).toEqual([id]);
    expect(await getMovimientos(db, "ana", { texto: "_" })).toEqual([]);
    await borrarMovimiento(db, "ana", id);
  });

  it("combina filtros", async () => {
    const ahorro = cuenta(ana, "Ahorro");
    const gastos = await getMovimientos(db, "ana", { clase: "gasto", cuentaId: ahorro });
    expect(gastos.map((m) => m.descripcion)).toEqual(["Vuelos a Lisboa"]);
    const traspasos = await getMovimientos(db, "ana", { clase: "traspaso", cuentaId: ahorro, periodo: "2026-12" });
    expect(traspasos).toHaveLength(3);
    expect(await getMovimientos(db, "ana", { categoriaId: "ninguna" })).toEqual([]);
  });
});
