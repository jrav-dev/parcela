import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { demoCaducada, HORAS_DEMO } from "./demos";

/** Usuario actual o null. Una demo caducada deja de valer aunque aún no se haya borrado. */
export const getUsuario = cache(async () => {
  const sesion = await auth.api.getSession({ headers: await headers() });
  if (!sesion) return null;
  const { id, name, image, isAnonymous, createdAt } = sesion.user;
  const demo = isAnonymous === true;
  if (demo && demoCaducada(createdAt)) return null;
  return {
    id,
    nombre: name,
    imagen: image ?? null,
    demoHasta: demo ? new Date(createdAt.getTime() + HORAS_DEMO * 3_600_000) : null,
  };
});

/** Para páginas y acciones privadas: sin sesión, vuelve a la portada. */
export async function exigirUsuario() {
  const usuario = await getUsuario();
  if (!usuario) redirect("/");
  return usuario;
}
