import { Alert, Box, Title } from "@mantine/core";
import type { Metadata } from "next";
import { Enlace } from "@/components/enlace";
import { FormularioRepetido } from "@/components/formulario-repetido";
import { SinDatos } from "@/components/sin-datos";
import { db } from "@/db";
import { diaEnMes } from "@/lib/calendario";
import { getMovimiento, getOpciones } from "@/lib/consultas";
import { hoy as hoyEnEspana, sumarMeses } from "@/lib/fechas";
import { getRepetidos } from "@/lib/repetidos";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Nuevo repetido" };

export default async function NuevoRepetido({ searchParams }: PageProps<"/repetidos/nuevo">) {
  const { id } = await exigirUsuario();
  const { de } = await searchParams;
  const [m, opciones, repetidos] = await Promise.all([
    typeof de === "string" && /^[1-9]\d{0,8}$/.test(de) ? getMovimiento(db, id, Number(de)) : undefined,
    getOpciones(db, id),
    getRepetidos(db, id),
  ]);
  const hoy = hoyEnEspana();
  const cuentas = opciones.cuentas.filter((c) => c.activa);
  if (!cuentas.length) return <SinDatos hayCuentas={false} />;

  // El movimiento del que se parte ya está apuntado: se empieza un mes después, o en este si es antiguo.
  const mes = m && [sumarMeses(m.fecha.slice(0, 7), 1), hoy.slice(0, 7)].sort().at(-1)!;
  const ya = m && repetidos.find(
    (r) => r.tipo === m.tipo && r.cuentaId === m.cuentaId && r.cuentaDestinoId === m.cuentaDestinoId && r.categoriaId === m.categoriaId &&
      r.apartadoId === m.apartadoId && (r.importeCent === m.importeCent || (r.descripcion !== null && r.descripcion === m.descripcion)),
  );
  return (
    <Box maw={680} mx="auto">
      <Title order={1} fz={{ base: 28, sm: 34 }} mb="xl">Nuevo repetido</Title>
      {ya && (
        <Alert color="yellow" mb="xl" title="Parece que ya se repite" styles={{ title: { color: "inherit" } }}>
          Tienes uno igual: <Enlace href={`/repetidos/${ya.id}`} inherit>{ya.titulo}</Enlace>. Si guardas este, se apuntará dos veces.
        </Alert>
      )}
      <FormularioRepetido
        id={null}
        hoy={hoy}
        opciones={opciones}
        inicial={{
          tipo: m?.tipo ?? "gasto_fijo",
          importe: m ? (m.importeCent / 100).toFixed(2).replace(".", ",") : "",
          cuentaId: m?.cuentaId ?? cuentas[0].id,
          cuentaDestinoId: m?.cuentaDestinoId ?? null,
          categoriaId: m?.categoriaId ?? null,
          apartadoId: m?.apartadoId ?? null,
          descripcion: m?.descripcion ?? "",
          proxima: m && mes ? diaEnMes(mes, Number(m.fecha.slice(8))) : hoy,
          frecuencia: "mensual",
          cuentaMesSiguiente: m ? m.periodo > m.fecha.slice(0, 7) : false,
          automatico: true,
        }}
      />
    </Box>
  );
}
