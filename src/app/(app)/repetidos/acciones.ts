"use server";

import { revalidatePath } from "next/cache";
import { db, type BaseDatos } from "@/db";
import * as reglas from "@/lib/repetidos";
import type { DatosRepetido, ResultadoRepetido } from "@/lib/repetidos";
import { exigirUsuario } from "@/lib/sesion";

async function ejecutar(accion: (db: BaseDatos, userId: string) => Promise<ResultadoRepetido>) {
  const { id } = await exigirUsuario();
  const r = await accion(db, id);
  if (r.ok) {
    // Si lo que se acaba de guardar ya tocaba, se apunta sin esperar a la noche.
    await reglas.ponerAlDia(db, id);
    revalidatePath("/", "layout");
  }
  return r;
}

const entero = (id: number) => (Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : 0);

export const guardarRepetido = async (id: number | null, datos: DatosRepetido) =>
  ejecutar((db, u) => reglas.guardarRepetido(db, u, id === null ? null : entero(id), datos));
export const pausarRepetido = async (id: number, pausar: boolean) =>
  ejecutar((db, u) => reglas.pausarRepetido(db, u, entero(id), pausar === true));
export const borrarRepetido = async (id: number) => ejecutar((db, u) => reglas.borrarRepetido(db, u, entero(id)));
export const confirmarMes = async (id: number, mes: string, importe: string) =>
  ejecutar((db, u) => reglas.confirmarMes(db, u, entero(id), mes, importe));
export const omitirMes = async (id: number, mes: string) => ejecutar((db, u) => reglas.omitirMes(db, u, entero(id), mes));

export async function aceptarSugerencias(claves: string[]): Promise<ResultadoRepetido> {
  return ejecutar(async (db, u) => {
    const n = await reglas.aceptarSugerencias(db, u, claves);
    return n ? { ok: true, id: n } : { ok: false, errores: { general: "Ya no hay nada que añadir. Recarga la página." } };
  });
}
