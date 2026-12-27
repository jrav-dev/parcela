import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { movimientos, repetidos, user } from "@/db/schema";
import { getMovimientos, getOpciones, getSaldos } from "@/lib/consultas";
import { archivarCuenta, borrarApartado, borrarCuenta, guardarCuenta } from "@/lib/cuentas";
import { crearDemo } from "@/lib/datos-iniciales";
import { borrarMovimiento, guardarMovimiento } from "@/lib/movimientos";
import {
  aceptarSugerencias, borrarRepetido, confirmarMes, getRepetidos, getSugerencias, guardarRepetido, omitirMes, pausarRepetido, ponerAlDia, ponerAlDiaATodos,
} from "@/lib/repetidos";
import { crearBase, crearUsuario } from "./base";

const HOY = "2026-12-27";
let db: BaseDatos;
let op: Awaited<ReturnType<typeof getOpciones>>;
beforeAll(async () => {
  db = await crearBase();
});
beforeEach(async () => {
  await db.delete(user);
  for (const u of ["ana", "blas"]) await crearDemo(db, await crearUsuario(db, u), HOY);
  await db.delete(repetidos);
  op = await getOpciones(db, "ana");
});

const cuenta = (n: string) => op.cuentas.find((c) => c.nombre === n)!.id;
const categoria = (n: string, grupo = "gasto_fijo") => op.categorias.find((c) => c.nombre === n && c.grupo === grupo)!.id;
const datos = (cambio = {}) => ({
  tipo: "gasto_fijo", importe: "14,99", cuentaId: cuenta("Nómina"), cuentaDestinoId: null, categoriaId: categoria("Suscripciones"),
  apartadoId: null, descripcion: "Cine en casa", proxima: "2026-12-21", frecuencia: "mensual", cuentaMesSiguiente: false, automatico: true, ...cambio,
});
const crear = async (cambio = {}) => {
  const r = await guardarRepetido(db, "ana", null, datos(cambio), HOY);
  if (!r.ok) throw new Error(JSON.stringify(r.errores));
  return r.id;
};
const apuntados = () => db.select().from(movimientos).where(and(eq(movimientos.userId, "ana"), eq(movimientos.descripcion, "Cine en casa"))).orderBy(movimientos.fecha);
const uno = async (id: number, hoy = HOY) => (await getRepetidos(db, "ana", hoy)).find((r) => r.id === id)!;

describe("automáticos", () => {
  it("se apuntan una sola vez por mes, aunque se llame varias veces a la vez", async () => {
    await crear();
    const n = await Promise.all([1, 2, 3].map(() => ponerAlDia(db, "ana", HOY)));
    expect(n.reduce((a, b) => a + b)).toBe(1);
    expect(await ponerAlDia(db, "ana", HOY)).toBe(0);
    expect(await ponerAlDia(db, "ana", "2027-02-28")).toBe(2);
    expect((await apuntados()).map((m) => m.fecha)).toEqual(["2026-12-21", "2027-01-21", "2027-02-21"]);
  });

  it("lo que se borra a mano no vuelve", async () => {
    await crear();
    await ponerAlDia(db, "ana", HOY);
    await borrarMovimiento(db, "ana", (await apuntados())[0].id);
    expect(await ponerAlDia(db, "ana", HOY)).toBe(0);
    expect(await apuntados()).toHaveLength(0);
  });

  it("un cambio de precio no toca los meses anteriores", async () => {
    const id = await crear();
    await ponerAlDia(db, "ana", HOY);
    expect(await guardarRepetido(db, "ana", id, datos({ importe: "17,99", proxima: "2027-01-21" }), HOY)).toMatchObject({ ok: true });
    await ponerAlDia(db, "ana", "2027-01-21");
    expect((await apuntados()).map((m) => m.importeCent)).toEqual([1499, 1799]);
  });

  it("la nómina puede contar en el mes siguiente", async () => {
    await crear({ tipo: "ingreso", categoriaId: categoria("Nómina", "ingreso"), cuentaMesSiguiente: true });
    await ponerAlDia(db, "ana", HOY);
    expect(await apuntados()).toMatchObject([{ fecha: "2026-12-21", periodo: "2027-01" }]);
  });

  it("la tarea diaria no mezcla usuarios y se salta los que preguntan y los pausados", async () => {
    await crear();
    await crear({ automatico: false });
    await pausarRepetido(db, "ana", await crear(), true, HOY);
    expect(await ponerAlDiaATodos(db, HOY)).toBe(1);
    expect(await getMovimientos(db, "blas", { texto: "Cine en casa" })).toHaveLength(0);
  });
});

