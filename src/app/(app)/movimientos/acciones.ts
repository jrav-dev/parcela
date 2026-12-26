"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { borrarMovimiento, guardarMovimiento, type DatosMovimiento, type Resultado } from "@/lib/movimientos";
import { exigirUsuario } from "@/lib/sesion";

const idValido = (id: unknown): id is number => Number.isInteger(id) && (id as number) > 0;

export async function guardar(id: number | null, datos: DatosMovimiento): Promise<Resultado> {
  const usuario = await exigirUsuario();
  if (id !== null && !idValido(id)) return { ok: false, errores: { general: "Este movimiento ya no existe" } };
  const r = await guardarMovimiento(db, usuario.id, id, datos, { demo: usuario.demoHasta !== null });
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

export async function borrar(id: number): Promise<string | null> {
  const usuario = await exigirUsuario();
  const periodo = idValido(id) ? await borrarMovimiento(db, usuario.id, id) : null;
  revalidatePath("/", "layout");
  return periodo;
}
