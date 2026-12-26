import { timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { borrarDemosCaducadas } from "@/lib/demos";

function autorizado(cabecera: string | null) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || !cabecera) return false;
  const a = Buffer.from(cabecera);
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(peticion: Request) {
  if (!autorizado(peticion.headers.get("authorization"))) return new Response(null, { status: 401 });
  return Response.json({ borradas: await borrarDemosCaducadas(db) });
}
