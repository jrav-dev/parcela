import { beforeAll, describe, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { compararMes, getDias, mesesSeguidos, resumirMeses, type DiaDeCuenta } from "@/lib/ahorro";
import { topeDeBarras } from "@/lib/barras";
import { getResumenMensual, getSaldos } from "@/lib/consultas";
import { crearDemo } from "@/lib/datos-iniciales";
import { crearBase, crearUsuario } from "./base";

const HOY = "2026-12-26";
let db: BaseDatos;
beforeAll(async () => {
  db = await crearBase();
  for (const u of ["ana", "blas"]) await crearDemo(db, await crearUsuario(db, u), HOY);
  await crearUsuario(db, "nueva");
});

const dia = (periodo: string, fecha: string, cent: Partial<DiaDeCuenta>): DiaDeCuenta => ({
  periodo, fecha, ingresosCent: 0, extraCent: 0, gastosCent: 0, traspasosCent: 0, ...cent,
});

describe("ahorro con los datos guardados", () => {
  it("lo que queda cada mes suma el cambio de saldo de cada cuenta", async () => {
    const saldos = await getSaldos(db, "ana");
    expect(saldos.length).toBeGreaterThan(2);
    for (const c of saldos) {
      const dias = await getDias(db, "ana", c.id);
      const meses = resumirMeses(dias, mesesSeguidos(dias, "2026-12"), true);
      expect(meses.reduce((s, m) => s + m.quedaCent, 0)).toBe(c.saldoCent - c.saldoInicialCent);
    }
  });

  it("el conjunto coincide con el resumen del panel", async () => {
    const dias = await getDias(db, "ana", null);
    const resumen = await getResumenMensual(db, "ana");
    const meses = resumirMeses(dias, resumen.map((r) => r.periodo), false);
    expect(meses.map((m) => [m.quedaCent, m.extraCent])).toEqual(resumen.map((r) => [r.ahorroCent, r.extraCent]));
    expect(meses.every((m) => m.traspasosCent === 0)).toBe(true);
  });

  it("no enseña cuentas de otra persona ni falla sin datos", async () => {
    const [ajena] = await getSaldos(db, "blas");
    expect(await getDias(db, "ana", ajena.id)).toEqual([]);
    expect(await getDias(db, "nueva", null)).toEqual([]);
    expect(mesesSeguidos([], "2026-12")).toEqual([]);
  });
});

describe("comparar con el mes anterior", () => {
  const dias = [
    dia("2026-11", "2026-10-30", { ingresosCent: 150000 }),
    dia("2026-11", "2026-11-10", { gastosCent: -50000 }),
    dia("2026-11", "2026-11-27", { traspasosCent: -30000 }),
    dia("2026-11", "2026-12-02", { gastosCent: -20000 }),
    dia("2026-12", "2026-11-29", { ingresosCent: 160000 }),
    dia("2026-12", "2026-12-05", { gastosCent: -40000 }),
    dia("2026-12", "2026-12-08", { extraCent: 1000 }),
  ];

  it("corta el mes anterior en el mismo día e incluye la nómina adelantada", () => {
    const c = compararMes(dias, "2026-12", "2026-12-15", true);
    expect(c).toMatchObject({ estado: "en curso", previo: { periodo: "2026-11", dia: 15, finalCent: 50000 } });
    expect(c.actual.quedaCent).toBe(121000);
    expect(c.previo!.entonces).toMatchObject({ entradasCent: 150000, gastosCent: -50000, traspasosCent: 0, quedaCent: 100000 });
    expect(c.linea).toHaveLength(31);
    expect(c.linea[0]).toEqual({ dia: 1, actualCent: 160000, previoCent: 150000 });
    expect(c.linea[14]).toEqual({ dia: 15, actualCent: 121000, previoCent: 100000 });
    expect(c.linea[15].actualCent).toBeNull();
    expect(c.linea[29].previoCent).toBe(50000);
    expect(c.linea[30].previoCent).toBeNull();
  });

  it("los extraordinarios pueden ir aparte", () => {
    const { actual } = compararMes(dias, "2026-12", "2026-12-15", false);
    expect(actual).toMatchObject({ quedaCent: 120000, extraCent: 1000 });
  });

  it("un mes cerrado, o su último día, se comparan con el anterior entero", () => {
    expect(compararMes(dias, "2026-12", "2027-01-10", true)).toMatchObject({ estado: "cerrado", previo: { dia: null, entonces: { quedaCent: 50000 } } });
    expect(compararMes(dias, "2026-12", "2026-12-31", true).previo!.dia).toBeNull();
    expect(compararMes(dias, "2026-12", "2026-12-30", true).previo!.dia).toBeNull();
    // Febrero acaba el 28: el día 28 ya es el mes entero, aunque enero tenga 31.
    const eneroYFebrero = [dia("2027-01", "2027-01-30", { gastosCent: -100 }), dia("2027-02", "2027-02-01", { gastosCent: -50 })];
    expect(compararMes(eneroYFebrero, "2027-02", "2027-02-28", true).previo).toMatchObject({ dia: null, finalCent: -100 });
  });

  it("no compara el primer mes ni uno que aún no ha empezado", () => {
    expect(compararMes(dias, "2026-11", "2026-12-15", true).previo).toBeNull();
    expect(compararMes(dias, "2026-12", "2026-11-29", true)).toMatchObject({ estado: "futuro", previo: null });
  });

  it("lo apuntado con fecha futura ya cuenta, y la línea acaba en el mismo importe", () => {
    const c = compararMes([...dias, dia("2026-12", "2026-12-28", { gastosCent: -5000 })], "2026-12", "2026-12-15", true);
    expect(c.actual.quedaCent).toBe(116000);
    expect(c.linea[14].actualCent).toBe(116000);
  });

  it("un mes sin movimientos sale con cero", () => {
    const conHueco = [dia("2026-10", "2026-10-01", { ingresosCent: 100 }), dia("2026-12", "2026-12-01", { gastosCent: -40 })];
    const meses = mesesSeguidos(conHueco, "2027-01");
    expect(meses).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(resumirMeses(conHueco, meses, true).map((m) => m.quedaCent)).toEqual([100, 0, -40, 0]);
    expect(compararMes(conHueco, "2026-12", "2026-12-15", true).previo).toMatchObject({ finalCent: 0 });
  });
});

describe("tope de las barras", () => {
  it("solo recorta cuando un mes deja diminutos a los demás", () => {
    expect(topeDeBarras([100, -200, 300, 250])).toBeNull();
    expect(topeDeBarras([100, -200, 300, 20000])).toBe(450);
    expect(topeDeBarras([0, 0, 0, 500])).toBeNull();
    expect(topeDeBarras([100, 20000])).toBeNull();
  });
});
