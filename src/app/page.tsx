import { Container, Stack, Text, Title } from "@mantine/core";
import { redirect } from "next/navigation";
import { Banda } from "@/components/banda";
import { Entrar } from "@/components/entrar";
import { Marca } from "@/components/logo";
import { hayGitHub } from "@/lib/auth";
import { getUsuario } from "@/lib/sesion";

const EJEMPLO = [
  { id: 1, nombre: "Día a día", saldoCent: 170000, apartados: [], libreCent: 170000 },
  {
    id: 2,
    nombre: "Ahorro",
    saldoCent: 730000,
    libreCent: 130000,
    apartados: [
      { id: 1, nombre: "Colchón", saldoCent: 400000, color: 0 },
      { id: 2, nombre: "Viaje", saldoCent: 95000, color: 1 },
      { id: 3, nombre: "Portátil", saldoCent: 105000, color: 2 },
    ],
  },
];

export default async function Portada({ searchParams }: PageProps<"/">) {
  if (await getUsuario()) redirect("/panel");
  const { error } = await searchParams;

  return (
    <Container component="main" size="lg" px={{ base: "md", sm: 32 }} py={{ base: 28, md: 48 }}>
      <Marca size={34} />
      <Stack gap="xl" maw={760} mt={{ base: 48, md: 72 }}>
        <Title order={1} fz={{ base: 40, sm: 64 }} lh={1.02} textWrap="balance" style={{ letterSpacing: "-0.035em" }}>
          Sabe para qué es cada euro que tienes ahorrado
        </Title>
        <Text fz="xl" c="dimmed" maw={560}>
          Apunta lo que entra y lo que sale, reparte tus ahorros en apartados y mira cada mes cuánto has guardado.
        </Text>
        <Entrar conGitHub={hayGitHub} rechazado={Boolean(error)} />
      </Stack>
      <Text c="dimmed" mt={{ base: 56, md: 88 }} mb="md">Así se ve tu dinero, con datos de ejemplo</Text>
      <Banda cuentas={EJEMPLO} leyenda="nombres" />
    </Container>
  );
}
