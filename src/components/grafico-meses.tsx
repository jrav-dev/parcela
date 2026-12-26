"use client";

import { BarChart } from "@mantine/charts";
import { formatEuros, formatEurosRedondos } from "@/lib/dinero";
import { mesCorto } from "@/lib/fechas";

export function GraficoMeses({ datos }: { datos: { periodo: string; ingresosCent: number; gastosCent: number }[] }) {
  return (
    <BarChart
      h={280}
      data={datos.map((d) => ({ mes: mesCorto(d.periodo), ingresosCent: d.ingresosCent, gastosCent: d.gastosCent }))}
      dataKey="mes"
      series={[
        { name: "ingresosCent", label: "Ingresos", color: "petroleo.7" },
        { name: "gastosCent", label: "Gastos", color: "teja.5" },
      ]}
      valueFormatter={formatEuros}
      yAxisProps={{ width: 64, tickFormatter: formatEurosRedondos }}
      withLegend
      legendProps={{ verticalAlign: "top", height: 40 }}
      tickLine="none"
      gridAxis="x"
      maxBarWidth={18}
      barProps={{ radius: [3, 3, 0, 0] }}
    />
  );
}
