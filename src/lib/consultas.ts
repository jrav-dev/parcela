import { and, asc, between, desc, eq, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { BaseDatos } from "@/db";
import { apartados, categorias, cuentas, movimientos, reasignaciones } from "@/db/schema";
import { sumarMeses } from "./fechas";

// Regla de este módulo: toda consulta recibe el usuario y filtra por él.

const suma = (expr: ReturnType<typeof sql>) => sql<number>`COALESCE(SUM(${expr}), 0)`.mapWith(Number);

/** Saldo = inicial + ingresos − gastos − traspasos que salen + traspasos que entran. */
export async function getSaldos(db: BaseDatos, userId: string) {
  const [lista, origen, destino] = await Promise.all([
    db.select().from(cuentas).where(eq(cuentas.userId, userId)).orderBy(asc(cuentas.orden), asc(cuentas.id)),
    db
      .select({
        id: movimientos.cuentaId,
        total: suma(
          sql`CASE WHEN ${movimientos.tipo} = 'ingreso' THEN ${movimientos.importeCent} ELSE -${movimientos.importeCent} END`,
        ),
      })
      .from(movimientos)
      .where(eq(movimientos.userId, userId))
      .groupBy(movimientos.cuentaId),
    db
      .select({ id: movimientos.cuentaDestinoId, total: suma(sql`${movimientos.importeCent}`) })
      .from(movimientos)
      .where(and(eq(movimientos.userId, userId), eq(movimientos.tipo, "traspaso")))
      .groupBy(movimientos.cuentaDestinoId),
  ]);
  const efecto = new Map<number | null, number>();
  for (const f of [...origen, ...destino]) efecto.set(f.id, (efecto.get(f.id) ?? 0) + f.total);
  return lista.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    tipo: c.tipo,
    saldoCent: c.saldoInicialCent + (efecto.get(c.id) ?? 0),
  }));
}

/** Totales por mes. Los traspasos no cuentan; los ingresos extraordinarios van aparte. */
export async function getResumenMensual(db: BaseDatos, userId: string) {
  const si = (cond: ReturnType<typeof sql>) => suma(sql`CASE WHEN ${cond} THEN ${movimientos.importeCent} ELSE 0 END`);
  const extra = sql`COALESCE(${categorias.extraordinaria}, false)`;
  const [filas, [{ inicial }]] = await Promise.all([
    db
      .select({
        periodo: movimientos.periodo,
        ingresosCent: si(sql`${movimientos.tipo} = 'ingreso' AND NOT ${extra}`),
        extraCent: si(sql`${movimientos.tipo} = 'ingreso' AND ${extra}`),
        fijosCent: si(sql`${movimientos.tipo} = 'gasto_fijo'`),
        variablesCent: si(sql`${movimientos.tipo} = 'gasto_variable'`),
        ajenosCent: si(sql`${movimientos.tipo} = 'gasto_ajeno'`),
      })
      .from(movimientos)
      .leftJoin(categorias, and(eq(categorias.id, movimientos.categoriaId), eq(categorias.userId, userId)))
      .where(eq(movimientos.userId, userId))
      .groupBy(movimientos.periodo)
      .orderBy(asc(movimientos.periodo)),
    db
      .select({ inicial: suma(sql`${cuentas.saldoInicialCent}`) })
      .from(cuentas)
      .where(eq(cuentas.userId, userId)),
  ]);
  let patrimonioCent = inicial;
  return filas.map((f) => {
    const gastosCent = f.fijosCent + f.variablesCent + f.ajenosCent;
    const ahorroCent = f.ingresosCent - gastosCent;
    patrimonioCent += ahorroCent + f.extraCent;
    return { ...f, gastosCent, ahorroCent, patrimonioCent };
  });
}

/** Lo reservado en cada apartado y, por cuenta, lo que queda libre. */
export async function getApartados(db: BaseDatos, userId: string) {
  const [lista, movs, cambios, saldos] = await Promise.all([
    db
      .select()
      .from(apartados)
      .where(and(eq(apartados.userId, userId), eq(apartados.cerrado, false)))
      .orderBy(asc(apartados.orden), asc(apartados.id)),
    db
      .select({
        id: movimientos.apartadoId,
        // Suma si el dinero entra en la cuenta del apartado y resta si sale de ella.
        total: suma(sql`CASE
          WHEN ${movimientos.tipo} = 'ingreso' THEN ${movimientos.importeCent}
          WHEN ${movimientos.cuentaDestinoId} = ${apartados.cuentaId} THEN ${movimientos.importeCent}
          ELSE -${movimientos.importeCent} END`),
      })
      .from(movimientos)
      .innerJoin(apartados, and(eq(apartados.id, movimientos.apartadoId), eq(apartados.userId, userId)))
      .where(eq(movimientos.userId, userId))
      .groupBy(movimientos.apartadoId),
    db.select().from(reasignaciones).where(eq(reasignaciones.userId, userId)),
    getSaldos(db, userId),
  ]);
  const total = new Map<number, number>();
  const sumar = (id: number | null, cent: number) => id !== null && total.set(id, (total.get(id) ?? 0) + cent);
  for (const m of movs) sumar(m.id, m.total);
  for (const r of cambios) {
    sumar(r.origenId, -r.importeCent);
    sumar(r.destinoId, r.importeCent);
  }
  return saldos
    .map((cuenta) => {
      const suyos = lista
        .filter((a) => a.cuentaId === cuenta.id)
        .map((a) => ({ id: a.id, nombre: a.nombre, objetivoCent: a.objetivoCent, color: lista.indexOf(a), saldoCent: total.get(a.id) ?? 0 }));
      return {
        cuenta,
        apartados: suyos,
        libreCent: cuenta.saldoCent - suyos.reduce((s, a) => s + a.saldoCent, 0),
      };
    })
    .filter((c) => c.apartados.length > 0);
}

