import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { BaseDatos } from "@/db";
import { apartados, categorias, cuentas, movimientos, tipoMovimiento } from "@/db/schema";
import { parseImporte } from "./dinero";
import { esFecha } from "./fechas";

/** Una demo no puede crecer sin límite. */
export const MAX_MOVIMIENTOS_DEMO = 1000;
const MAX_IMPORTE_CENT = 1_000_000_000; // 10 millones de euros

const id = z.number().int().positive();

const esquema = z.object({
  tipo: z.enum(tipoMovimiento.enumValues, "Elige un tipo"),
  importe: z.string().max(30, "Importe no válido"),
  fecha: z.string().refine(esFecha, "Elige una fecha"),
  periodo: z.string().refine((p) => esFecha(`${p}-01`), "Elige un mes"),
  cuentaId: z.number("Elige una cuenta").int().positive(),
  cuentaDestinoId: id.nullable(),
  categoriaId: id.nullable(),
  apartadoId: id.nullable(),
  descripcion: z.string().trim().max(120, "Máximo 120 caracteres"),
});

export type DatosMovimiento = z.input<typeof esquema>;
export type Errores = Partial<Record<keyof DatosMovimiento | "general", string>>;
export type Resultado = { ok: true; id: number; periodo: string } | { ok: false; errores: Errores };

const fallo = (errores: Errores): Resultado => ({ ok: false, errores });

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
  const { importe, descripcion, ...d } = r.data;

  const importeCent = parseImporte(importe);
  if (importeCent === null) return fallo({ importe: importe.trim() ? "Escríbelo así: 12,50" : "Escribe un importe" });
  if (importeCent === 0) return fallo({ importe: "Tiene que ser mayor que cero" });
  if (importeCent > MAX_IMPORTE_CENT) return fallo({ importe: "Es demasiado alto" });

  const traspaso = d.tipo === "traspaso";
  const cuentaDestinoId = traspaso ? d.cuentaDestinoId : null;
  const categoriaId = traspaso || d.tipo === "gasto_ajeno" ? null : d.categoriaId;
  if (traspaso && !cuentaDestinoId) return fallo({ cuentaDestinoId: "Elige a qué cuenta va" });
  if (traspaso && cuentaDestinoId === d.cuentaId) return fallo({ cuentaDestinoId: "Elige una cuenta distinta" });

  const idsCuenta = [d.cuentaId, ...(cuentaDestinoId ? [cuentaDestinoId] : [])];
  const suyas = await db
    .select({ id: cuentas.id })
    .from(cuentas)
    .where(and(eq(cuentas.userId, userId), inArray(cuentas.id, idsCuenta)));
  if (!suyas.some((c) => c.id === d.cuentaId)) return fallo({ cuentaId: "Esa cuenta no existe" });
  if (suyas.length !== idsCuenta.length) return fallo({ cuentaDestinoId: "Esa cuenta no existe" });

  if (categoriaId) {
    const [categoria] = await db
      .select({ grupo: categorias.grupo })
      .from(categorias)
      .where(and(eq(categorias.userId, userId), eq(categorias.id, categoriaId)));
    if (!categoria) return fallo({ categoriaId: "Esa categoría no existe" });
    if ((categoria.grupo === "ingreso") !== (d.tipo === "ingreso")) {
      return fallo({ categoriaId: d.tipo === "ingreso" ? "Elige una categoría de ingreso" : "Elige una categoría de gasto" });
    }
  }

  if (d.apartadoId) {
    const [apartado] = await db
      .select({ cuentaId: apartados.cuentaId })
      .from(apartados)
      .where(and(eq(apartados.userId, userId), eq(apartados.id, d.apartadoId)));
    if (!apartado || !idsCuenta.includes(apartado.cuentaId)) return fallo({ apartadoId: "Ese apartado no es de esta cuenta" });
  }

  const valores = { ...d, cuentaDestinoId, categoriaId, importeCent, descripcion: descripcion || null };

  if (movimientoId === null) {
    if (demo && (await db.$count(movimientos, eq(movimientos.userId, userId))) >= MAX_MOVIMIENTOS_DEMO) {
      return fallo({ general: "La demo ha llegado a su máximo de movimientos. Borra alguno para seguir." });
    }
    const [nuevo] = await db.insert(movimientos).values({ ...valores, userId }).returning({ id: movimientos.id });
    return { ok: true, id: nuevo.id, periodo: d.periodo };
  }
  const [cambiado] = await db
    .update(movimientos)
    .set(valores)
    .where(and(eq(movimientos.userId, userId), eq(movimientos.id, movimientoId)))
    .returning({ id: movimientos.id });
  return cambiado ? { ok: true, id: cambiado.id, periodo: d.periodo } : fallo({ general: "Este movimiento ya no existe" });
}

/** Devuelve el mes del movimiento borrado, o null si no existía. */
export async function borrarMovimiento(db: BaseDatos, userId: string, movimientoId: number) {
  const [borrado] = await db
    .delete(movimientos)
    .where(and(eq(movimientos.userId, userId), eq(movimientos.id, movimientoId)))
    .returning({ periodo: movimientos.periodo });
  return borrado?.periodo ?? null;
}
