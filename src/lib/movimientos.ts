import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { BaseDatos } from "@/db";
import { apartados, categorias, cuentas, movimientos, tipoMovimiento } from "@/db/schema";
import { parseImporte } from "./dinero";
import { esFecha } from "./fechas";
import { redondeoDe } from "./redondeo";

/** Una demo no puede crecer sin límite. */
export const MAX_MOVIMIENTOS_DEMO = 1000;
const MAX_IMPORTE_CENT = 1_000_000_000; // 10 millones de euros

const id = z.number().int().positive();

/** Lo que comparten un movimiento y uno que se repite. */
export const camposComunes = {
  tipo: z.enum(tipoMovimiento.enumValues, "Elige un tipo"),
  importe: z.string().max(30, "Importe no válido"),
  cuentaId: z.number("Elige una cuenta").int().positive(),
  cuentaDestinoId: id.nullable(),
  categoriaId: id.nullable(),
  apartadoId: id.nullable(),
  descripcion: z.string().trim().max(120, "Máximo 120 caracteres"),
};

const esquema = z.object({
  ...camposComunes,
  fecha: z.string().refine(esFecha, "Elige una fecha"),
  periodo: z.string().refine((p) => esFecha(`${p}-01`), "Elige un mes"),
  /** Apuntar también el redondeo. Solo cuenta en los gastos de una cuenta que lo tenga activado. */
  redondear: z.boolean().default(false),
});

export type DatosMovimiento = z.input<typeof esquema>;
export type Errores = Partial<Record<keyof DatosMovimiento | "general", string>>;
export type Resultado = { ok: true; id: number; periodo: string } | { ok: false; errores: Errores };

const fallo = (errores: Errores): Resultado => ({ ok: false, errores });

/** Importe obligatorio y positivo, o el motivo por el que no vale. */
export function leerImporte(texto: string): number | string {
  const cent = parseImporte(texto);
  if (cent === null) return texto.trim() ? "Escríbelo así: 12,50" : "Escribe un importe";
  if (cent === 0) return "Tiene que ser mayor que cero";
  return cent > MAX_IMPORTE_CENT ? "Es demasiado alto" : cent;
}

/** Comprueba el importe y que cuentas, categoría y apartado sean del usuario y encajen con el tipo. */
export async function comprobarRelaciones(db: BaseDatos, userId: string, datos: z.output<z.ZodObject<typeof camposComunes>>) {
  const errores = (e: Errores) => ({ errores: e });
  const importeCent = leerImporte(datos.importe);
  if (typeof importeCent === "string") return errores({ importe: importeCent });
  const d = datos;
  const traspaso = d.tipo === "traspaso";
  const cuentaDestinoId = traspaso ? d.cuentaDestinoId : null;
  const categoriaId = traspaso || d.tipo === "gasto_ajeno" ? null : d.categoriaId;
  if (traspaso && !cuentaDestinoId) return errores({ cuentaDestinoId: "Elige a qué cuenta va" });
  if (traspaso && cuentaDestinoId === d.cuentaId) return errores({ cuentaDestinoId: "Elige una cuenta distinta" });

  const idsCuenta = [d.cuentaId, ...(cuentaDestinoId ? [cuentaDestinoId] : [])];
  const suyas = await db
    .select({ id: cuentas.id })
    .from(cuentas)
    .where(and(eq(cuentas.userId, userId), inArray(cuentas.id, idsCuenta)));
  if (!suyas.some((c) => c.id === d.cuentaId)) return errores({ cuentaId: "Esa cuenta no existe" });
  if (suyas.length !== idsCuenta.length) return errores({ cuentaDestinoId: "Esa cuenta no existe" });

  if (categoriaId) {
    const [categoria] = await db
      .select({ grupo: categorias.grupo })
      .from(categorias)
      .where(and(eq(categorias.userId, userId), eq(categorias.id, categoriaId)));
    if (!categoria) return errores({ categoriaId: "Esa categoría no existe" });
    if ((categoria.grupo === "ingreso") !== (d.tipo === "ingreso")) {
      return errores({ categoriaId: d.tipo === "ingreso" ? "Elige una categoría de ingreso" : "Elige una categoría de gasto" });
    }
  }

  if (d.apartadoId) {
    const [apartado] = await db
      .select({ cuentaId: apartados.cuentaId })
      .from(apartados)
      .where(and(eq(apartados.userId, userId), eq(apartados.id, d.apartadoId)));
    if (!apartado || !idsCuenta.includes(apartado.cuentaId)) return errores({ apartadoId: "Ese apartado no es de esta cuenta" });
  }
  return {
    valores: {
      tipo: d.tipo,
      cuentaId: d.cuentaId,
      cuentaDestinoId,
      categoriaId,
      apartadoId: d.apartadoId,
      importeCent,
      descripcion: d.descripcion || null,
    },
  };
}

