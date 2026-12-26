import { Card, Divider, Group, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { FilaMovimiento } from "@/components/fila-movimiento";
import { SelectorMes } from "@/components/selector-mes";
import { SinDatos } from "@/components/sin-datos";
import { db } from "@/db";
import { getMovimientos, getResumenMensual, type Movimiento } from "@/lib/consultas";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaLargo, elegirMes } from "@/lib/fechas";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Movimientos" };

const efecto = (m: Movimiento) => (m.tipo === "traspaso" ? 0 : m.tipo === "ingreso" ? m.importeCent : -m.importeCent);

export default async function Movimientos({ searchParams }: PageProps<"/movimientos">) {
  const { id } = await exigirUsuario();
  const [{ mes: pedido }, resumen] = await Promise.all([searchParams, getResumenMensual(db, id)]);
  const meses = resumen.map((r) => r.periodo);
  const periodo = elegirMes(pedido, meses);
  if (!periodo) return <SinDatos />;

  const movimientos = await getMovimientos(db, id, { periodo });
  const mes = resumen.find((r) => r.periodo === periodo)!;
  const dias = Map.groupBy(movimientos, (m) => m.fecha);

  return (
    <Stack gap="xl" maw={760} mx="auto">
      <div>
        <SelectorMes mes={periodo} meses={meses} ruta="/movimientos" orden={1} />
        <Text c="dimmed" mt="xs">
          {movimientos.length} movimientos. Entran {formatEuros(mes.ingresosCent + mes.extraCent)} y salen {formatEuros(mes.gastosCent)}.
        </Text>
      </div>
      {[...dias].map(([fecha, lista]) => {
        const neto = lista.reduce((s, m) => s + efecto(m), 0);
        return (
          <section key={fecha}>
            <Group justify="space-between" mb="xs">
              <Title order={2} fz="md">{diaLargo(fecha)}</Title>
              {neto !== 0 && <Text size="sm" c="dimmed" className="cifra">{formatConSigno(neto)}</Text>}
            </Group>
            <Card py={4}>
              <ul className="lista">
                {lista.map((m, i) => (
                  <li key={m.id}>
                    {i > 0 && <Divider color="var(--linea)" />}
                    <FilaMovimiento m={m} />
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        );
      })}
    </Stack>
  );
}
