import { and, count, eq, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { BaseDatos } from "@/db";
import { apartados, cuentas, movimientos, reasignaciones, repetidos, tipoCuenta } from "@/db/schema";
import { getApartados, getSaldos } from "./consultas";
import { parseImporte } from "./dinero";
import { hoy } from "./fechas";
import { leerImporte } from "./movimientos";

/** Topes de sobra para una persona, que evitan abusos desde la demo. */
export const MAX_CUENTAS = 40;
export const MAX_APARTADOS = 60;
export const MAX_CAMBIOS = 1000;
const MAX_IMPORTE_CENT = 1_000_000_000;

export type ErroresCuenta = Record<string, string | undefined>;
export type ResultadoCuenta = { ok: true; id: number } | { ok: false; errores: ErroresCuenta };

const fallo = (errores: ErroresCuenta): ResultadoCuenta => ({ ok: false, errores });
const NO_EXISTE = fallo({ general: "Ya no existe. Recarga la página." });

const nombre = z.string().trim().min(1, "Ponle un nombre").max(40, "Máximo 40 caracteres");
const idOpcional = z.number().int().positive().nullable();

function leer<T extends z.ZodType>(esquema: T, datos: unknown): { datos: z.output<T> } | { errores: ErroresCuenta } {
  const r = esquema.safeParse(datos);
  if (r.success) return { datos: r.data };
  const errores: ErroresCuenta = {};
  for (const { path, message } of r.error.issues) errores[String(path[0] ?? "general")] ??= message;
  return { errores };
}

/** Bloquea la cuenta mientras se mueve su dinero, para que dos cambios a la vez no gasten lo mismo. */
async function bloquearCuenta(tx: BaseDatos, userId: string, cuentaId: number) {
  const [c] = await tx
    .select()
    .from(cuentas)
    .where(and(eq(cuentas.userId, userId), eq(cuentas.id, cuentaId)))
    .for("update");
  return c;
}

/** Dinero de cada apartado de la cuenta y lo que queda libre (clave null). */
async function repartoDe(tx: BaseDatos, userId: string, cuentaId: number) {
  const grupo = (await getApartados(tx, userId)).find((g) => g.cuenta.id === cuentaId);
  const reparto = new Map<number | null, number>(grupo?.apartados.map((a) => [a.id, a.saldoCent]));
  reparto.set(null, grupo ? grupo.libreCent : (await getSaldos(tx, userId)).find((c) => c.id === cuentaId)?.saldoCent ?? 0);
  return reparto;
}

// ─── Cuentas ─────────────────────────────────────────────────────────────────

const esquemaCuenta = z.object({
  nombre,
  tipo: z.enum(tipoCuenta.enumValues, "Elige un tipo"),
  saldoInicial: z.string().max(30, "Importe no válido"),
  redondeoDestinoId: idOpcional.default(null),
});
export type DatosCuenta = z.input<typeof esquemaCuenta>;

export async function guardarCuenta(db: BaseDatos, userId: string, id: number | null, entrada: unknown): Promise<ResultadoCuenta> {
  const r = leer(esquemaCuenta, entrada);
  if ("errores" in r) return fallo(r.errores);
  const { saldoInicial, ...datos } = r.datos;

  // Una cuenta puede empezar en negativo; vacío es cero.
  const texto = saldoInicial.trim();
  const negativo = /^[-−]/.test(texto);
  const cent = texto ? parseImporte(texto.replace(/^[-−]/, "")) : 0;
  if (cent === null) return fallo({ saldoInicial: "Escríbelo así: 1.250,00" });
  if (cent > MAX_IMPORTE_CENT) return fallo({ saldoInicial: "Es demasiado alto" });
  const valores = { ...datos, saldoInicialCent: negativo && cent ? -cent : cent };

  const otras = await db
    .select({ id: cuentas.id, nombre: cuentas.nombre, activa: cuentas.activa })
    .from(cuentas)
    .where(and(eq(cuentas.userId, userId), id ? ne(cuentas.id, id) : undefined));
  if (otras.some((c) => c.nombre.toLowerCase() === datos.nombre.toLowerCase())) return fallo({ nombre: "Ya tienes una cuenta con ese nombre" });

  if (datos.redondeoDestinoId && !otras.some((c) => c.id === datos.redondeoDestinoId && c.activa)) {
    return fallo({ redondeoDestinoId: "Elige otra cuenta que esté en uso" });
  }

  if (id === null) {
    if (otras.length >= MAX_CUENTAS) return fallo({ general: "Has llegado al máximo de cuentas" });
    const [nueva] = await db.insert(cuentas).values({ ...valores, userId, orden: otras.length }).returning({ id: cuentas.id });
    return { ok: true, id: nueva.id };
  }
  const [cambiada] = await db
    .update(cuentas)
    .set(valores)
    .where(and(eq(cuentas.userId, userId), eq(cuentas.id, id)))
    .returning({ id: cuentas.id });
  return cambiada ? { ok: true, id } : NO_EXISTE;
}

/** Las cuentas que redondeaban hacia esta dejan de hacerlo. */
async function quitarRedondeosA(tx: BaseDatos, userId: string, id: number) {
  await tx.update(cuentas).set({ redondeoDestinoId: null }).where(and(eq(cuentas.userId, userId), eq(cuentas.redondeoDestinoId, id)));
}

/** Archivar esconde una cuenta que ya no se usa. Tiene que estar a cero, para que el total no cambie sin querer. */
export async function archivarCuenta(db: BaseDatos, userId: string, id: number, archivar: boolean): Promise<ResultadoCuenta> {
  return db.transaction(async (tx) => {
    if (!(await bloquearCuenta(tx, userId, id))) return NO_EXISTE;
    if (archivar && [...(await repartoDe(tx, userId, id)).values()].some((cent) => cent !== 0)) {
      return fallo({ general: "Para archivarla tiene que estar a cero, apartados incluidos. Traspasa antes el dinero a otra cuenta." });
    }
    if (archivar) {
      await quitarRedondeosA(tx, userId, id);
      // Nada debe seguir apuntándose en una cuenta archivada.
      await tx
        .update(repetidos)
        .set({ pausado: true })
        .where(and(eq(repetidos.userId, userId), or(eq(repetidos.cuentaId, id), eq(repetidos.cuentaDestinoId, id))));
    }
    await tx.update(cuentas).set({ activa: !archivar }).where(and(eq(cuentas.userId, userId), eq(cuentas.id, id)));
    return { ok: true, id };
  });
}

export async function borrarCuenta(db: BaseDatos, userId: string, id: number): Promise<ResultadoCuenta> {
  return db.transaction(async (tx) => {
    if (!(await bloquearCuenta(tx, userId, id))) return NO_EXISTE;
    const [{ n }] = await tx
      .select({ n: count() })
      .from(movimientos)
      .where(and(eq(movimientos.userId, userId), or(eq(movimientos.cuentaId, id), eq(movimientos.cuentaDestinoId, id))));
    if (n) return fallo({ general: "Tiene movimientos, así que no se puede borrar. Puedes archivarla cuando esté a cero." });
    const [{ a }] = await tx.select({ a: count() }).from(apartados).where(and(eq(apartados.userId, userId), eq(apartados.cuentaId, id)));
    if (a) return fallo({ general: "Tiene apartados. Bórralos antes." });
    const suyos = and(eq(repetidos.userId, userId), or(eq(repetidos.cuentaId, id), eq(repetidos.cuentaDestinoId, id)));
    if (await tx.$count(repetidos, suyos)) return fallo({ general: "Tiene movimientos repetidos. Bórralos o cámbialos de cuenta antes." });
    await quitarRedondeosA(tx, userId, id);
    await tx.delete(cuentas).where(and(eq(cuentas.userId, userId), eq(cuentas.id, id)));
    return { ok: true, id };
  });
}

// ─── Apartados ───────────────────────────────────────────────────────────────

const esquemaApartado = z.object({
  nombre,
  cuentaId: z.number("Elige una cuenta").int().positive(),
  objetivo: z.string().max(30, "Importe no válido"),
  recibeIntereses: z.boolean(),
  inicial: z.string().max(30, "Importe no válido"), // solo al crear: cuánto se reserva ya de lo libre
});
export type DatosApartado = z.input<typeof esquemaApartado>;

export async function guardarApartado(db: BaseDatos, userId: string, id: number | null, entrada: unknown): Promise<ResultadoCuenta> {
  const r = leer(esquemaApartado, entrada);
  if ("errores" in r) return fallo(r.errores);
  const { objetivo, inicial, cuentaId, ...datos } = r.datos;
  const objetivoCent = objetivo.trim() ? leerImporte(objetivo) : null;
  if (typeof objetivoCent === "string") return fallo({ objetivo: objetivoCent });
  const inicialCent = id === null && inicial.trim() ? leerImporte(inicial) : 0;
  if (typeof inicialCent === "string") return fallo({ inicial: inicialCent });

  return db.transaction(async (tx) => {
    const cuenta = await bloquearCuenta(tx, userId, cuentaId);
    if (!cuenta) return fallo({ cuentaId: "Esa cuenta no existe" });
    const todos = await tx.select().from(apartados).where(eq(apartados.userId, userId));
    const actual = todos.find((a) => a.id === id);
    // El dinero de un apartado está en su cuenta: no se puede cambiar de una a otra.
    if (id !== null && actual?.cuentaId !== cuentaId) return NO_EXISTE;
    if (todos.some((a) => a.id !== id && a.cuentaId === cuentaId && a.nombre.toLowerCase() === datos.nombre.toLowerCase())) {
      return fallo({ nombre: "Ya hay un apartado con ese nombre en esta cuenta" });
    }
    if (id === null && !cuenta.activa) return fallo({ cuentaId: "Esa cuenta está archivada" });
    if (id === null && todos.length >= MAX_APARTADOS) return fallo({ general: "Has llegado al máximo de apartados" });
    if (inicialCent > 0 && inicialCent > (await repartoDe(tx, userId, cuentaId)).get(null)!) {
      return fallo({ inicial: "No tienes tanto dinero libre en esta cuenta" });
    }

    if (datos.recibeIntereses) {
      await tx
        .update(apartados)
        .set({ recibeIntereses: false })
        .where(and(eq(apartados.userId, userId), eq(apartados.cuentaId, cuentaId)));
    }
    if (id !== null) {
      await tx.update(apartados).set({ ...datos, objetivoCent }).where(and(eq(apartados.userId, userId), eq(apartados.id, id)));
      return { ok: true, id };
    }
    const orden = Math.max(-1, ...todos.map((a) => a.orden)) + 1;
    const [nuevo] = await tx
      .insert(apartados)
      .values({ ...datos, objetivoCent, cuentaId, userId, orden })
      .returning({ id: apartados.id });
    if (inicialCent > 0) {
      await tx.insert(reasignaciones).values({ userId, fecha: hoy(), destinoId: nuevo.id, importeCent: inicialCent });
    }
    return { ok: true, id: nuevo.id };
  });
}

const esquemaMover = z.object({
  cuentaId: z.number().int().positive(),
  origenId: idOpcional, // null es «libre»
  destinoId: idOpcional,
  importe: z.string().max(30, "Importe no válido"),
});
export type DatosMover = z.input<typeof esquemaMover>;

/** Mueve dinero entre apartados de una cuenta, o entre un apartado y lo libre. El saldo del banco no cambia. */
export async function moverDinero(db: BaseDatos, userId: string, entrada: unknown): Promise<ResultadoCuenta> {
  const r = leer(esquemaMover, entrada);
  if ("errores" in r) return fallo(r.errores);
  const { cuentaId, origenId, destinoId } = r.datos;
  const importeCent = leerImporte(r.datos.importe);
  if (typeof importeCent === "string") return fallo({ importe: importeCent });
  if (origenId === destinoId) return fallo({ destinoId: "Elige un destino distinto" });

  return db.transaction(async (tx) => {
    if (!(await bloquearCuenta(tx, userId, cuentaId))) return NO_EXISTE;
    const abiertos = await tx
      .select({ id: apartados.id })
      .from(apartados)
      .where(and(eq(apartados.userId, userId), eq(apartados.cuentaId, cuentaId), eq(apartados.cerrado, false)));
    const vale = (id: number | null) => id === null || abiertos.some((a) => a.id === id);
    if (!vale(origenId)) return fallo({ origenId: "Ese apartado no está disponible" });
    if (!vale(destinoId)) return fallo({ destinoId: "Ese apartado no está disponible" });
    if (importeCent > ((await repartoDe(tx, userId, cuentaId)).get(origenId) ?? 0)) return fallo({ importe: "No hay tanto dinero ahí" });
    if ((await tx.$count(reasignaciones, eq(reasignaciones.userId, userId))) >= MAX_CAMBIOS) {
      return fallo({ general: "Has llegado al máximo de cambios entre apartados" });
    }
    const [n] = await tx
      .insert(reasignaciones)
      .values({ userId, fecha: hoy(), origenId, destinoId, importeCent })
      .returning({ id: reasignaciones.id });
    return { ok: true, id: n.id };
  });
}

/** Bloquea la cuenta del apartado y lo devuelve ya con el bloqueo hecho. */
async function bloquearApartado(tx: BaseDatos, userId: string, id: number) {
  const buscar = async () =>
    (await tx.select().from(apartados).where(and(eq(apartados.userId, userId), eq(apartados.id, id))))[0];
  const a = await buscar();
  if (!a) return undefined;
  await bloquearCuenta(tx, userId, a.cuentaId);
  return buscar();
}

/** Los repetidos que usaban el apartado siguen, pero sobre el dinero libre. */
const soltarRepetidos = (tx: BaseDatos, userId: string, id: number) =>
  tx.update(repetidos).set({ apartadoId: null }).where(and(eq(repetidos.userId, userId), eq(repetidos.apartadoId, id)));

/** Al cerrar, lo que quede vuelve a libre. El historial se conserva. */
export async function cerrarApartado(db: BaseDatos, userId: string, id: number): Promise<ResultadoCuenta> {
  return db.transaction(async (tx) => {
    const a = await bloquearApartado(tx, userId, id);
    if (!a) return NO_EXISTE;
    const queda = (await repartoDe(tx, userId, a.cuentaId)).get(id) ?? 0;
    if (queda !== 0) {
      // Si se gastó de más, el hueco lo cubre lo libre.
      await tx.insert(reasignaciones).values({
        userId,
        fecha: hoy(),
        origenId: queda > 0 ? id : null,
        destinoId: queda > 0 ? null : id,
        importeCent: Math.abs(queda),
        nota: "Cierre",
      });
    }
    await soltarRepetidos(tx, userId, id);
    await tx.update(apartados).set({ cerrado: true, recibeIntereses: false }).where(and(eq(apartados.userId, userId), eq(apartados.id, id)));
    return { ok: true, id };
  });
}

export async function reabrirApartado(db: BaseDatos, userId: string, id: number): Promise<ResultadoCuenta> {
  const [a] = await db
    .update(apartados)
    .set({ cerrado: false })
    .where(and(eq(apartados.userId, userId), eq(apartados.id, id)))
    .returning({ id: apartados.id });
  return a ? { ok: true, id } : NO_EXISTE;
}

/** Solo se borra un apartado sin movimientos. Lo que se reservó en él vuelve a libre. */
export async function borrarApartado(db: BaseDatos, userId: string, id: number): Promise<ResultadoCuenta> {
  return db.transaction(async (tx) => {
    if (!(await bloquearApartado(tx, userId, id))) return NO_EXISTE;
    if (await tx.$count(movimientos, and(eq(movimientos.userId, userId), eq(movimientos.apartadoId, id)))) {
      return fallo({ general: "Tiene movimientos, así que no se puede borrar. Ciérralo y conservarás su historial." });
    }
    // Un cambio con otro apartado se queda como un cambio con lo libre, para no alterar el saldo del otro.
    const suyas = and(eq(reasignaciones.userId, userId), or(eq(reasignaciones.origenId, id), eq(reasignaciones.destinoId, id)));
    await tx.delete(reasignaciones).where(and(suyas, sql`(${reasignaciones.origenId} IS NULL OR ${reasignaciones.destinoId} IS NULL)`));
    await tx.update(reasignaciones).set({ origenId: null }).where(and(eq(reasignaciones.userId, userId), eq(reasignaciones.origenId, id)));
    await tx.update(reasignaciones).set({ destinoId: null }).where(and(eq(reasignaciones.userId, userId), eq(reasignaciones.destinoId, id)));
    await soltarRepetidos(tx, userId, id);
    await tx.delete(apartados).where(and(eq(apartados.userId, userId), eq(apartados.id, id)));
    return { ok: true, id };
  });
}
