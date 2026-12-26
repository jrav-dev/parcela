import { ColorSwatch, Divider, Grid, GridCol, Group, Progress, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { Banda } from "@/components/banda";
import { FilaMovimiento } from "@/components/fila-movimiento";
import { db } from "@/db";
import { getApartados, getMovimientos } from "@/lib/consultas";
import { colorApartado } from "@/lib/colores";
import { formatEuros, formatEurosRedondos } from "@/lib/dinero";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Apartados" };

export default async function Apartados() {
  const { id } = await exigirUsuario();
  const grupos = await getApartados(db, id);
  const movimientos = new Map(
    await Promise.all(
      grupos
        .flatMap((g) => g.apartados)
        .map(async (a) => [a.id, await getMovimientos(db, id, { apartadoId: a.id, limite: 4 })] as const),
    ),
  );

  return (
    <Stack gap={48}>
      <div>
        <Title order={1} fz={{ base: 28, sm: 34 }}>Apartados</Title>
        <Text c="dimmed" mt="xs" maw={560}>
          Partes de tus ahorros reservadas para algo. El dinero sigue en tu cuenta: aquí solo sabes para qué es.
        </Text>
      </div>
      {!grupos.length && <Text>Aún no has reservado dinero para nada.</Text>}
      {grupos.map(({ cuenta, apartados, libreCent }) => (
        <Stack key={cuenta.id} gap={48}>
          <Banda cuentas={[{ ...cuenta, apartados, libreCent }]} leyenda="libre" />
          <Grid gap={{ base: 40, md: 56 }}>
            {apartados.map((a) => {
              const color = colorApartado(a.color).fondo;
              const falta = a.objetivoCent ? a.objetivoCent - a.saldoCent : 0;
              return (
                <GridCol key={a.id} span={{ base: 12, md: 6 }} component="section" id={`apartado-${a.id}`} style={{ scrollMarginTop: 24 }}>
                  <Group justify="space-between" align="baseline" wrap="nowrap">
                    <Group gap="sm" wrap="nowrap" miw={0}>
                      <ColorSwatch size={14} radius={4} color={color} withShadow={false} aria-hidden />
                      <Title order={2} fz="xl">{a.nombre}</Title>
                    </Group>
                    <Text fz="xl" fw={700} className="cifra">{formatEuros(a.saldoCent)}</Text>
                  </Group>
                  {a.objetivoCent && (
                    <>
                      <Progress mt="sm" size="md" radius="xs" color={color} value={Math.min((a.saldoCent / a.objetivoCent) * 100, 100)} aria-label={`Progreso de ${a.nombre}`} />
                      <Text size="sm" c="dimmed" mt={6}>
                        {falta > 0
                          ? `Faltan ${formatEuros(falta)} para llegar a ${formatEurosRedondos(a.objetivoCent)}`
                          : `Has llegado a tu objetivo de ${formatEurosRedondos(a.objetivoCent)}`}
                      </Text>
                    </>
                  )}
                  <Divider mt="md" color="var(--linea)" />
                  <ul className="lista suelta">
                    {movimientos.get(a.id)!.map((m) => (
                      <li key={m.id}><FilaMovimiento m={m} conFecha enApartado /></li>
                    ))}
                  </ul>
                </GridCol>
              );
            })}
          </Grid>
        </Stack>
      ))}
    </Stack>
  );
}
