import { timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { borrarDemosCaducadas } from "@/lib/demos";
import { ponerAlDiaATodos } from "@/lib/repetidos";

function autorizado(cabecera: string | null) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || !cabecera) return false;
  const a = Buffer.from(cabecera);
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Cada noche: borra las demos caducadas y apunta los repetidos automáticos que tocan. */
export async function GET(peticion: Request) {
  if (!autorizado(peticion.headers.get("authorization"))) return new Response(null, { status: 401 });
  const borradas = await borrarDemosCaducadas(db);
  return Response.json({ borradas, apuntados: await ponerAlDiaATodos(db) });
}
