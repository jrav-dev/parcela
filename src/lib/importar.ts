import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { BaseDatos } from "@/db";
import {
  apartados,
  categorias,
  cuentas,
  frecuencia,
  grupoCategoria,
  movimientos,
  reasignaciones,
  repeticiones,
  repetidos,
  tipoCuenta,
  tipoMovimiento,
} from "@/db/schema";
import { getResumenMensual, getSaldos } from "./consultas";
import { esFecha } from "./fechas";

const nombre = z.string().trim().min(1).max(60);
const cent = z.number().int();
const periodo = z.string().refine((p) => esFecha(`${p}-01`), "Mes no válido, se espera AAAA-MM");

/** Formato del fichero. Los importes van en céntimos y las relaciones, por nombre. */
export const esquemaImportacion = z.strictObject({
  cuentas: z.array(z.strictObject({ nombre, tipo: z.enum(tipoCuenta.enumValues), saldoInicialCent: cent, activa: z.boolean().default(true), redondeo: nombre.optional() })).min(1),
  categorias: z.array(
    z.strictObject({
      nombre,
      grupo: z.enum(grupoCategoria.enumValues),
      icono: z.string().max(30).optional(),
      extraordinaria: z.boolean().default(false),
    }),
  ),
  apartados: z
    .array(z.strictObject({ nombre, cuenta: nombre, objetivoCent: cent.positive().optional(), recibeIntereses: z.boolean().default(false), cerrado: z.boolean().default(false) }))
    .default([]),
  movimientos: z.array(
    z.strictObject({
      fecha: z.string().refine(esFecha, "Fecha no válida, se espera AAAA-MM-DD"),
      periodo: periodo.optional(),
      tipo: z.enum(tipoMovimiento.enumValues),
      cuenta: nombre,
      destino: nombre.optional(),
      categoria: nombre.optional(),
      apartado: nombre.optional(),
      importeCent: cent.positive(),
      descripcion: z.string().trim().max(200).optional(),
      /** En un traspaso de redondeo, el puesto de su gasto en esta lista, empezando por 1. */
      redondeoDe: z.number().int().positive().optional(),
    }),
  ),
  /** Cambios de reparto dentro de una cuenta. Sin origen o sin destino, ese extremo es «libre». */
  reasignaciones: z
    .array(
      z.strictObject({
        fecha: z.string().refine(esFecha, "Fecha no válida, se espera AAAA-MM-DD"),
        cuenta: nombre,
        origen: nombre.optional(),
        destino: nombre.optional(),
        importeCent: cent.positive(),
        nota: z.string().max(200).optional(),
      }),
    )
    .default([]),
  /** Lo que se repite, con los meses que ya están apuntados u omitidos para no duplicarlos. */
  repetidos: z
    .array(
      z.strictObject({
        tipo: z.enum(tipoMovimiento.enumValues),
        cuenta: nombre,
        destino: nombre.optional(),
        categoria: nombre.optional(),
        apartado: nombre.optional(),
        importeCent: cent.positive(),
        descripcion: z.string().trim().max(120).optional(),
        frecuencia: z.enum(frecuencia.enumValues),
        dia: z.number().int().min(1).max(31),
        desde: periodo,
        cuentaMesSiguiente: z.boolean().default(false),
        automatico: z.boolean().default(false),
        pausado: z.boolean().default(false),
        resueltos: z.array(z.strictObject({ mes: periodo, omitido: z.boolean().default(false) })).default([]),
      }),
    )
    .default([]),
  /** Lo que debe salir. Si algo no coincide, no se guarda nada. */
  comprobar: z
    .strictObject({
      saldosCent: z.record(z.string(), cent).default({}),
      meses: z
        .array(z.strictObject({ periodo, ingresosCent: cent, extraCent: cent, fijosCent: cent, variablesCent: cent, ajenosCent: cent, patrimonioCent: cent }))
        .default([]),
    })
    .default({ saldosCent: {}, meses: [] }),
});

export type DatosImportacion = z.input<typeof esquemaImportacion>;

export class ErrorImportacion extends Error {
  constructor(readonly problemas: string[]) {
    super(problemas.join("\n"));
  }
}

type Opciones = { reemplazar?: boolean; soloProbar?: boolean };
class Deshacer extends Error {}

