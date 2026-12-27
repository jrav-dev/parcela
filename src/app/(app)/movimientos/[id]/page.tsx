import { Box, Group, Title } from "@mantine/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnlaceBoton } from "@/components/enlace-boton";
import { FormularioMovimiento } from "@/components/formulario-movimiento";
import { db } from "@/db";
import { getMovimiento, getOpciones } from "@/lib/consultas";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Editar movimiento" };

export default async function EditarMovimiento({ params }: PageProps<"/movimientos/[id]">) {
  const usuario = await exigirUsuario();
  const { id: texto } = await params;
  if (!/^[1-9]\d{0,8}$/.test(texto)) notFound();
  const [m, opciones] = await Promise.all([getMovimiento(db, usuario.id, Number(texto)), getOpciones(db, usuario.id)]);
  if (!m) notFound();
  return (
    <Box maw={680} mx="auto">
      <Group justify="space-between" mb="xl">
        <Title order={1} fz={{ base: 28, sm: 34 }}>Editar movimiento</Title>
        <EnlaceBoton href={`/repetidos/nuevo?de=${m.id}`} variant="default">Repetir cada mes</EnlaceBoton>
      </Group>
      <FormularioMovimiento
        id={m.id}
        opciones={opciones}
        inicial={{
          tipo: m.tipo,
          importe: (m.importeCent / 100).toFixed(2).replace(".", ","),
          fecha: m.fecha,
          periodo: m.periodo,
          cuentaId: m.cuentaId,
          cuentaDestinoId: m.cuentaDestinoId,
          categoriaId: m.categoriaId,
          apartadoId: m.apartadoId,
          descripcion: m.descripcion ?? "",
        }}
      />
    </Box>
  );
}
