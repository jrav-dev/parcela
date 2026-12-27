import { db } from "@/db";
import { exportar } from "@/lib/exportar";
import { hoy } from "@/lib/fechas";
import { exigirUsuario } from "@/lib/sesion";

export async function GET() {
  const { id } = await exigirUsuario();
  return new Response(JSON.stringify(await exportar(db, id), null, 1), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="finanzas-${hoy()}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
