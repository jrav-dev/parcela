import { Group, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { GrupoDeCategorias, NuevaCategoria } from "@/components/gestion-categorias";
import { db } from "@/db";
import { getCategorias } from "@/lib/categorias";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Ajustes" };

export default async function Ajustes() {
  const { id } = await exigirUsuario();
  const categorias = await getCategorias(db, id);
  return (
    <Stack gap="xl" maw={760} mx="auto">
      <Title order={1} fz={{ base: 28, sm: 34 }}>Ajustes</Title>
      <section>
        <Group justify="space-between" mb="xs">
          <Title order={2} fz={{ base: 22, sm: 24 }}>Categorías</Title>
          <NuevaCategoria />
        </Group>
        <Text c="dimmed" mb="xl">El orden es el mismo en el que salen al apuntar.</Text>
        <Stack gap="xl">
          {(["gasto_variable", "gasto_fijo", "ingreso"] as const).map((grupo) => (
            <GrupoDeCategorias key={grupo} grupo={grupo} categorias={categorias} />
          ))}
        </Stack>
      </section>
    </Stack>
  );
}
