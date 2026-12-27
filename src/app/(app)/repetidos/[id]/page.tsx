import { Box, Title } from "@mantine/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormularioRepetido } from "@/components/formulario-repetido";
import { db } from "@/db";
import { diaEnMes } from "@/lib/calendario";
import { getOpciones } from "@/lib/consultas";
import { hoy as hoyEnEspana } from "@/lib/fechas";
import { getRepetidos } from "@/lib/repetidos";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Editar repetido" };

export default async function EditarRepetido({ params }: PageProps<"/repetidos/[id]">) {
  const usuario = await exigirUsuario();
  const { id } = await params;
  const hoy = hoyEnEspana();
  const [todos, opciones] = await Promise.all([getRepetidos(db, usuario.id, hoy), getOpciones(db, usuario.id)]);
  const r = todos.find((x) => String(x.id) === id);
  if (!r) notFound();
  return (
    <Box maw={680} mx="auto">
      <Title order={1} fz={{ base: 28, sm: 34 }} mb="xl">Editar repetido</Title>
      <FormularioRepetido
        id={r.id}
        hoy={hoy}
        opciones={opciones}
        inicial={{
          tipo: r.tipo,
          importe: (r.importeCent / 100).toFixed(2).replace(".", ","),
          cuentaId: r.cuentaId,
          cuentaDestinoId: r.cuentaDestinoId,
          categoriaId: r.categoriaId,
          apartadoId: r.apartadoId,
          descripcion: r.descripcion ?? "",
          proxima: r.pendientes[0] ?? r.siguiente ?? diaEnMes(r.desde, r.dia),
          frecuencia: r.frecuencia,
          cuentaMesSiguiente: r.cuentaMesSiguiente,
          automatico: r.automatico,
        }}
      />
    </Box>
  );
}
