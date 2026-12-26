import { Card, Divider, Grid, GridCol, Group, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { GraficoMeses } from "@/components/grafico-meses";
import { Reparto } from "@/components/reparto";
import { db } from "@/db";
import { getApartados, getResumenMensual, getSaldos, getUltimosMovimientos } from "@/lib/consultas";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaCorto, mesLargo } from "@/lib/fechas";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Panel" };

export default async function Panel() {
  const { id } = await exigirUsuario();
  const [saldos, resumen, conApartados, ultimos] = await Promise.all([
    getSaldos(db, id),
    getResumenMensual(db, id),
    getApartados(db, id),
    getUltimosMovimientos(db, id),
  ]);
  const total = saldos.reduce((s, c) => s + c.saldoCent, 0);
  const mes = resumen.at(-1);

  if (!saldos.length || !mes) {
    return (
      <Stack gap="xs" py="xl">
        <Title order={1}>Todavía no hay nada apuntado</Title>
        <Text c="dimmed">Cuando tengas cuentas y movimientos, aquí verás cómo va el mes.</Text>
      </Stack>
    );
  }

  return (
    <Stack gap="xl">
      <Group justify="space-between" align="flex-end" gap="xl">
        <div>
          <Title order={1} fz="md" fw={500} c="dimmed">Tienes en total</Title>
          <Text fz={{ base: 40, sm: 56 }} fw={700} lh={1.1} className="cifra" style={{ letterSpacing: "-0.03em" }}>
            {formatEuros(total)}
          </Text>
        </div>
        <div>
          <Text fw={600} mb="xs">{mesLargo(mes.periodo)}</Text>
          <SimpleGrid cols={3} spacing={{ base: "md", sm: "xl" }}>
            <Dato titulo="Ingresos" valor={formatEuros(mes.ingresosCent)} />
            <Dato titulo="Gastos" valor={formatEuros(mes.gastosCent)} />
            <Dato titulo="Ahorro" valor={formatConSigno(mes.ahorroCent)} positivo={mes.ahorroCent > 0} />
          </SimpleGrid>
        </div>
      </Group>

      <Grid gap="lg">
        <GridCol span={{ base: 12, md: 8 }}>
          <Card h="100%">
            <Title order={2} fz="lg" mb="md">Mes a mes</Title>
            <GraficoMeses datos={resumen} />
            <Text size="sm" c="dimmed" mt="md">
              No incluye los traspasos entre tus cuentas ni los ingresos extraordinarios.
            </Text>
          </Card>
        </GridCol>
        <GridCol span={{ base: 12, md: 4 }}>
          <Card h="100%">
            <Title order={2} fz="lg" mb="md">Cuentas</Title>
            <Stack gap="sm">
              {saldos.map((c) => (
                <Group key={c.id} justify="space-between" wrap="nowrap">
                  <Text truncate>{c.nombre}</Text>
                  <Text fw={600} className="cifra">{formatEuros(c.saldoCent)}</Text>
                </Group>
              ))}
            </Stack>
            {conApartados.map(({ cuenta, apartados, libreCent }) => (
              <div key={cuenta.id}>
                <Divider my="lg" />
                <Title order={3} fz="md" mb="md">Reparto de {cuenta.nombre}</Title>
                <Reparto partes={apartados} libreCent={libreCent} />
              </div>
            ))}
          </Card>
        </GridCol>
      </Grid>

      <Card>
        <Title order={2} fz="lg" mb="xs">Últimos movimientos</Title>
        <Stack gap={0} component="ul" p={0} m={0} style={{ listStyle: "none" }}>
          {ultimos.map((m, i) => {
            const traspaso = m.tipo === "traspaso";
            const titulo = m.descripcion ?? (traspaso ? "Traspaso" : m.categoria ?? "Sin categoría");
            const detalle = traspaso
              ? `De ${m.cuenta} a ${m.destino}`
              : [m.descripcion && m.categoria, m.cuenta].filter(Boolean).join(", ");
            return (
              <li key={m.id}>
                {i > 0 && <Divider />}
                <Group wrap="nowrap" py="sm" gap="md">
                  <Text size="sm" c="dimmed" w={56} className="cifra">{diaCorto(m.fecha)}</Text>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text truncate>{titulo}</Text>
                    <Text size="sm" c="dimmed" truncate>{detalle}</Text>
                  </div>
                  <Text
                    fw={600}
                    className="cifra"
                    c={traspaso ? "dimmed" : m.tipo === "ingreso" ? "var(--texto-positivo)" : undefined}
                  >
                    {traspaso ? formatEuros(m.importeCent) : formatConSigno(m.tipo === "ingreso" ? m.importeCent : -m.importeCent)}
                  </Text>
                </Group>
              </li>
            );
          })}
        </Stack>
      </Card>
    </Stack>
  );
}

function Dato({ titulo, valor, positivo }: { titulo: string; valor: string; positivo?: boolean }) {
  return (
    <div>
      <Text size="sm" c="dimmed">{titulo}</Text>
      <Text fw={600} fz={{ base: "md", sm: "xl" }} className="cifra" c={positivo ? "var(--texto-positivo)" : undefined}>
        {valor}
      </Text>
    </div>
  );
}
