import { and, asc, count, eq, isNotNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { BaseDatos } from "@/db";
import { categorias, grupoCategoria, movimientos, repetidos, type GrupoCategoria } from "@/db/schema";
import type { ErroresCuenta, ResultadoCuenta } from "./cuentas";
import { CLAVES_ICONO } from "./iconos";

/** De sobra para una persona, y evita abusos desde la demo. */
export const MAX_CATEGORIAS = 80;

const fallo = (errores: ErroresCuenta): ResultadoCuenta => ({ ok: false, errores });
const NO_EXISTE = fallo({ general: "Ya no existe. Recarga la página." });
const id = z.number().int().positive();

/** Las categorías del usuario, con cuántos movimientos y repetidos las usan. */
export async function getCategorias(db: BaseDatos, userId: string) {
  const usos = (tabla: typeof movimientos | typeof repetidos) =>
    db
      .select({ id: tabla.categoriaId, n: count() })
      .from(tabla)
      .where(and(eq(tabla.userId, userId), isNotNull(tabla.categoriaId)))
      .groupBy(tabla.categoriaId);
  const [lista, deMovimientos, deRepetidos] = await Promise.all([
    db.select().from(categorias).where(eq(categorias.userId, userId)).orderBy(asc(categorias.orden), asc(categorias.id)),
    usos(movimientos),
    usos(repetidos),
  ]);
  return lista.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    grupo: c.grupo,
    icono: c.icono,
    extraordinaria: c.extraordinaria,
    movimientos: deMovimientos.find((u) => u.id === c.id)?.n ?? 0,
    repetidos: deRepetidos.find((u) => u.id === c.id)?.n ?? 0,
  }));
}

export type Categoria = Awaited<ReturnType<typeof getCategorias>>[number];

const esquema = z.object({
  nombre: z.string().trim().min(1, "Ponle un nombre").max(40, "Máximo 40 caracteres"),
  grupo: z.enum(grupoCategoria.enumValues, "Elige un tipo"),
  icono: z.enum(CLAVES_ICONO, "Elige un icono"),
  extraordinaria: z.boolean().default(false),
});
export type DatosCategoria = z.input<typeof esquema>;

/** Cambia todo lo que ya usaba la categoría, movimientos y repetidos. */
async function cambiarUsos(tx: BaseDatos, userId: string, desde: number, valores: { categoriaId?: number | null; tipo?: GrupoCategoria }) {
  for (const tabla of [movimientos, repetidos]) {
    await tx
      .update(tabla)
      .set(valores)
      .where(and(eq(tabla.userId, userId), eq(tabla.categoriaId, desde)));
  }
}

/** Crea (id null) o cambia una categoría. */
export async function guardarCategoria(db: BaseDatos, userId: string, categoriaId: number | null, entrada: unknown): Promise<ResultadoCuenta> {
  const r = esquema.safeParse(entrada);
  if (!r.success) {
    const errores: ErroresCuenta = {};
    for (const { path, message } of r.error.issues) errores[String(path[0] ?? "general")] ??= message;
    return fallo(errores);
  }
  const datos = { ...r.data, extraordinaria: r.data.grupo === "ingreso" && r.data.extraordinaria };
  return db.transaction(async (tx) => {
    const todas = await tx.select().from(categorias).where(eq(categorias.userId, userId)).for("update");
    const antes = todas.find((c) => c.id === categoriaId);
    if (categoriaId !== null && !antes) return NO_EXISTE;
    if (antes && (antes.grupo === "ingreso") !== (datos.grupo === "ingreso")) {
      return fallo({ grupo: "Una categoría de gasto no puede pasar a ser de ingreso, ni al revés" });
    }
    const igual = (c: (typeof todas)[number]) =>
      c.id !== categoriaId && c.grupo === datos.grupo && c.nombre.toLocaleLowerCase("es") === datos.nombre.toLocaleLowerCase("es");
    if (todas.some(igual)) return fallo({ nombre: "Ya tienes una categoría con ese nombre" });
    const alFinal = Math.max(-1, ...todas.filter((c) => c.grupo === datos.grupo).map((c) => c.orden)) + 1;

    if (!antes) {
      if (todas.length >= MAX_CATEGORIAS) return fallo({ general: "Has llegado al máximo de categorías" });
      const [nueva] = await tx.insert(categorias).values({ ...datos, userId, orden: alFinal }).returning({ id: categorias.id });
      return { ok: true, id: nueva.id };
    }
    const cambiaGrupo = antes.grupo !== datos.grupo;
    await tx
      .update(categorias)
      .set({ ...datos, orden: cambiaGrupo ? alFinal : antes.orden })
      .where(and(eq(categorias.userId, userId), eq(categorias.id, antes.id)));
    if (cambiaGrupo) await cambiarUsos(tx, userId, antes.id, { tipo: datos.grupo });
    return { ok: true, id: antes.id };
  });
}