describe("los que preguntan", () => {
  it("esperan a que se confirmen y recuerdan el último importe", async () => {
    const id = await crear({ automatico: false });
    expect(await ponerAlDia(db, "ana", HOY)).toBe(0);
    expect((await uno(id)).pendientes).toEqual(["2026-12-21"]);
    expect(await confirmarMes(db, "ana", id, "2026-12", "20,50", HOY)).toMatchObject({ ok: true });
    expect(await confirmarMes(db, "ana", id, "2026-12", "20,50", HOY)).toMatchObject({ ok: false });
    expect(await apuntados()).toMatchObject([{ fecha: "2026-12-21", importeCent: 2050 }]);
    expect(await uno(id)).toMatchObject({ importeCent: 2050, pendientes: [], siguiente: "2027-01-21" });
  });

  it("se puede saltar un mes", async () => {
    const id = await crear({ automatico: false });
    expect(await omitirMes(db, "ana", id, "2026-12", HOY)).toMatchObject({ ok: true });
    expect((await uno(id)).pendientes).toEqual([]);
    expect(await confirmarMes(db, "ana", id, "2026-12", "5", HOY)).toMatchObject({ ok: false });
    expect(await apuntados()).toHaveLength(0);
  });

  it("si llega antes de lo previsto se apunta con la fecha de hoy, pero no meses futuros", async () => {
    const id = await crear({ automatico: false, proxima: "2026-12-30" });
    expect(await confirmarMes(db, "ana", id, "2027-01", "5", HOY)).toMatchObject({ ok: false });
    expect(await confirmarMes(db, "ana", id, "2026-12", "5", HOY)).toMatchObject({ ok: true });
    expect(await apuntados()).toMatchObject([{ fecha: HOY }]);
    expect((await uno(id)).siguiente).toBe("2027-01-30");
  });

  it("rechaza importes y meses que no valen", async () => {
    const id = await crear({ automatico: false });
    expect(await confirmarMes(db, "ana", id, "2026-12", "0", HOY)).toMatchObject({ errores: { importe: expect.any(String) } });
    expect(await confirmarMes(db, "ana", id, "2026-11", "5", HOY)).toMatchObject({ ok: false });
    expect(await confirmarMes(db, "ana", id, "nunca", "5", HOY)).toMatchObject({ ok: false });
  });
});

describe("cambios", () => {
  it("al editarlo en un mes corto conserva el día 31", async () => {
    const id = await crear({ proxima: "2026-12-31" });
    await guardarRepetido(db, "ana", id, datos({ importe: "9", proxima: "2027-02-28" }), "2027-02-10");
    expect(await uno(id, "2027-02-28")).toMatchObject({ dia: 31, desde: "2026-12", importeCent: 900, siguiente: "2027-03-31" });
  });

  it("al reanudar no apunta lo que pasó en pausa", async () => {
    const id = await crear({ proxima: "2026-12-30" });
    await pausarRepetido(db, "ana", id, true, HOY);
    expect(await ponerAlDia(db, "ana", "2027-03-10")).toBe(0);
    await pausarRepetido(db, "ana", id, false, "2027-03-10");
    expect(await ponerAlDia(db, "ana", "2027-03-10")).toBe(0);
    expect(await ponerAlDia(db, "ana", "2027-03-30")).toBe(1);
  });

  it("al borrarlo se conservan sus movimientos", async () => {
    const id = await crear();
    await ponerAlDia(db, "ana", HOY);
    expect(await borrarRepetido(db, "ana", id)).toMatchObject({ ok: true });
    expect(await apuntados()).toHaveLength(1);
  });

  it("valida fechas y no deja usar ni tocar lo de otra persona", async () => {
    const mal = async (c: object) => guardarRepetido(db, "ana", null, datos(c), HOY);
    expect(await mal({ proxima: "2026-10-31" })).toMatchObject({ errores: { proxima: expect.any(String) } });
    expect(await mal({ proxima: "2029-12-31" })).toMatchObject({ errores: { proxima: expect.any(String) } });
    expect(await mal({ frecuencia: "diaria" })).toMatchObject({ errores: { frecuencia: expect.any(String) } });
    const ajena = (await getOpciones(db, "blas")).cuentas[0].id;
    expect(await mal({ cuentaId: ajena })).toMatchObject({ errores: { cuentaId: expect.any(String) } });
    const id = await crear({ automatico: false });
    for (const r of [
      await guardarRepetido(db, "blas", id, datos(), HOY),
      await pausarRepetido(db, "blas", id, true, HOY),
      await confirmarMes(db, "blas", id, "2026-12", "5", HOY),
      await omitirMes(db, "blas", id, "2026-12", HOY),
      await borrarRepetido(db, "blas", id),
    ]) expect(r.ok).toBe(false);
    expect(await uno(id)).toMatchObject({ pausado: false, pendientes: ["2026-12-21"] });
  });
});

