import { mesCorto } from "@/lib/fechas";

type Props = { x?: number | string; y?: number | string; index?: number; payload?: { value: string }; sinAnio?: boolean };

/** Nombre del mes bajo un gráfico. En el primero y en cada enero, debajo, su año. */
function MarcaMes({ x, y, index, payload, sinAnio }: Props) {
  const periodo = payload?.value;
  if (!periodo) return <g />;
  const conAnio = !sinAnio && (index === 0 || periodo.endsWith("-01"));
  return (
    <text x={x} y={Number(y) + 12} textAnchor="middle" fontSize={11.5} fill="var(--mantine-color-dimmed)">
      {/* Tres letras, también septiembre: en el móvil no cabe más. */}
      {mesCorto(periodo).slice(0, 3)}
      {conAnio && <tspan x={x} dy={16} fontWeight={600} fill="var(--mantine-color-text)">{periodo.slice(0, 4)}</tspan>}
    </text>
  );
}

/** Eje de meses para los gráficos que pueden cruzar de un año a otro. */
export const ejeDeMeses = { tick: <MarcaMes />, height: 40, interval: 0 };

/** El mismo eje, dentro de un solo año. */
export const ejeDeUnAnio = { tick: <MarcaMes sinAnio />, interval: 0 };
