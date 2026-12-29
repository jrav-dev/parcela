"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { GrupoCategoria } from "@/db/schema";
import * as reglas from "@/lib/categorias";
import type { DatosCategoria } from "@/lib/categorias";
import type { ResultadoCuenta } from "@/lib/cuentas";
import { exigirUsuario } from "@/lib/sesion";

async function ejecutar(accion: (userId: string) => Promise<ResultadoCuenta>) {
  const { id } = await exigirUsuario();
  const r = await accion(id);
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

// Los identificadores llegan del navegador: lo que no sea un entero válido no existe.
const entero = (id: number) => (Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : 0);

export const guardarCategoria = async (id: number | null, datos: DatosCategoria) =>
  ejecutar((u) => reglas.guardarCategoria(db, u, id === null ? null : entero(id), datos));
export const ordenarCategorias = async (grupo: GrupoCategoria, ids: number[]) => ejecutar((u) => reglas.ordenarCategorias(db, u, grupo, ids));
export const borrarCategoria = async (id: number, destino?: number | null) => ejecutar((u) => reglas.borrarCategoria(db, u, entero(id), destino));
