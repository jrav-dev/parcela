import { Stack, Text } from "@mantine/core";
import type { getGastosPorCategoria } from "@/lib/consultas";
import { formatEuros } from "@/lib/dinero";
import clases from "./categorias-mes.module.css";
import { IconoCategoria } from "./icono-categoria";

/** Gasto del mes por categoría, con una raya en la media de los meses anteriores. */
export function CategoriasMes({ categorias, mesesDeMedia }: Awaited<ReturnType<typeof getGastosPorCategoria>>) {
  if (!categorias.length) return <Text c="dimmed">Este mes no hay gastos apuntados.</Text>;
  const tope = Math.max(...categorias.flatMap((c) => [c.actualCent, c.mediaCent]));
  const ancho = (cent: number) => `${(cent / tope) * 100}%`;
  const conMedia = mesesDeMedia > 0;
  return (
    <>
      {conMedia && (
        <Text size="sm" c="dimmed" mb="lg">
          La raya es tu media {mesesDeMedia === 1 ? "del mes anterior" : `de los ${mesesDeMedia} meses anteriores`}. El tramo resaltado es lo que la supera.
        </Text>
      )}
      <Stack component="ul" className="lista" gap="lg">
        {categorias.map((c) => (
          <li key={c.nombre} className={clases.fila}>
            <IconoCategoria icono={c.icono} />
            <Text truncate>{c.nombre}</Text>
            <Text fw={600} className="cifra">{formatEuros(c.actualCent)}</Text>
            <div
              className={clases.pista}
              role="img"
              aria-label={conMedia ? `Media: ${formatEuros(c.mediaCent)}` : undefined}
              title={conMedia ? `Media: ${formatEuros(c.mediaCent)}` : undefined}
              aria-hidden={!conMedia}
            >
              <div className={clases.valor} style={{ width: ancho(c.actualCent) }}>
                {conMedia && c.actualCent > c.mediaCent && (
                  <div className={clases.exceso} style={{ width: `${(1 - c.mediaCent / c.actualCent) * 100}%` }} />
                )}
              </div>
              {conMedia && c.mediaCent > 0 && <div className={clases.media} style={{ left: `calc(${ancho(c.mediaCent)} - 1px)` }} />}
            </div>
          </li>
        ))}
      </Stack>
    </>
  );
}
