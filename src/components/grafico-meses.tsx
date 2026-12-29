"use client";

import { CompositeChart } from "@mantine/charts";
import { formatEuros, formatEurosRedondos } from "@/lib/dinero";
import { mesLargo } from "@/lib/fechas";
import { ejeDeMeses } from "./marca-mes";

type Mes = { periodo: string; ingresosCent: number; fijosCent: number; variablesCent: number; ajenosCent: number };

/** Gastos apilados bajo la línea de ingresos: el hueco entre ambos es lo ahorrado. */
export function GraficoMeses({ datos }: { datos: Mes[] }) {
  return (
    <CompositeChart
      h={300}
      data={datos}
      dataKey="periodo"
      xAxisProps={ejeDeMeses}
      tooltipProps={{ labelFormatter: (periodo) => mesLargo(String(periodo)) }}
      series={[
        { name: "fijosCent", label: "Gastos fijos", color: "var(--barra-1)", type: "bar" },
        { name: "variablesCent", label: "Variables", color: "var(--barra-2)", type: "bar" },
        { name: "ajenosCent", label: "Ajenos", color: "var(--barra-3)", type: "bar" },
        { name: "ingresosCent", label: "Ingresos", color: "var(--marca)", type: "line" },
      ]}
      valueFormatter={formatEuros}
      yAxisProps={{ width: 64, tickFormatter: formatEurosRedondos }}
      withLegend
      legendProps={{ verticalAlign: "bottom", height: 32, itemSorter: null }}
      tickLine="none"
      gridAxis="x"
      curveType="linear"
      withDots={false}
      maxBarWidth={36}
      barProps={{ stackId: "gastos" }}
    />
  );
}
