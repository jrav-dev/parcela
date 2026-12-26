import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { BaseDatos } from "@/db";
import { categorias, cuentas, movimientos, user } from "@/db/schema";
import { getApartados, getGastosPorCategoria, getMovimientos, getResumenMensual, getSaldos } from "@/lib/consultas";
import { crearDemo } from "@/lib/datos-iniciales";
import { borrarDemosCaducadas, demoCaducada } from "@/lib/demos";
import { emailPermitido } from "@/lib/permitidos";
import { crearBase, crearUsuario } from "./base";

let db: BaseDatos;
const HOY = "2026-12-26";

beforeAll(async () => {
  db = await crearBase();
  for (const id of ["ana", "blas"]) await crearDemo(db, await crearUsuario(db, id), HOY);
  await crearUsuario(db, "vacia");
});

describe("separación entre usuarios", () => {
  it("quien no tiene datos no ve los de nadie", async () => {
    expect(await getSaldos(db, "vacia")).toEqual([]);
    expect(await getResumenMensual(db, "vacia")).toEqual([]);
    expect(await getApartados(db, "vacia")).toEqual([]);
    expect(await getMovimientos(db, "vacia")).toEqual([]);
    expect(await getGastosPorCategoria(db, "vacia", "2026-12")).toEqual({ mesesDeMedia: 0, categorias: [] });
    const [ahorro] = await getApartados(db, "ana");
    expect(await getMovimientos(db, "vacia", { apartadoId: ahorro.apartados[0].id })).toEqual([]);
  });

  it("un movimiento de Ana no cambia nada de Blas", async () => {
    const antes = await Promise.all([getSaldos(db, "blas"), getResumenMensual(db, "blas"), getApartados(db, "blas")]);
    const [cuenta] = await getSaldos(db, "ana");
    await db.insert(movimientos).values({
      userId: "ana", fecha: HOY, periodo: "2026-12", tipo: "ingreso", cuentaId: cuenta.id, importeCent: 99900,
    });
    const [despues] = await getSaldos(db, "ana");
    expect(despues.saldoCent).toBe(cuenta.saldoCent + 99900);
    expect(await Promise.all([getSaldos(db, "blas"), getResumenMensual(db, "blas"), getApartados(db, "blas")])).toEqual(antes);
  });

  it("la base de datos rechaza usar la cuenta o la categoría de otro", async () => {
    const [deBlas] = await getSaldos(db, "blas");
    const [deAna] = await getSaldos(db, "ana");
    const [catBlas] = await db.select().from(categorias).where(eq(categorias.userId, "blas")).limit(1);
    const base = { userId: "ana", fecha: HOY, periodo: "2026-12", importeCent: 100 } as const;
    const restriccion = (nombre: string) => ({ cause: expect.objectContaining({ constraint: nombre }) });
    await expect(db.insert(movimientos).values({ ...base, tipo: "ingreso", cuentaId: deBlas.id }))
      .rejects.toMatchObject(restriccion("movimientos_cuenta_fk"));
    await expect(db.insert(movimientos).values({ ...base, tipo: "traspaso", cuentaId: deAna.id, cuentaDestinoId: deBlas.id }))
      .rejects.toMatchObject(restriccion("movimientos_destino_fk"));
    await expect(db.insert(movimientos).values({ ...base, tipo: "ingreso", cuentaId: deAna.id, categoriaId: catBlas.id }))
      .rejects.toMatchObject(restriccion("movimientos_categoria_fk"));
  });
});

