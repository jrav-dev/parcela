import { Group, Text } from "@mantine/core";
import Link from "next/link";
import type { Movimiento } from "@/lib/consultas";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaCorto, mesLargo } from "@/lib/fechas";
import { IconoCategoria } from "./icono-categoria";

type Props = { m: Movimiento; conFecha?: boolean; enApartado?: boolean };

export function FilaMovimiento(props: Props) {
  return (
    <Link href={`/movimientos/${props.m.id}`} className="fila">
      <ContenidoFila {...props} />
    </Link>
  );
}

/** `enApartado` muestra el efecto en el apartado, donde un traspaso sí suma o resta. */
export function ContenidoFila({ m, conFecha, enApartado, antes }: Props & { antes?: React.ReactNode }) {
  const traspaso = m.tipo === "traspaso";
  const categoria = m.tipo === "gasto_ajeno" ? "Gasto ajeno" : m.categoria;
  const titulo = m.descripcion ?? (traspaso ? "Traspaso" : categoria ?? "Sin categoría");
  const detalle = [
    conFecha && diaCorto(m.fecha),
    traspaso ? `de ${m.cuenta} a ${m.destino}` : m.descripcion && categoria,
    !traspaso && m.cuenta,
    m.periodo !== m.fecha.slice(0, 7) && `cuenta en ${mesLargo(m.periodo).toLowerCase()}`,
  ].filter(Boolean).join(", ");
  const suma = enApartado ? m.entraEnApartado : m.tipo === "ingreso";
  const neutro = traspaso && !enApartado;
  return (
    <Group wrap="nowrap" gap="md" mih={40}>
      {antes}
      <IconoCategoria icono={traspaso ? "traspaso" : m.tipo === "gasto_ajeno" ? "ajeno" : m.icono} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <Text truncate>{titulo}</Text>
        <Text size="sm" c="dimmed" truncate>{detalle[0]?.toUpperCase() + detalle.slice(1)}</Text>
      </div>
      <Text fw={600} className="cifra" c={neutro ? "dimmed" : suma ? "var(--texto-positivo)" : undefined}>
        {neutro ? formatEuros(m.importeCent) : formatConSigno(suma ? m.importeCent : -m.importeCent)}
      </Text>
    </Group>
  );
}
