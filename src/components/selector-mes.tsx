"use client";

import { ActionIcon, Group, Title } from "@mantine/core";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { mesLargo } from "@/lib/fechas";

/** Título del mes con flechas a los meses vecinos que tengan datos. */
export function SelectorMes({ mes, meses, ruta, orden }: { mes: string; meses: string[]; ruta: string; orden: 1 | 2 }) {
  const sp = useSearchParams();
  const i = meses.indexOf(mes);
  // Cambiar de mes conserva los filtros que haya puestos.
  const enlace = (destino: string) => {
    const p = new URLSearchParams(sp);
    p.set("mes", destino);
    return `${ruta}?${p}`;
  };
  const flecha = (destino: string | undefined, nombre: string, icono: React.ReactNode) =>
    destino ? (
      <ActionIcon
        component={Link}
        href={enlace(destino)}
        scroll={false}
        variant="default"
        size={44}
        aria-label={`${nombre}: ${mesLargo(destino)}`}
      >
        {icono}
      </ActionIcon>
    ) : (
      <ActionIcon variant="default" size={44} disabled aria-label={`${nombre}: no hay datos`}>
        {icono}
      </ActionIcon>
    );
  return (
    <Group justify="space-between" wrap="nowrap">
      <Title order={orden} fz={{ base: 24, sm: orden === 1 ? 34 : 28 }}>{mesLargo(mes)}</Title>
      <Group gap={6} wrap="nowrap">
        {flecha(meses[i - 1], "Mes anterior", <IconChevronLeft size={20} aria-hidden />)}
        {flecha(meses[i + 1], "Mes siguiente", <IconChevronRight size={20} aria-hidden />)}
      </Group>
    </Group>
  );
}
