"use client";

import { BarChart } from "@mantine/charts";
import { Box } from "@mantine/core";
import type { ResumenAnio } from "@/lib/anio";
import { formatConSigno, formatEurosRedondos } from "@/lib/dinero";
import { mesNombre } from "@/lib/fechas";
import { ejeDeUnAnio } from "./marca-mes";

/** Lo ahorrado cada mes, junto al mismo mes del año anterior si lo hay. */
export function GraficoAnio({ anio, meses }: { anio: number; meses: ResumenAnio["meses"] }) {
  const conPrevio = meses.some((m) => m.previoCent !== null);
  const descripcion = meses
    .filter((m) => m.actualCent !== null)
    .map((m) => `${mesNombre(m.periodo)}: ${formatConSigno(m.actualCent!)}${m.previoCent === null ? "" : `, y ${formatConSigno(m.previoCent)} en ${anio - 1}`}`);
  return (
    <Box role="img" aria-label={descripcion.join("; ")}>
      <BarChart
        h={280}
        data={meses}
        dataKey="periodo"
        xAxisProps={ejeDeUnAnio}
        tooltipProps={{ labelFormatter: (periodo) => mesNombre(String(periodo)) }}
        series={[
          ...(conPrevio ? [{ name: "previoCent", label: String(anio - 1), color: "var(--barra-3)" }] : []),
          { name: "actualCent", label: String(anio), color: "var(--linea-actual)" },
        ]}
        valueFormatter={formatConSigno}
        maxBarWidth={28}
        yAxisProps={{ width: 64, tickFormatter: formatEurosRedondos }}
        withLegend={conPrevio}
        legendProps={{ verticalAlign: "bottom", height: 32, itemSorter: null }}
        referenceLines={[{ y: 0, color: "var(--barra-3)" }]}
        tickLine="none"
        gridAxis="x"
      />
    </Box>
  );
}
