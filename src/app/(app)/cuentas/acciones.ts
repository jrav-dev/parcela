"use server";

import { revalidatePath } from "next/cache";
import { db, type BaseDatos } from "@/db";
import * as reglas from "@/lib/cuentas";
import type { DatosApartado, DatosCuenta, DatosMover, ResultadoCuenta } from "@/lib/cuentas";
import { exigirUsuario } from "@/lib/sesion";

async function ejecutar(accion: (db: BaseDatos, userId: string) => Promise<ResultadoCuenta>) {
  const { id } = await exigirUsuario();
  const r = await accion(db, id);
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

// Los identificadores llegan del navegador: lo que no sea un entero válido no existe.
const entero = (id: number) => (Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : 0);

export const guardarCuenta = async (id: number | null, datos: DatosCuenta) =>
  ejecutar((db, u) => reglas.guardarCuenta(db, u, id === null ? null : entero(id), datos));
export const archivarCuenta = async (id: number, archivar: boolean) =>
  ejecutar((db, u) => reglas.archivarCuenta(db, u, entero(id), archivar === true));
export const borrarCuenta = async (id: number) => ejecutar((db, u) => reglas.borrarCuenta(db, u, entero(id)));

export const guardarApartado = async (id: number | null, datos: DatosApartado) =>
  ejecutar((db, u) => reglas.guardarApartado(db, u, id === null ? null : entero(id), datos));
export const moverDinero = async (datos: DatosMover) => ejecutar((db, u) => reglas.moverDinero(db, u, datos));
export const cerrarApartado = async (id: number) => ejecutar((db, u) => reglas.cerrarApartado(db, u, entero(id)));
export const reabrirApartado = async (id: number) => ejecutar((db, u) => reglas.reabrirApartado(db, u, entero(id)));
export const borrarApartado = async (id: number) => ejecutar((db, u) => reglas.borrarApartado(db, u, entero(id)));