/** Carga los datos de un usuario en una sola transacción: o entra todo y cuadra, o no cambia nada. */
export async function importar(db: BaseDatos, userId: string, entrada: unknown, { reemplazar, soloProbar }: Opciones = {}) {
  const r = esquemaImportacion.safeParse(entrada);
  if (!r.success) throw new ErrorImportacion(r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
  const datos = r.data;

  const informe = { cuentas: datos.cuentas.length, categorias: datos.categorias.length, apartados: datos.apartados.length, movimientos: datos.movimientos.length };
  try {
    await db.transaction(async (tx) => {
      const [nMovs, nCuentas] = [
        await tx.$count(movimientos, eq(movimientos.userId, userId)),
        await tx.$count(cuentas, eq(cuentas.userId, userId)),
      ];
      if ((nMovs || nCuentas) && !reemplazar) {
        throw new ErrorImportacion([`Este usuario ya tiene ${nCuentas} cuentas y ${nMovs} movimientos. Usa --reemplazar para sustituirlos.`]);
      }
      for (const tabla of [repetidos, movimientos, reasignaciones, apartados, categorias, cuentas]) await tx.delete(tabla).where(eq(tabla.userId, userId));

      const idCuenta = new Map(
        (
          await tx
            .insert(cuentas)
            .values(datos.cuentas.map(({ nombre, tipo, saldoInicialCent, activa }, orden) => ({ nombre, tipo, saldoInicialCent, activa, userId, orden })))
            .returning({ id: cuentas.id, nombre: cuentas.nombre })
        ).map((c) => [c.nombre, c.id]),
      );
      const listaCategorias = datos.categorias.length
        ? await tx
            .insert(categorias)
            .values(datos.categorias.map((c, orden) => ({ ...c, userId, orden })))
            .returning({ id: categorias.id, nombre: categorias.nombre, grupo: categorias.grupo })
        : [];

      const problemas: string[] = [];
      const cuentaDe = (n: string, donde: string) => {
        const id = idCuenta.get(n);
        if (!id) problemas.push(`${donde}: no existe la cuenta «${n}»`);
        return id ?? 0;
      };
      for (const c of datos.cuentas.filter((x) => x.redondeo)) {
        const destinoId = cuentaDe(c.redondeo!, `Redondeo de ${c.nombre}`);
        if (c.redondeo === c.nombre) problemas.push(`Redondeo de ${c.nombre}: tiene que ir a otra cuenta`);
        else if (destinoId) await tx.update(cuentas).set({ redondeoDestinoId: destinoId }).where(eq(cuentas.id, idCuenta.get(c.nombre)!));
      }
      const filasApartado = datos.apartados.map(({ cuenta, ...a }, orden) => ({ ...a, userId, orden, cuentaId: cuentaDe(cuenta, `Apartado ${a.nombre}`) }));
      if (problemas.length) throw new ErrorImportacion(problemas);
      const listaApartados = filasApartado.length
        ? await tx.insert(apartados).values(filasApartado).returning({ id: apartados.id, nombre: apartados.nombre, cuentaId: apartados.cuentaId })
        : [];

      type Relaciones = Pick<(typeof datos.movimientos)[number], "tipo" | "cuenta" | "destino" | "categoria" | "apartado">;
      const relacionar = (m: Relaciones, donde: string) => {
        const cuentaId = cuentaDe(m.cuenta, donde);
        const traspaso = m.tipo === "traspaso";
        const cuentaDestinoId = m.destino ? cuentaDe(m.destino, donde) : null;
        if (traspaso !== (cuentaDestinoId !== null)) problemas.push(`${donde}: solo los traspasos llevan cuenta de destino, y la necesitan`);
        if (cuentaDestinoId === cuentaId) problemas.push(`${donde}: el origen y el destino son la misma cuenta`);

        let categoriaId: number | null = null;
        if (m.categoria) {
          // Una categoría puede repetirse como ingreso y como gasto; se prefiere la del mismo tipo.
          const posibles = listaCategorias.filter((c) => c.nombre === m.categoria && (c.grupo === "ingreso") === (m.tipo === "ingreso"));
          const c = posibles.find((p) => p.grupo === m.tipo) ?? posibles[0];
          if (traspaso || m.tipo === "gasto_ajeno") problemas.push(`${donde}: los traspasos y los gastos ajenos no llevan categoría`);
          else if (!c) problemas.push(`${donde}: no existe la categoría «${m.categoria}» para este tipo`);
          else categoriaId = c.id;
        }
        let apartadoId: number | null = null;
        if (m.apartado) {
          const a = listaApartados.find((x) => x.nombre === m.apartado && (x.cuentaId === cuentaId || x.cuentaId === cuentaDestinoId));
          if (a) apartadoId = a.id;
          else problemas.push(`${donde}: no existe el apartado «${m.apartado}» en esa cuenta`);
        }
        return { userId, tipo: m.tipo, cuentaId, cuentaDestinoId, categoriaId, apartadoId };
      };
      const filas = datos.movimientos.map((m, i) => ({
        ...relacionar(m, `Movimiento ${i + 1} (${m.fecha}, ${m.importeCent / 100} €)`),
        fecha: m.fecha,
        periodo: m.periodo ?? m.fecha.slice(0, 7),
        importeCent: m.importeCent,
        descripcion: m.descripcion || null,
      }));
      const redondeos = datos.movimientos.flatMap((m, i) => (m.redondeoDe ? [{ i, gasto: m.redondeoDe - 1 }] : []));
      for (const { i, gasto } of redondeos) {
        const donde = `Movimiento ${i + 1}: redondeoDe`;
        if (datos.movimientos[i].tipo !== "traspaso") problemas.push(`${donde} solo vale en un traspaso`);
        if (!datos.movimientos[gasto]?.tipo.startsWith("gasto")) problemas.push(`${donde} no apunta a un gasto`);
        if (redondeos.some((r) => r.gasto === gasto && r.i < i)) problemas.push(`${donde} repite un gasto que ya tiene redondeo`);
      }
      const filasRepetido = datos.repetidos.map(({ resueltos, cuenta, destino, categoria, apartado, ...x }, i) => ({
        resueltos,
        fila: { ...x, ...relacionar({ tipo: x.tipo, cuenta, destino, categoria, apartado }, `Repetido ${i + 1} (${x.importeCent / 100} €)`), descripcion: x.descripcion || null },
      }));
      if (problemas.length) throw new ErrorImportacion(problemas);

      const filasCambio = datos.reasignaciones.map((c, i) => {
        const donde = `Cambio de reparto ${i + 1} (${c.fecha})`;
        const cuentaId = cuentaDe(c.cuenta, donde);
        const apartadoDe = (n: string | undefined) => {
          if (n === undefined) return null;
          const a = listaApartados.find((x) => x.nombre === n && x.cuentaId === cuentaId);
          if (!a) problemas.push(`${donde}: no existe el apartado «${n}» en esa cuenta`);
          return a?.id ?? null;
        };
        const [origenId, destinoId] = [apartadoDe(c.origen), apartadoDe(c.destino)];
        if (c.origen === c.destino) problemas.push(`${donde}: el origen y el destino son el mismo`);
        return { userId, fecha: c.fecha, origenId, destinoId, importeCent: c.importeCent, nota: c.nota ?? null };
      });
      if (problemas.length) throw new ErrorImportacion(problemas);
      if (filasCambio.length) await tx.insert(reasignaciones).values(filasCambio);

      const ids: number[] = [];
      for (let i = 0; i < filas.length; i += 500) {
        ids.push(...(await tx.insert(movimientos).values(filas.slice(i, i + 500)).returning({ id: movimientos.id })).map((m) => m.id));
      }
      if (redondeos.length) {
        // Todos en una consulta: puede haber cientos.
        const pares = sql.join(redondeos.map((r) => sql`(${ids[r.i]}::int, ${ids[r.gasto]}::int)`), sql`, `);
        await tx.execute(sql`UPDATE movimientos SET redondeo_de_id = v.gasto FROM (VALUES ${pares}) AS v(id, gasto) WHERE movimientos.id = v.id`);
      }

      for (const { fila, resueltos } of filasRepetido) {
        const [{ id }] = await tx.insert(repetidos).values(fila).returning({ id: repetidos.id });
        if (resueltos.length) {
          await tx.insert(repeticiones).values(resueltos.map((x) => ({ userId, repetidoId: id, mes: x.mes, omitida: x.omitido })));
        }
      }

      problemas.push(...(await comprobar(tx, userId, datos.comprobar)));
      if (problemas.length) throw new ErrorImportacion(problemas);
      if (soloProbar) throw new Deshacer();
    });
  } catch (e) {
    if (!(e instanceof Deshacer)) throw e;
  }
  return informe;
}

async function comprobar(tx: BaseDatos, userId: string, esperado: z.output<typeof esquemaImportacion>["comprobar"]) {
  const problemas: string[] = [];
  const comparar = (que: string, sale: number | undefined, debe: number) => {
    if (sale !== debe) problemas.push(`${que}: sale ${sale === undefined ? "nada" : sale / 100} y debería ser ${debe / 100}`);
  };
  const saldos = new Map((await getSaldos(tx, userId)).map((c) => [c.nombre, c.saldoCent]));
  for (const [cuenta, debe] of Object.entries(esperado.saldosCent)) comparar(`Saldo de ${cuenta}`, saldos.get(cuenta), debe);
  if (esperado.meses.length) {
    const meses = new Map((await getResumenMensual(tx, userId)).map((m) => [m.periodo, m]));
    for (const { periodo: p, ...totales } of esperado.meses) {
      for (const [k, debe] of Object.entries(totales)) comparar(`${p}, ${k}`, meses.get(p)?.[k as keyof typeof totales], debe);
    }
  }
  return problemas;
}
