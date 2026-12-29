import { and, asc, between, desc, eq, inArray, isNull, ne, or, sql, type SQLWrapper } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { BaseDatos } from "@/db";
import { apartados, categorias, cuentas, movimientos, reasignaciones } from "@/db/schema";
import { sumarMeses } from "./fechas";

// Regla de este módulo: toda consulta recibe el usuario y filtra por él.

export const suma = (expr: SQLWrapper) => sql<number>`COALESCE(SUM(${expr}), 0)`.mapWith(Number);

/** Saldo = inicial + ingresos − gastos − traspasos que salen + traspasos que entran. */
export async function getSaldos(db: BaseDatos, userId: string) {
  // En serie: también se usa dentro de transacciones, que van por una sola conexión.
  const lista = await db.select().from(cuentas).where(eq(cuentas.userId, userId)).orderBy(asc(cuentas.orden), asc(cuentas.id));
  const origen = await db
    .select({
      id: movimientos.cuentaId,
      total: suma(
        sql`CASE WHEN ${movimientos.tipo} = 'ingreso' THEN ${movimientos.importeCent} ELSE -${movimientos.importeCent} END`,
      ),
    })
    .from(movimientos)
    .where(eq(movimientos.userId, userId))
    .groupBy(movimientos.cuentaId);
  const destino = await db
    .select({ id: movimientos.cuentaDestinoId, total: suma(sql`${movimientos.importeCent}`) })
    .from(movimientos)
    .where(and(eq(movimientos.userId, userId), eq(movimientos.tipo, "traspaso")))
    .groupBy(movimientos.cuentaDestinoId);
  const efecto = new Map<number | null, number>();
  for (const f of [...origen, ...destino]) efecto.set(f.id, (efecto.get(f.id) ?? 0) + f.total);
  return lista.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    tipo: c.tipo,
    saldoInicialCent: c.saldoInicialCent,
    activa: c.activa,
    redondeoDestinoId: c.redondeoDestinoId,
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

/** Lo reservado en cada apartado y, por cuenta, lo que queda libre. Un cerrado solo sale si aún tiene dinero. */
export async function getApartados(db: BaseDatos, userId: string) {
  const lista = await db
    .select()
    .from(apartados)
    .where(eq(apartados.userId, userId))
    .orderBy(asc(apartados.orden), asc(apartados.id));
  const movs = await db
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
    .groupBy(movimientos.apartadoId);
  const cambios = await db.select().from(reasignaciones).where(eq(reasignaciones.userId, userId));
  const saldos = await getSaldos(db, userId);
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
        .filter((a) => a.cuentaId === cuenta.id && (!a.cerrado || total.get(a.id)))
        .map((a) => ({ id: a.id, nombre: a.nombre, objetivoCent: a.objetivoCent, color: lista.indexOf(a), saldoCent: total.get(a.id) ?? 0 }));
      return {
        cuenta,
        apartados: suyos,
        libreCent: cuenta.saldoCent - suyos.reduce((s, a) => s + a.saldoCent, 0),
      };
    })
    .filter((c) => c.apartados.length > 0);
}

export type FiltroMovimientos = {
  periodo?: string;
  anio?: number;
  apartadoId?: number;
  cuentaId?: number;
  categoriaId?: number | "ninguna";
  clase?: "gasto" | "ingreso" | "traspaso";
  texto?: string;
  limite?: number;
};

const GASTOS = ["gasto_fijo", "gasto_variable", "gasto_ajeno"] as const;

// Búsqueda sin distinguir mayúsculas ni acentos.
const llano = (expr: unknown) => sql`translate(lower(${expr}), 'áàéèíìóòúùüñç', 'aaeeiioouuunc')`;
const contiene = (columna: unknown, texto: string) =>
  sql`${llano(columna)} LIKE ${llano(sql`${`%${texto.replace(/[\\%_]/g, "\\$&")}%`}::text`)}`;