/** Movimientos del usuario, del más reciente al más antiguo. */
export async function getMovimientos(
  db: BaseDatos,
  userId: string,
  filtro: { periodo?: string; apartadoId?: number; limite?: number } = {},
) {
  const destino = alias(cuentas, "destino");
  const consulta = db
    .select({
      id: movimientos.id,
      fecha: movimientos.fecha,
      periodo: movimientos.periodo,
      tipo: movimientos.tipo,
      importeCent: movimientos.importeCent,
      descripcion: movimientos.descripcion,
      cuenta: cuentas.nombre,
      destino: destino.nombre,
      categoria: categorias.nombre,
      icono: categorias.icono,
      apartadoId: movimientos.apartadoId,
      // Para un apartado, un traspaso suma o resta según la cuenta a la que llegue.
      entraEnApartado: sql<boolean>`COALESCE(${movimientos.tipo} = 'ingreso' OR ${movimientos.cuentaDestinoId} = ${apartados.cuentaId}, false)`,
    })
    .from(movimientos)
    .innerJoin(cuentas, and(eq(cuentas.id, movimientos.cuentaId), eq(cuentas.userId, userId)))
    .leftJoin(destino, and(eq(destino.id, movimientos.cuentaDestinoId), eq(destino.userId, userId)))
    .leftJoin(categorias, and(eq(categorias.id, movimientos.categoriaId), eq(categorias.userId, userId)))
    .leftJoin(apartados, and(eq(apartados.id, movimientos.apartadoId), eq(apartados.userId, userId)))
    .where(
      and(
        eq(movimientos.userId, userId),
        filtro.periodo ? eq(movimientos.periodo, filtro.periodo) : undefined,
        filtro.apartadoId ? eq(movimientos.apartadoId, filtro.apartadoId) : undefined,
      ),
    )
    .orderBy(desc(movimientos.fecha), desc(movimientos.id));
  return filtro.limite ? consulta.limit(filtro.limite) : consulta;
}

export type Movimiento = Awaited<ReturnType<typeof getMovimientos>>[number];

const MESES_DE_MEDIA = 6;

/** Gasto de un mes por categoría, junto a la media de los meses anteriores con datos (hasta 6). */
export async function getGastosPorCategoria(db: BaseDatos, userId: string, periodo: string) {
  const desde = sumarMeses(periodo, -MESES_DE_MEDIA);
  const [filas, meses] = await Promise.all([
    db
      .select({
        periodo: movimientos.periodo,
        ajeno: sql<boolean>`${movimientos.tipo} = 'gasto_ajeno'`,
        categoria: categorias.nombre,
        icono: categorias.icono,
        total: suma(sql`${movimientos.importeCent}`),
      })
      .from(movimientos)
      .leftJoin(categorias, and(eq(categorias.id, movimientos.categoriaId), eq(categorias.userId, userId)))
      .where(
        and(
          eq(movimientos.userId, userId),
          between(movimientos.periodo, desde, periodo),
          ne(movimientos.tipo, "ingreso"),
          ne(movimientos.tipo, "traspaso"),
        ),
      )
      .groupBy(movimientos.periodo, sql`2`, categorias.nombre, categorias.icono),
    db
      .selectDistinct({ periodo: movimientos.periodo })
      .from(movimientos)
      .where(and(eq(movimientos.userId, userId), between(movimientos.periodo, desde, sumarMeses(periodo, -1)))),
  ]);
  const grupos = new Map<string, { nombre: string; icono: string | null; actualCent: number; previoCent: number }>();
  for (const f of filas) {
    const nombre = f.ajeno ? "Gastos ajenos" : f.categoria ?? "Sin categoría";
    const g = grupos.get(nombre) ?? { nombre, icono: f.ajeno ? "ajeno" : f.icono, actualCent: 0, previoCent: 0 };
    if (f.periodo === periodo) g.actualCent += f.total;
    else g.previoCent += f.total;
    grupos.set(nombre, g);
  }
  return {
    mesesDeMedia: meses.length,
    categorias: [...grupos.values()]
      .map(({ previoCent, ...g }) => ({ ...g, mediaCent: meses.length ? Math.round(previoCent / meses.length) : 0 }))
      .filter((g) => g.actualCent > 0)
      .sort((a, b) => b.actualCent - a.actualCent),
  };
}
