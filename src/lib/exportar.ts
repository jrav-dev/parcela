import { and, asc, eq } from "drizzle-orm";
import type { BaseDatos } from "@/db";
import { apartados, categorias, cuentas, movimientos, reasignaciones, repeticiones, repetidos } from "@/db/schema";
import { getResumenMensual, getSaldos } from "./consultas";
import type { DatosImportacion } from "./importar";

const opcional = <T>(v: T | null) => v ?? undefined;

/** Todos los datos del usuario, en el formato que lee el importador y con sus comprobaciones. */
export async function exportar(db: BaseDatos, userId: string): Promise<DatosImportacion> {
  // Una sola foto de los datos, aunque se esté apuntando algo a la vez.
  return db.transaction(
    async (tx) => {
      const ctas = await tx.select().from(cuentas).where(eq(cuentas.userId, userId)).orderBy(asc(cuentas.orden), asc(cuentas.id));
      const cats = await tx.select().from(categorias).where(eq(categorias.userId, userId)).orderBy(asc(categorias.orden), asc(categorias.id));
      const aps = await tx.select().from(apartados).where(eq(apartados.userId, userId)).orderBy(asc(apartados.orden), asc(apartados.id));
      const movs = await tx.select().from(movimientos).where(and(eq(movimientos.userId, userId))).orderBy(asc(movimientos.fecha), asc(movimientos.id));
      const cambios = await tx.select().from(reasignaciones).where(eq(reasignaciones.userId, userId)).orderBy(asc(reasignaciones.id));
      const reps = await tx.select().from(repetidos).where(eq(repetidos.userId, userId)).orderBy(asc(repetidos.id));
      const hechos = await tx.select().from(repeticiones).where(eq(repeticiones.userId, userId)).orderBy(asc(repeticiones.mes));
      const saldos = await getSaldos(tx, userId);
      const meses = await getResumenMensual(tx, userId);

      const cuenta = new Map(ctas.map((c) => [c.id, c.nombre]));
      const categoria = new Map(cats.map((c) => [c.id, c.nombre]));
      const apartado = new Map(aps.map((a) => [a.id, a]));
      const posicion = new Map(movs.map((m, i) => [m.id, i + 1]));
      return {
        cuentas: ctas.map((c) => ({ nombre: c.nombre, tipo: c.tipo, saldoInicialCent: c.saldoInicialCent, activa: c.activa, redondeo: c.redondeoDestinoId ? cuenta.get(c.redondeoDestinoId) : undefined })),
        categorias: cats.map((c) => ({ nombre: c.nombre, grupo: c.grupo, icono: opcional(c.icono), extraordinaria: c.extraordinaria })),
        apartados: aps.map((a) => ({
          nombre: a.nombre,
          cuenta: cuenta.get(a.cuentaId)!,
          objetivoCent: opcional(a.objetivoCent),
          recibeIntereses: a.recibeIntereses,
          cerrado: a.cerrado,
        })),
        movimientos: movs.map((m) => ({
          fecha: m.fecha,
          periodo: m.periodo,
          tipo: m.tipo,
          cuenta: cuenta.get(m.cuentaId)!,
          destino: m.cuentaDestinoId ? cuenta.get(m.cuentaDestinoId) : undefined,
          categoria: m.categoriaId ? categoria.get(m.categoriaId) : undefined,
          apartado: m.apartadoId ? apartado.get(m.apartadoId)?.nombre : undefined,
          importeCent: m.importeCent,
          descripcion: opcional(m.descripcion),
          redondeoDe: m.redondeoDeId ? posicion.get(m.redondeoDeId) : undefined,
        })),
        reasignaciones: cambios.map((c) => {
          const origen = c.origenId ? apartado.get(c.origenId) : undefined;
          const destino = c.destinoId ? apartado.get(c.destinoId) : undefined;
          return {
            fecha: c.fecha,
            cuenta: cuenta.get((origen ?? destino)!.cuentaId)!,
            origen: origen?.nombre,
            destino: destino?.nombre,
            importeCent: c.importeCent,
            nota: opcional(c.nota),
          };
        }),
        repetidos: reps.map((x) => ({
          tipo: x.tipo,
          cuenta: cuenta.get(x.cuentaId)!,
          destino: x.cuentaDestinoId ? cuenta.get(x.cuentaDestinoId) : undefined,
          categoria: x.categoriaId ? categoria.get(x.categoriaId) : undefined,
          apartado: x.apartadoId ? apartado.get(x.apartadoId)?.nombre : undefined,
          importeCent: x.importeCent,
          descripcion: opcional(x.descripcion),
          frecuencia: x.frecuencia,
          dia: x.dia,
          desde: x.desde,
          cuentaMesSiguiente: x.cuentaMesSiguiente,
          automatico: x.automatico,
          pausado: x.pausado,
          resueltos: hechos.filter((h) => h.repetidoId === x.id).map((h) => ({ mes: h.mes, omitido: h.omitida })),
        })),
        comprobar: {
          saldosCent: Object.fromEntries(saldos.map((c) => [c.nombre, c.saldoCent])),
          meses: meses.map(({ periodo, ingresosCent, extraCent, fijosCent, variablesCent, ajenosCent, patrimonioCent }) => ({
            periodo, ingresosCent, extraCent, fijosCent, variablesCent, ajenosCent, patrimonioCent,
          })),
        },
      };
    },
    { isolationLevel: "repeatable read" },
  );
}
