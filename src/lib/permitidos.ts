/** Solo entran emails verificados que estén en EMAILS_PERMITIDOS. Lista vacía: no entra nadie. */
export function emailPermitido(
  usuario: { email: string; emailVerified?: boolean },
  lista = process.env.EMAILS_PERMITIDOS ?? "",
) {
  if (!usuario.emailVerified) return false;
  const permitidos = lista.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return permitidos.includes(usuario.email.toLowerCase());
}