/** Crea (id null) o modifica un movimiento del usuario. Los datos vienen del navegador: no se da nada por bueno. */
export async function guardarMovimiento(
  db: BaseDatos,
  userId: string,
  movimientoId: number | null,
  datos: unknown,
  { demo = false } = {},
): Promise<Resultado> {
  const r = esquema.safeParse(datos);
  if (!r.success) {
    const errores: Errores = {};
    for (const { path, message } of r.error.issues) errores[(path[0] as keyof Errores) ?? "general"] ??= message;
    return fallo(errores);
  }
  const v = await comprobarRelaciones(db, userId, r.data);
  if ("errores" in v) return fallo(v.errores);
  const valores = { ...v.valores, fecha: r.data.fecha, periodo: r.data.periodo };
  const d = r.data;

  if (movimientoId === null) {
    if (demo && (await db.$count(movimientos, eq(movimientos.userId, userId))) >= MAX_MOVIMIENTOS_DEMO) {
      return fallo({ general: "La demo ha llegado a su máximo de movimientos. Borra alguno para seguir." });
    }
    const id = await db.transaction(async (tx) => {
      const [nuevo] = await tx.insert(movimientos).values({ ...valores, userId }).returning();
      await ajustarRedondeo(tx, nuevo, d.redondear);
      return nuevo.id;
    });
    return { ok: true, id, periodo: d.periodo };
  }
  return db.transaction(async (tx) => {
    const suyo = and(eq(movimientos.userId, userId), eq(movimientos.id, movimientoId));
    const [antes] = await tx.select().from(movimientos).where(suyo).for("update");
    if (!antes) return fallo({ general: "Este movimiento ya no existe" });
    if (antes.redondeoDeId) return fallo({ general: "Este redondeo se cambia desde su gasto" });
    const [cambiado] = await tx.update(movimientos).set(valores).where(suyo).returning();
    await ajustarRedondeo(tx, cambiado, d.redondear, antes.cuentaId);
    return { ok: true, id: cambiado.id, periodo: d.periodo };
  });
}

/** Crea, corrige o quita el traspaso que redondea un gasto recién guardado. */
export async function ajustarRedondeo(tx: BaseDatos, gasto: typeof movimientos.$inferSelect, redondear: boolean, cuentaAnterior = gasto.cuentaId) {
  const suyo = and(eq(movimientos.userId, gasto.userId), eq(movimientos.redondeoDeId, gasto.id));
  const [actual] = await tx.select().from(movimientos).where(suyo);
  if (!actual && !redondear) return;
  const [cuenta] = await tx
    .select({ destinoId: cuentas.redondeoDestinoId })
    .from(cuentas)
    .where(and(eq(cuentas.userId, gasto.userId), eq(cuentas.id, gasto.cuentaId)));
  // El que ya existe conserva su destino, aunque después se haya cambiado en la cuenta.
  const destinoId = actual && cuentaAnterior === gasto.cuentaId ? actual.cuentaDestinoId : cuenta?.destinoId;
  if (!redondear || !destinoId || !gasto.tipo.startsWith("gasto")) {
    if (actual) await tx.delete(movimientos).where(suyo);
    return;
  }
  const valores = {
    fecha: gasto.fecha,
    periodo: gasto.periodo,
    cuentaId: gasto.cuentaId,
    cuentaDestinoId: destinoId,
    importeCent: redondeoDe(gasto.importeCent),
  };
  if (actual) await tx.update(movimientos).set(valores).where(suyo);
  else await tx.insert(movimientos).values({ ...valores, userId: gasto.userId, tipo: "traspaso", descripcion: "Redondeo", redondeoDeId: gasto.id });
}

/** Devuelve el mes del movimiento borrado, o null si no existía. Su redondeo se borra con él. */
export async function borrarMovimiento(db: BaseDatos, userId: string, movimientoId: number) {
  const [borrado] = await db
    .delete(movimientos)
    .where(and(eq(movimientos.userId, userId), eq(movimientos.id, movimientoId)))
    .returning({ periodo: movimientos.periodo });
  return borrado?.periodo ?? null;
}
