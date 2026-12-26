import { Card, Container, Grid, GridCol, Group, Stack, Text, Title } from "@mantine/core";
import { redirect } from "next/navigation";
import { Entrar } from "@/components/entrar";
import { Reparto } from "@/components/reparto";
import { hayGitHub } from "@/lib/auth";
import { formatEuros } from "@/lib/dinero";
import { getUsuario } from "@/lib/sesion";

const EJEMPLO = [
  { nombre: "Colchón", saldoCent: 420000, objetivoCent: 600000 },
  { nombre: "Viaje a Lisboa", saldoCent: 81400, objetivoCent: 120000 },
  { nombre: "Portátil nuevo", saldoCent: 96000, objetivoCent: 150000 },
];
const LIBRE = 132600;

export default async function Portada({ searchParams }: PageProps<"/">) {
  if (await getUsuario()) redirect("/panel");
  const { error } = await searchParams;
  const total = EJEMPLO.reduce((s, p) => s + p.saldoCent, LIBRE);

  return (
    <Container component="main" size="lg" py={{ base: 40, md: 96 }}>
      <Grid gap={{ base: 40, md: 72 }} align="center">
        <GridCol span={{ base: 12, md: 7 }}>
          <Stack gap="xl">
            <Title order={1} fz={{ base: 38, sm: 54 }} lh={1.05} textWrap="balance" style={{ letterSpacing: "-0.03em" }}>
              Sabe para qué es cada euro que tienes ahorrado
            </Title>
            <Text size="lg" c="dimmed" maw={520}>
              Apunta lo que entra y lo que sale, reparte tus ahorros en apartados y mira cada mes cuánto has guardado de verdad.
            </Text>
            <Entrar conGitHub={hayGitHub} rechazado={Boolean(error)} />
          </Stack>
        </GridCol>
        <GridCol span={{ base: 12, md: 5 }}>
          <Card padding="xl">
            <Group justify="space-between" align="baseline" mb="lg">
              <Text fw={600}>Cuenta de ahorro</Text>
              <Text fz={26} fw={700} className="cifra">{formatEuros(total)}</Text>
            </Group>
            <Reparto partes={EJEMPLO} libreCent={LIBRE} />
          </Card>
        </GridCol>
      </Grid>
    </Container>
  );
}