/** Guarda el orden de un grupo. Tienen que venir todas sus categorías, una vez cada una. */
export async function ordenarCategorias(db: BaseDatos, userId: string, grupo: unknown, entrada: unknown): Promise<ResultadoCuenta> {
  const g = z.enum(grupoCategoria.enumValues).safeParse(grupo);
  const ids = z.array(id).min(1).max(MAX_CATEGORIAS).safeParse(entrada);
  if (!g.success || !ids.success) return fallo({ general: "Este orden no es válido" });
  return db.transaction(async (tx) => {
    const suyas = await tx
      .select({ id: categorias.id })
      .from(categorias)
      .where(and(eq(categorias.userId, userId), eq(categorias.grupo, g.data)))
      .for("update");
    const pedidas = new Set(ids.data);
    if (pedidas.size !== ids.data.length || pedidas.size !== suyas.length || !suyas.every((c) => pedidas.has(c.id))) {
      return fallo({ general: "Las categorías han cambiado mientras las ordenabas. Recarga la página." });
    }
    const posicion = sql.join(ids.data.map((c, i) => sql`WHEN ${c}::int THEN ${i}::int`), sql` `);
    await tx
      .update(categorias)
      .set({ orden: sql`CASE ${categorias.id} ${posicion} END` })
      .where(and(eq(categorias.userId, userId), eq(categorias.grupo, g.data)));
    return { ok: true, id: ids.data[0] };
  });
}

/**
 * Borra una categoría. Si está en uso hay que decir a cuál pasa lo que tenía, o null para dejarlo sin categoría.
 * Los movimientos no se borran nunca.
 */
export async function borrarCategoria(db: BaseDatos, userId: string, categoriaId: number, entradaDestino?: unknown): Promise<ResultadoCuenta> {
  const destino = id.nullable().optional().safeParse(entradaDestino);
  if (!destino.success) return fallo({ destino: "Elige otra categoría" });
  return db.transaction(async (tx) => {
    const suya = and(eq(categorias.userId, userId), eq(categorias.id, categoriaId));
    const [c] = await tx.select().from(categorias).where(suya).for("update");
    if (!c) return NO_EXISTE;
    if (destino.data === undefined) {
      const usos = await tx.$count(movimientos, and(eq(movimientos.userId, userId), eq(movimientos.categoriaId, c.id)));
      if (usos || (await tx.$count(repetidos, and(eq(repetidos.userId, userId), eq(repetidos.categoriaId, c.id))))) {
        return fallo({ destino: "Elige qué hacer con lo que tiene apuntado" });
      }
    } else if (destino.data === null) {
      await cambiarUsos(tx, userId, c.id, { categoriaId: null });
    } else {
      const [otra] = await tx
        .select()
        .from(categorias)
        .where(and(eq(categorias.userId, userId), eq(categorias.id, destino.data), ne(categorias.id, c.id)));
      if (!otra || (otra.grupo === "ingreso") !== (c.grupo === "ingreso")) return fallo({ destino: "Elige otra categoría" });
      await cambiarUsos(tx, userId, c.id, { categoriaId: otra.id, tipo: otra.grupo });
    }
    await tx.delete(categorias).where(suya);
    return { ok: true, id: c.id };
  });
}