describe("cuentas y apartados", () => {
  it("archivar la cuenta lo pausa, y no se reanuda hasta recuperarla", async () => {
    const nueva = (await guardarCuenta(db, "ana", null, { nombre: "Otra", tipo: "corriente", saldoInicial: "" })) as { id: number };
    const id = await crear({ cuentaId: nueva.id, proxima: "2026-12-30" });
    expect(await borrarCuenta(db, "ana", nueva.id)).toMatchObject({ ok: false });
    expect(await archivarCuenta(db, "ana", nueva.id, true)).toMatchObject({ ok: true });
    expect((await uno(id)).pausado).toBe(true);
    expect(await pausarRepetido(db, "ana", id, false, HOY)).toMatchObject({ ok: false });
    await archivarCuenta(db, "ana", nueva.id, false);
    expect(await pausarRepetido(db, "ana", id, false, HOY)).toMatchObject({ ok: true });
  });

  it("borrar un apartado vacío deja el repetido sobre el dinero libre", async () => {
    const { guardarApartado } = await import("@/lib/cuentas");
    const a = (await guardarApartado(db, "ana", null, { nombre: "Moto", cuentaId: cuenta("Ahorro"), objetivo: "", recibeIntereses: false, inicial: "" })) as { id: number };
    const id = await crear({ tipo: "traspaso", categoriaId: null, cuentaDestinoId: cuenta("Ahorro"), apartadoId: a.id, proxima: "2026-12-30" });
    expect((await uno(id)).apartado).toBe("Moto");
    expect(await borrarApartado(db, "ana", a.id)).toMatchObject({ ok: true });
    expect(await uno(id)).toMatchObject({ apartadoId: null, pausado: false });
  });
});

describe("detección", () => {
  it("encuentra lo que se repite y distingue lo que cambia de importe", async () => {
    const s = await getSugerencias(db, "ana", HOY);
    const de = (d: string | null, c?: string) => s.find((x) => x.descripcion === d && (!c || x.categoria === c));
    expect(de(null, "Alquiler")).toMatchObject({ importeCent: 64000, automatico: true, dia: 1, proxima: "2027-01-01" });
    expect(de("Música")).toMatchObject({ automatico: true, proxima: "2027-01-05" });
    expect(de("Series")).toMatchObject({ automatico: true, proxima: "2027-01-08" });
    // Internet ya está en diciembre y la luz no, aunque compartan categoría.
    expect(de("Internet")).toMatchObject({ automatico: true, proxima: "2027-01-12" });
    expect(de("Luz y gas")).toMatchObject({ automatico: false, proxima: "2026-12-10" });
    expect(s.filter((x) => x.tipo === "traspaso")).toHaveLength(4);
    expect(s.some((x) => x.tipo === "gasto_variable")).toBe(false);
  });

  it("al aceptar uno de dos parecidos, el otro se sigue proponiendo", async () => {
    const s = await getSugerencias(db, "ana", HOY);
    const internet = s.find((x) => x.descripcion === "Internet")!;
    expect(await aceptarSugerencias(db, "ana", [internet.clave, "inventada"], HOY)).toBe(1);
    const quedan = await getSugerencias(db, "ana", HOY);
    expect(quedan).toHaveLength(s.length - 1);
    expect(quedan.map((x) => x.descripcion)).toContain("Luz y gas");
    expect(quedan.map((x) => x.descripcion)).not.toContain("Internet");
  });

  it("aceptarlo todo y ponerse al día no duplica nada de este mes", async () => {
    const saldo = async () => (await getSaldos(db, "ana")).map((c) => c.saldoCent);
    const antes = await saldo();
    const s = await getSugerencias(db, "ana", HOY);
    expect(await aceptarSugerencias(db, "ana", s.map((x) => x.clave), HOY)).toBe(s.length);
    expect(await getSugerencias(db, "ana", HOY)).toEqual([]);
    // Solo queda la luz, que pregunta.
    expect(await ponerAlDia(db, "ana", HOY)).toBe(0);
    expect(await saldo()).toEqual(antes);
  });

  it("reconoce la nómina de fin de mes que cuenta en el siguiente y no la repite si ya llegó", async () => {
    const nomina = (fecha: string, periodo: string) =>
      guardarMovimiento(db, "ana", null, {
        tipo: "ingreso", importe: "1.500", fecha, periodo, cuentaId: cuenta("Día a día"), cuentaDestinoId: null,
        categoriaId: categoria("Nómina", "ingreso"), apartadoId: null, descripcion: "",
      });
    for (const [f, p] of [["2026-08-31", "2026-09"], ["2026-09-30", "2026-10"], ["2026-10-31", "2026-11"], ["2026-11-30", "2026-12"]]) await nomina(f, p);
    const mia = async () => (await getSugerencias(db, "ana", HOY)).find((x) => x.cuenta === "Día a día" && x.tipo === "ingreso");
    expect(await mia()).toMatchObject({ dia: 31, automatico: false, cuentaMesSiguiente: true, proxima: "2026-12-31" });
    await nomina("2026-12-24", "2027-01");
    expect(await mia()).toMatchObject({ proxima: "2027-01-31" });
  });
});
