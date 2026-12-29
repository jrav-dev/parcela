import { beforeAll, describe, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { getDias, type DiaDeCuenta } from "@/lib/ahorro";
import { aniosCon, getCategoriasDeAnio, periodoDeAnio, resumirAnio } from "@/lib/anio";
import { getMovimientos, getOpciones, getResumenMensual, getSaldos } from "@/lib/consultas";
import { crearDemo } from "@/lib/datos-iniciales";
import { elegirMes, mesesVisibles } from "@/lib/fechas";
import { leerFiltros } from "@/lib/filtros-url";
import { guardarMovimiento } from "@/lib/movimientos";
import { crearBase, crearUsuario } from "./base";

let db: BaseDatos;
beforeAll(async () => {
  db = await crearBase();
  // Un año de datos que cruza de 2026 a 2027.
  for (const u of ["ana", "blas"]) await crearDemo(db, await crearUsuario(db, u), "2027-04-14");
});

const dia = (periodo: string, fecha: string, cent: Partial<DiaDeCuenta>): DiaDeCuenta => ({
  periodo, fecha, ingresosCent: 0, extraCent: 0, gastosCent: 0, traspasosCent: 0, ...cent,
});

describe("qué mes y qué años se ven", () => {
  it("se abre en el mes actual aunque haya algo apuntado para el siguiente o aún no haya nada", () => {
    expect(elegirMes(undefined, mesesVisibles(["2026-11", "2026-12", "2027-01"], "2026-12"), "2026-12")).toBe("2026-12");
    const enero = mesesVisibles(["2026-10", "2026-12"], "2027-01");
    expect(enero).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(elegirMes(undefined, enero, "2027-01")).toBe("2027-01");
    expect(elegirMes("2026-11", enero, "2027-01")).toBe("2026-11");
    expect(elegirMes("1999-01", enero, "2027-01")).toBe("2027-01");
    expect(elegirMes(undefined, ["2026-05"], "2027-01")).toBe("2026-05");
    expect(elegirMes(undefined, mesesVisibles([], "2027-01"), "2027-01")).toBeUndefined();
  });

  it("los años van seguidos y llegan al actual, o más allá si hay algo apuntado", () => {
    expect(aniosCon([], "2027-01-01")).toEqual([]);
    expect(aniosCon(["2026-03"], "2027-01-01")).toEqual([2026, 2027]);
    expect(aniosCon(["2024-03", "2027-01"], "2026-12-30")).toEqual([2024, 2025, 2026, 2027]);
  });

  it("lee el año de la URL, salvo que se pidan todos los meses", () => {
    expect(leerFiltros({ anio: "2026" })).toMatchObject({ anio: 2026, tandas: 1, filtrando: false });
    expect(leerFiltros({ anio: "2026", todo: "1" }).anio).toBeUndefined();
    expect(leerFiltros({ anio: "26", tandas: "-1" })).toMatchObject({ anio: undefined, tandas: 1 });
    expect(leerFiltros({ tandas: "9999" }).tandas).toBe(20);
  });
});

describe("resumen del año", () => {
  const dias = [
    dia("2026-01", "2026-01-10", { ingresosCent: 100000, gastosCent: -40000 }),
    dia("2026-04", "2026-03-30", { ingresosCent: 100000 }),
    dia("2026-04", "2026-04-20", { gastosCent: -30000 }),
    dia("2026-12", "2026-12-24", { gastosCent: -5000, extraCent: 20000 }),
    dia("2027-01", "2026-12-30", { ingresosCent: 110000 }),
    dia("2027-04", "2027-04-05", { gastosCent: -20000 }),
    dia("2027-05", "2027-04-14", { ingresosCent: 90000 }),
  ];

  it("compara el año en marcha con el mismo día del anterior", () => {
    const r = resumirAnio(dias, 2027, "2027-04-14", 50000);
    expect(r.estado).toBe("en curso");
    // La nómina del 30 de diciembre cuenta en enero; la de mayo, todavía no.
    expect(r.actual).toEqual({ ingresosCent: 110000, gastosCent: 20000, extraCent: 0, ahorroCent: 90000 });
    expect(r.previo).toMatchObject({ anio: 2026, ahorroCent: 160000, hasta: { mes: "2026-04", dia: 14 } });
    expect(r).toMatchObject({ empezoCent: 195000, quedaCent: 285000, adelantadoCent: 90000 });
    expect(r.meses.map((m) => m.actualCent)).toEqual([110000, 0, 0, -20000, ...Array(8).fill(null)]);
    expect(r.meses[3].previoCent).toBe(70000);
  });

  it("un año cerrado se ve entero, y el primero no tiene con qué compararse", () => {
    const r = resumirAnio(dias, 2026, "2027-04-14", 50000);
    expect(r).toMatchObject({ estado: "cerrado", empezoCent: 50000, quedaCent: 195000, adelantadoCent: 0, previo: null });
    expect(r.meses.every((m) => m.previoCent === null)).toBe(true);
    expect(resumirAnio(dias, 2027, "2028-02-01", 50000)).toMatchObject({
      estado: "cerrado", actual: { ahorroCent: 180000 }, previo: { ahorroCent: 125000, hasta: null },
    });
  });

  it("un año que no ha llegado enseña solo lo apuntado", () => {
    const r = resumirAnio(dias.slice(0, 5), 2027, "2026-12-30", 50000);
    expect(r).toMatchObject({ estado: "futuro", actual: { ahorroCent: 110000 }, previo: null });
    expect(resumirAnio(dias.slice(0, 5), 2026, "2026-12-30", 50000)).toMatchObject({ quedaCent: 195000, adelantadoCent: 110000 });
  });

  it("no compara con un año que empezó a medias", () => {
    const r = resumirAnio(dias.slice(1), 2027, "2027-04-14", 0);
    expect(r.previo).toBeNull();
    expect(r.meses.map((m) => m.previoCent).slice(0, 5)).toEqual([null, null, null, 70000, 0]);
  });

  it("al acabar un mes se compara con el mes entero", () => {
    expect(periodoDeAnio(2028, "2028-02-29").cortePrevio).toEqual({ mes: "2027-02", dia: 31 });
    expect(periodoDeAnio(2029, "2029-02-28").cortePrevio).toEqual({ mes: "2028-02", dia: 31 });
    expect(periodoDeAnio(2026, "2026-12-31")).toMatchObject({ estado: "en curso", entero: true });
    expect(periodoDeAnio(2026, "2026-11-30").entero).toBe(false);
  });
});

describe("el año con los datos guardados", () => {
  const HOY = "2027-04-14";
  it("cuadra con el resumen mensual, los saldos y las categorías", async () => {
    const [dias, saldos, meses] = await Promise.all([getDias(db, "ana", null), getSaldos(db, "ana"), getResumenMensual(db, "ana")]);
    const inicial = saldos.reduce((s, c) => s + c.saldoInicialCent, 0);
    const [a, b] = [2026, 2027].map((x) => resumirAnio(dias, x, HOY, inicial));
    expect(a.empezoCent).toBe(inicial);
    expect(b.empezoCent).toBe(a.quedaCent);
    expect(b.quedaCent + b.adelantadoCent).toBe(saldos.reduce((s, c) => s + c.saldoCent, 0));
    const de = (x: string) => meses.filter((m) => m.periodo.startsWith(x)).reduce((s, m) => s + m.ahorroCent, 0);
    expect([a.actual.ahorroCent, b.actual.ahorroCent]).toEqual([de("2026"), de("2027")]);
    const categorias = await getCategoriasDeAnio(db, "ana", 2027, HOY);
    expect(categorias.reduce((s, c) => s + c.actualCent, 0)).toBe(b.actual.gastosCent);
  });

  it("filtra los movimientos de un año por el mes en el que cuentan", async () => {
    const todos = await getMovimientos(db, "ana");
    const delAnio = await getMovimientos(db, "ana", { anio: 2026 });
    expect(delAnio).toEqual(todos.filter((m) => m.periodo.startsWith("2026")));
    expect(delAnio.length).toBeGreaterThan(0);
  });

  it("las categorías cortan el año anterior en el mismo día y no mezclan usuarios", async () => {
    const { cuentas, categorias } = await getOpciones(db, "ana");
    const categoriaId = categorias.find((c) => c.nombre === "Ocio")!.id;
    const antes = await getCategoriasDeAnio(db, "ana", 2027, HOY);
    const deBlas = await getCategoriasDeAnio(db, "blas", 2027, HOY);
    for (const [fecha, importe] of [["2026-04-14", "7"], ["2026-04-15", "11"], ["2027-04-10", "3"]]) {
      const r = await guardarMovimiento(db, "ana", null, {
        tipo: "gasto_variable", importe, fecha, periodo: fecha.slice(0, 7), cuentaId: cuentas[0].id, cuentaDestinoId: null, categoriaId, apartadoId: null, descripcion: "",
      });
      expect(r.ok).toBe(true);
    }
    const ocio = (l: typeof antes) => l.find((c) => c.filtro === `categoria=${categoriaId}`) ?? { actualCent: 0, previoCent: 0 };
    const despues = ocio(await getCategoriasDeAnio(db, "ana", 2027, HOY));
    expect([despues.actualCent - ocio(antes).actualCent, despues.previoCent - ocio(antes).previoCent]).toEqual([300, 700]);
    expect(await getCategoriasDeAnio(db, "blas", 2027, HOY)).toEqual(deBlas);
  });
});
