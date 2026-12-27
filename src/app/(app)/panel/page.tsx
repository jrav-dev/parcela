import { Card, Divider, Grid, GridCol, Group, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { Banda } from "@/components/banda";
import { CategoriasMes } from "@/components/categorias-mes";
import { Enlace } from "@/components/enlace";
import { FilaMovimiento } from "@/components/fila-movimiento";
import { FaltaEsteMes } from "@/components/falta-este-mes";
import { GraficoMeses } from "@/components/grafico-meses";
import { SelectorMes } from "@/components/selector-mes";
import { SinDatos } from "@/components/sin-datos";
import { db } from "@/db";
import { getApartados, getGastosPorCategoria, getMovimientos, getResumenMensual, getSaldos } from "@/lib/consultas";
import { compararMes, getDias } from "@/lib/ahorro";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { elegirMes, hoy, mesNombre } from "@/lib/fechas";
import { getRepetidos, ponerAlDia } from "@/lib/repetidos";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Panel" };

export default async function Panel({ searchParams }: PageProps<"/panel">) {
  const { id } = await exigirUsuario();
  // Lo automático que haya llegado hoy, antes de sumar nada.
  await ponerAlDia(db, id);
  const [{ mes: pedido }, saldos, resumen, conApartados, repetidos, dias] = await Promise.all([
    searchParams,
    getSaldos(db, id),
    getResumenMensual(db, id),
    getApartados(db, id),
    getRepetidos(db, id),
    getDias(db, id, null),
  ]);
  const meses = resumen.map((r) => r.periodo);
  const periodo = elegirMes(pedido, meses);
  if (!periodo) return <SinDatos hayCuentas={saldos.length > 0} />;

  const mes = resumen.find((r) => r.periodo === periodo)!;
  const [gastos, ultimos] = await Promise.all([
    getGastosPorCategoria(db, id, periodo),
    getMovimientos(db, id, { periodo, limite: 6 }),
  ]);
  const { estado, previo } = compararMes(dias, periodo, hoy(), false);
  const total = saldos.reduce((s, c) => s + c.saldoCent, 0);
  const cuentas = saldos.filter((c) => c.saldoCent !== 0).map((c) => {
    const reparto = conApartados.find((a) => a.cuenta.id === c.id);
    return { ...c, apartados: reparto?.apartados ?? [], libreCent: reparto?.libreCent ?? c.saldoCent };
  });

  return (
    <Stack gap={56}>
      <section>
        <Title order={1} fz="md" fw={500} c="dimmed">Tienes en total</Title>
        <Text fz={{ base: 44, sm: 68 }} fw={700} lh={1.1} mb="xl" className="cifra" style={{ letterSpacing: "-0.035em" }}>
          {formatEuros(total)}
        </Text>
        <Banda cuentas={cuentas} leyenda="enlaces" />
      </section>

      <FaltaEsteMes repetidos={repetidos} hoy={hoy()} />

      <section>
        <SelectorMes mes={periodo} meses={meses} ruta="/panel" orden={2} />
        <Text fz="lg" mt="xs" mb="xl" maw={640}>
          Han entrado <Cifra>{formatEuros(mes.ingresosCent)}</Cifra> y has gastado <Cifra>{formatEuros(mes.gastosCent)}</Cifra>.{" "}
          {mes.ahorroCent >= 0 ? (
            <>Has ahorrado <Cifra color="var(--texto-positivo)">{formatEuros(mes.ahorroCent)}</Cifra>.</>
          ) : (
            <>Has gastado <Cifra color="red">{formatEuros(-mes.ahorroCent)}</Cifra> más de lo que ha entrado.</>
          )}
          {mes.extraCent > 0 && <> Aparte, <Cifra>{formatConSigno(mes.extraCent)}</Cifra> extraordinarios.</>}
          {estado === "en curso" && previo?.dia && (
            <> El {previo.dia} de {mesNombre(previo.periodo)} llevabas <Cifra>{formatConSigno(previo.entonces.quedaCent)}</Cifra>.</>
          )}
        </Text>
        <Grid gap={{ base: 40, md: 56 }}>
          <GridCol span={{ base: 12, md: 6 }}>
            <Title order={3} fz="lg" mb="xs">En qué se ha ido</Title>
            <CategoriasMes {...gastos} />
          </GridCol>
          <GridCol span={{ base: 12, md: 6 }}>
            <Group justify="space-between" mb="xs">
              <Title order={3} fz="lg">Últimos movimientos</Title>
              <Enlace href={`/movimientos?mes=${periodo}`} size="sm">Ver todos</Enlace>
            </Group>
            <Card p={0}>
              <ul className="lista">
                {ultimos.map((m, i) => (
                  <li key={m.id}>
                    {i > 0 && <Divider color="var(--linea)" />}
                    <FilaMovimiento m={m} conFecha />
                  </li>
                ))}
              </ul>
            </Card>
          </GridCol>
        </Grid>
      </section>

      <section>
        <Group justify="space-between">
          <Title order={2} fz={{ base: 24, sm: 28 }}>Mes a mes</Title>
          <Enlace href="/cuentas/todas" size="sm">Ver el ahorro por cuenta</Enlace>
        </Group>
        <Text c="dimmed" mt={4} mb="lg">El hueco entre las barras y la línea es lo que ahorras.</Text>
        <GraficoMeses datos={resumen.slice(-12)} />
      </section>
    </Stack>
  );
}

function Cifra({ children, color }: { children: string; color?: string }) {
  return <Text span inherit fw={700} className="cifra" c={color}>{children}</Text>;
}
