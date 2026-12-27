/**
 * Carga datos en la cuenta de un usuario.
 *
 *   pnpm importar privado/datos.json --email yo@ejemplo.com [--nombre Yo] [--reemplazar] [--probar]
 *
 * Si el usuario no existe, lo crea: al entrar con GitHub con ese mismo email, se usa esa cuenta.
 * Con --probar hace todo el proceso y lo deshace. El formato está en docs/importar.md.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { ErrorImportacion, importar } from "@/lib/importar";

async function main() {
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      email: { type: "string" },
      nombre: { type: "string", default: "Yo" },
      reemplazar: { type: "boolean", default: false },
      probar: { type: "boolean", default: false },
    },
  });
  const email = o.email?.trim().toLowerCase();
  if (positionals.length !== 1 || !email?.includes("@")) {
    throw new ErrorImportacion(["Uso: pnpm importar <fichero.json> --email <email> [--reemplazar] [--probar]"]);
  }
  const datos: unknown = JSON.parse(readFileSync(positionals[0], "utf8"));

  let [u] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  const nuevo = !u;
  if (nuevo) {
    [u] = await db.insert(user).values({ id: randomUUID(), name: o.nombre, email, emailVerified: true }).returning({ id: user.id });
  }
  let guardado = false;
  try {
    const n = await importar(db, u.id, datos, { reemplazar: o.reemplazar, soloProbar: o.probar });
    guardado = !o.probar;
    console.log(`${o.probar ? "Prueba correcta, sin guardar nada" : "Importado"}: ${n.cuentas} cuentas, ${n.categorias} categorías, ${n.apartados} apartados y ${n.movimientos} movimientos.`);
  } finally {
    if (nuevo && !guardado) await db.delete(user).where(eq(user.id, u.id));
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof ErrorImportacion ? `No se ha importado nada:\n- ${e.problemas.join("\n- ")}` : e);
    process.exit(1);
  });