/** Movimientos del usuario, del más reciente al más antiguo. */
export async function getMovimientos(
  db: BaseDatos,
  userId: string,
  filtro: FiltroMovimientos = {},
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
      cuentaId: movimientos.cuentaId,
      cuentaDestinoId: movimientos.cuentaDestinoId,
      categoriaId: movimientos.categoriaId,
      redondeoDeId: movimientos.redondeoDeId,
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
        filtro.anio ? between(movimientos.periodo, `${filtro.anio}-01`, `${filtro.anio}-12`) : undefined,
        filtro.apartadoId ? eq(movimientos.apartadoId, filtro.apartadoId) : undefined,
        filtro.cuentaId
          ? or(eq(movimientos.cuentaId, filtro.cuentaId), eq(movimientos.cuentaDestinoId, filtro.cuentaId))
          : undefined,
        filtro.categoriaId === "ninguna"
          ? and(isNull(movimientos.categoriaId), inArray(movimientos.tipo, ["ingreso", "gasto_fijo", "gasto_variable"]))
          : filtro.categoriaId
            ? eq(movimientos.categoriaId, filtro.categoriaId)
            : undefined,
        filtro.clase === "gasto"
          ? inArray(movimientos.tipo, [...GASTOS])
          : filtro.clase
            ? eq(movimientos.tipo, filtro.clase)
            : undefined,
        filtro.texto
          ? or(
              contiene(movimientos.descripcion, filtro.texto),
              contiene(categorias.nombre, filtro.texto),
              contiene(cuentas.nombre, filtro.texto),
            )
          : undefined,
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

/** Un movimiento tal como está guardado, para editarlo. */
export async function getMovimiento(db: BaseDatos, userId: string, id: number) {
  const [m] = await db.select().from(movimientos).where(and(eq(movimientos.userId, userId), eq(movimientos.id, id)));
  return m;
}

/** El traspaso que redondea un gasto, si lo tiene. */
export async function getRedondeo(db: BaseDatos, userId: string, gastoId: number) {
  const [r] = await db.select().from(movimientos).where(and(eq(movimientos.userId, userId), eq(movimientos.redondeoDeId, gastoId)));
  return r;
}

/** Lo que se puede elegir en el formulario y en los filtros. */
export async function getOpciones(db: BaseDatos, userId: string) {
  const [listaCuentas, listaCategorias, listaApartados] = await Promise.all([
    db
      .select({ id: cuentas.id, nombre: cuentas.nombre, activa: cuentas.activa, redondeoDestinoId: cuentas.redondeoDestinoId })
      .from(cuentas)
      .where(eq(cuentas.userId, userId))
      .orderBy(asc(cuentas.orden), asc(cuentas.id)),
    db
      .select({ id: categorias.id, nombre: categorias.nombre, grupo: categorias.grupo, icono: categorias.icono })
      .from(categorias)
      .where(eq(categorias.userId, userId))
      .orderBy(asc(categorias.orden), asc(categorias.id)),
    db
      .select({
        id: apartados.id,
        nombre: apartados.nombre,
        cuentaId: apartados.cuentaId,
        recibeIntereses: apartados.recibeIntereses,
        cerrado: apartados.cerrado,
      })
      .from(apartados)
      .where(eq(apartados.userId, userId))
      .orderBy(asc(apartados.orden), asc(apartados.id)),
  ]);
  return { cuentas: listaCuentas, categorias: listaCategorias, apartados: listaApartados };
}

export type Opciones = Awaited<ReturnType<typeof getOpciones>>;

/** Un apartado con todo su historial: movimientos y cambios de reparto. */
export async function getApartado(db: BaseDatos, userId: string, id: number) {
  const [lista, cambios, movs] = await Promise.all([
    db
      .select()
      .from(apartados)
      .where(eq(apartados.userId, userId))
      .orderBy(asc(apartados.orden), asc(apartados.id)),
    db
      .select()
      .from(reasignaciones)
      .where(and(eq(reasignaciones.userId, userId), or(eq(reasignaciones.origenId, id), eq(reasignaciones.destinoId, id))))
      .orderBy(desc(reasignaciones.id)),
    getMovimientos(db, userId, { apartadoId: id }),
  ]);
  const apartado = lista.find((a) => a.id === id);
  if (!apartado) return undefined;
  const nombre = (otro: number | null) => lista.find((a) => a.id === otro)?.nombre ?? "Libre";
  const historial = [
    ...movs.map((m) => ({ clase: "movimiento" as const, fecha: m.fecha, cent: m.entraEnApartado ? m.importeCent : -m.importeCent, m })),
    ...cambios.map((c) => {
      const entra = c.destinoId === id;
      return {
        clase: "cambio" as const,
        fecha: c.fecha,
        cent: entra ? c.importeCent : -c.importeCent,
        id: c.id,
        otro: nombre(entra ? c.origenId : c.destinoId),
      };
    }),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return {
    ...apartado,
    color: lista.indexOf(apartado),
    saldoCent: historial.reduce((s, h) => s + h.cent, 0),
    historial,
  };
}

export async function getApartadosCerrados(db: BaseDatos, userId: string) {
  return db
    .select({ id: apartados.id, nombre: apartados.nombre, cuenta: cuentas.nombre })
    .from(apartados)
    .innerJoin(cuentas, and(eq(cuentas.id, apartados.cuentaId), eq(cuentas.userId, userId)))
    .where(and(eq(apartados.userId, userId), eq(apartados.cerrado, true)))
    .orderBy(asc(apartados.orden), asc(apartados.id));
}
