"use client";

import { BarChart, LineChart } from "@mantine/charts";
import { Box, Group, Paper, SegmentedControl, Text, Title } from "@mantine/core";
import { useState } from "react";
import type { Comparacion } from "@/lib/ahorro";
import { topeDeBarras } from "@/lib/barras";
import { formatConSigno, formatEurosRedondos } from "@/lib/dinero";
import { mesLargo } from "@/lib/fechas";
import { ejeDeMeses } from "./marca-mes";

/** Eje en euros que siempre incluye el 0: sin él, las barras no se podrían comparar. */
const eje = (valores: (number | null)[]) => ({
  width: 64,
  tickFormatter: formatEurosRedondos,
  domain: [
    valores.some((v) => v !== null && v < 0) ? ("auto" as const) : 0,
    valores.some((v) => v !== null && v > 0) ? ("auto" as const) : 0,
  ] as ["auto" | 0, "auto" | 0],
});

/** Lo que va quedando día a día, con el mes anterior de fondo. */
export function GraficoDias({ linea, actual, previo }: { linea: Comparacion["linea"]; actual: string; previo: string | null }) {
  return (
    <Box role="img" aria-label={`Lo que queda día a día en ${actual}${previo ? `, comparado con ${previo}` : ""}`}>
      <LineChart
        h={260}
        data={linea}
        dataKey="dia"
        series={[
          ...(previo ? [{ name: "previoCent", label: previo, color: "var(--barra-2)", strokeDasharray: "3 4" }] : []),
          { name: "actualCent", label: actual, color: "var(--linea-actual)" },
        ]}
        curveType="stepAfter"
        withDots={false}
        connectNulls={false}
        strokeWidth={2.5}
        valueFormatter={formatConSigno}
        yAxisProps={eje(linea.flatMap((d) => [d.actualCent, d.previoCent]))}
        xAxisProps={{ interval: "preserveStartEnd", minTickGap: 24 }}
        tooltipProps={{ labelFormatter: (dia) => `Día ${dia}` }}
        withLegend={previo !== null}
        legendProps={{ verticalAlign: "bottom", height: 32, itemSorter: null }}
        referenceLines={[{ y: 0, color: "var(--barra-3)" }]}
        tickLine="none"
        gridAxis="x"
      />
    </Box>
  );
}

type Mes = { periodo: string; quedaCent: number; traspasosCent: number };

/** Lo que quedó cada mes. En una cuenta se puede ver también sin contar los traspasos. */
export function GraficoAhorro({ meses, conTraspasos, titulo }: { meses: Mes[]; conTraspasos: boolean; titulo: string }) {
  const [vista, setVista] = useState("queda");
  const antes = conTraspasos && vista === "antes";
  const reales = meses.map((m) => m.quedaCent - (antes ? m.traspasosCent : 0));
  const tope = topeDeBarras(reales);
  const datos = meses.map((m, i) => ({
    periodo: m.periodo,
    real: reales[i],
    barra: tope === null ? reales[i] : Math.max(-tope, Math.min(tope, reales[i])),
  }));

  return (
    <section>
      <Group justify="space-between" mb="md">
        <Title order={2} fz="lg">{titulo}</Title>
        {conTraspasos && (
          <SegmentedControl
            aria-label="Qué se enseña"
            value={vista}
            onChange={setVista}
            data={[{ value: "queda", label: "Lo que quedó" }, { value: "antes", label: "Antes de traspasos" }]}
          />
        )}
      </Group>
      <Box role="img" aria-label={datos.map((d) => `${mesLargo(d.periodo)}: ${formatConSigno(d.real)}`).join("; ")}>
        <BarChart
          h={260}
          data={datos}
          dataKey="periodo"
          xAxisProps={ejeDeMeses}
          series={[{ name: "barra", color: "var(--linea-actual)" }]}
          getBarColor={(valor) => (valor < 0 ? "var(--barra-negativa)" : "var(--linea-actual)")}
          maxBarWidth={32}
          barChartProps={{ margin: { top: 20 } }}
          barProps={{
            label: ({ x, y, width, height, index }: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; index?: number }) => {
              const d = datos[index ?? -1];
              if (!d || d.real === d.barra) return <g />;
              // Recharts da un alto negativo a las barras bajo cero.
              const arriba = Math.min(Number(y), Number(y) + Number(height));
              const abajo = Math.max(Number(y), Number(y) + Number(height));
              return (
                <text x={Number(x) + Number(width) / 2} y={d.real > 0 ? arriba - 6 : abajo + 14} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--mantine-color-text)">
                  {formatEurosRedondos(d.real)}
                </text>
              );
            },
          }}
          yAxisProps={eje(reales)}
          referenceLines={[{ y: 0, color: "var(--barra-3)" }]}
          tooltipProps={{
            content: ({ active, payload }) => {
              const d = active ? (payload?.[0]?.payload as (typeof datos)[number] | undefined) : undefined;
              return d ? (
                <Paper withBorder shadow="sm" px="sm" py="xs">
                  <Text size="sm" c="dimmed">{mesLargo(d.periodo)}</Text>
                  <Text fw={600} className="cifra">{formatConSigno(d.real)}</Text>
                </Paper>
              ) : null;
            },
          }}
          tickLine="none"
          gridAxis="x"
        />
      </Box>
      {tope !== null && <Text size="sm" c="dimmed" mt="xs">La barra que lleva su importe escrito está recortada para que se distingan las demás.</Text>}
    </section>
  );
}