describe("cuentas de la demo", () => {
  it("el patrimonio del resumen coincide con la suma de saldos", async () => {
    const saldos = await getSaldos(db, "blas");
    const resumen = await getResumenMensual(db, "blas");
    expect(resumen).toHaveLength(12);
    expect(resumen.at(-1)!.patrimonioCent).toBe(saldos.reduce((s, c) => s + c.saldoCent, 0));
    expect(saldos.every((c) => c.saldoCent > 0)).toBe(true);
  });

  it("apartados más libre suman el saldo, y nada queda en negativo", async () => {
    const [ahorro] = await getApartados(db, "blas");
    const apartado = ahorro.apartados.reduce((s, a) => s + a.saldoCent, 0);
    expect(apartado + ahorro.libreCent).toBe(ahorro.cuenta.saldoCent);
    expect(ahorro.apartados).toHaveLength(4);
    expect([ahorro.libreCent, ...ahorro.apartados.map((a) => a.saldoCent)].every((c) => c >= 0)).toBe(true);
  });

  it("funciona en cualquier día del mes y no inventa movimientos futuros", async () => {
    for (const [id, dia] of [["d1", "2027-01-01"], ["d2", "2028-02-29"]]) {
      await crearDemo(db, await crearUsuario(db, id), dia);
      const [ultimo] = await getMovimientos(db, id, { limite: 1 });
      expect(ultimo.fecha <= dia).toBe(true);
    }
  });
});

describe("detalle por mes y por apartado", () => {
  it("las categorías de un mes suman sus gastos", async () => {
    const mes = (await getResumenMensual(db, "blas")).at(-2)!;
    const { categorias: cats, mesesDeMedia } = await getGastosPorCategoria(db, "blas", mes.periodo);
    expect(cats.reduce((s, c) => s + c.actualCent, 0)).toBe(mes.gastosCent);
    expect(mesesDeMedia).toBe(6);
    expect(cats.find((c) => c.nombre === "Alquiler")).toMatchObject({ actualCent: 64000, mediaCent: 64000 });
  });

  it("en el primer mes no hay media con la que comparar", async () => {
    const [primero] = await getResumenMensual(db, "blas");
    expect((await getGastosPorCategoria(db, "blas", primero.periodo)).mesesDeMedia).toBe(0);
  });

  it("los movimientos de un apartado cuadran con su saldo", async () => {
    const [ahorro] = await getApartados(db, "blas");
    const viaje = ahorro.apartados.find((a) => a.nombre === "Viaje a Lisboa")!;
    const movs = await getMovimientos(db, "blas", { apartadoId: viaje.id });
    expect(movs.some((m) => !m.entraEnApartado)).toBe(true);
    expect(movs.reduce((s, m) => s + (m.entraEnApartado ? m.importeCent : -m.importeCent), 0)).toBe(viaje.saldoCent);
  });
});

describe("caducidad de las demos", () => {
  it("borra solo las demos de más de 24 horas, con todos sus datos", async () => {
    const ahora = new Date("2026-12-26T12:00:00Z");
    const hace = (h: number) => new Date(ahora.getTime() - h * 3_600_000);
    await crearDemo(db, await crearUsuario(db, "vieja", { isAnonymous: true, createdAt: hace(25) }), HOY);
    await crearDemo(db, await crearUsuario(db, "reciente", { isAnonymous: true, createdAt: hace(23) }), HOY);
    await crearUsuario(db, "real-antiguo", { isAnonymous: false, createdAt: hace(9999) });

    expect(await borrarDemosCaducadas(db, ahora)).toBe(1);
    const quedan = (await db.select({ id: user.id }).from(user)).map((u) => u.id);
    expect(quedan).toEqual(expect.arrayContaining(["reciente", "real-antiguo", "ana", "blas"]));
    expect(quedan).not.toContain("vieja");
    expect(await db.select().from(movimientos).where(eq(movimientos.userId, "vieja"))).toEqual([]);
    expect(await db.select().from(cuentas).where(eq(cuentas.userId, "vieja"))).toEqual([]);
    expect(demoCaducada(hace(25), ahora)).toBe(true);
    expect(demoCaducada(hace(23), ahora)).toBe(false);
  });
});

describe("quién puede crear cuenta", () => {
  it("solo emails verificados de la lista", () => {
    const lista = "yo@ejemplo.test, Otra@Ejemplo.test";
    expect(emailPermitido({ email: "YO@ejemplo.test", emailVerified: true }, lista)).toBe(true);
    expect(emailPermitido({ email: "yo@ejemplo.test", emailVerified: false }, lista)).toBe(false);
    expect(emailPermitido({ email: "intruso@ejemplo.test", emailVerified: true }, lista)).toBe(false);
    expect(emailPermitido({ email: "yo@ejemplo.test", emailVerified: true }, "")).toBe(false);
  });
});
