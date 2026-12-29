"use client";

import { ActionIcon, Divider, Group, Popover, Text, Title, UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { mesCorto, mesLargo } from "@/lib/fechas";
import { Enlace } from "./enlace";
import clases from "./selector-mes.module.css";

function Flecha({ href, nombre, destino, siguiente }: { href: string | null; nombre: string; destino?: string; siguiente?: boolean }) {
  const icono = siguiente ? <IconChevronRight size={20} aria-hidden /> : <IconChevronLeft size={20} aria-hidden />;
  return href ? (
    <ActionIcon component={Link} href={href} scroll={false} variant="default" size={44} aria-label={`${nombre}: ${destino}`}>
      {icono}
    </ActionIcon>
  ) : (
    <ActionIcon variant="default" size={44} disabled aria-label={`${nombre}: no hay datos`}>
      {icono}
    </ActionIcon>
  );
}

const tamano = (orden: 1 | 2) => ({ base: 24, sm: orden === 1 ? 34 : 28 });

/** El mes, con flechas a los vecinos. Al pulsar su nombre se elige cualquier otro. */
export function SelectorMes({ mes, meses, ruta, orden }: { mes: string; meses: string[]; ruta: string; orden: 1 | 2 }) {
  const sp = useSearchParams();
  const [abierto, setAbierto] = useState(false);
  const [anio, setAnio] = useState(Number(mes.slice(0, 4)));
  const i = meses.indexOf(mes);
  const primero = Number(meses[0].slice(0, 4));
  const ultimo = Number(meses.at(-1)!.slice(0, 4));

  // Cambiar de mes conserva los filtros que haya puestos.
  const enlace = (destino: string) => {
    const p = new URLSearchParams(sp);
    p.set("mes", destino);
    p.delete("tandas");
    return `${ruta}?${p}`;
  };
  function abrir(si: boolean) {
    setAnio(Number(mes.slice(0, 4)));
    setAbierto(si);
  }

  return (
    <Group justify="space-between" wrap="nowrap">
      <Popover opened={abierto} onChange={abrir} position="bottom-start" shadow="md" width={288} trapFocus returnFocus>
        <Title order={orden} fz={tamano(orden)}>
          <Popover.Target>
            <UnstyledButton className={clases.titulo} onClick={() => abrir(!abierto)}>
              {mesLargo(mes)}
              <IconChevronDown size={20} aria-label="Elegir otro mes" />
            </UnstyledButton>
          </Popover.Target>
        </Title>
        <Popover.Dropdown>
          <Group justify="space-between" mb="xs">
            <ActionIcon variant="subtle" color="gray" size={44} aria-label="Año anterior" disabled={anio <= primero} onClick={() => setAnio(anio - 1)}>
              <IconChevronLeft size={20} />
            </ActionIcon>
            <Text fw={600} aria-live="polite">{anio}</Text>
            <ActionIcon variant="subtle" color="gray" size={44} aria-label="Año siguiente" disabled={anio >= ultimo} onClick={() => setAnio(anio + 1)}>
              <IconChevronRight size={20} />
            </ActionIcon>
          </Group>
          <div className={clases.meses}>
            {Array.from({ length: 12 }, (_, k) => `${anio}-${String(k + 1).padStart(2, "0")}`).map((m) =>
              meses.includes(m) ? (
                <Link
                  key={m}
                  href={enlace(m)}
                  scroll={false}
                  className={clases.mes}
                  aria-label={mesLargo(m)}
                  aria-current={m === mes ? "true" : undefined}
                  onClick={() => setAbierto(false)}
                >
                  {mesCorto(m)}
                </Link>
              ) : (
                <span key={m} className={clases.mes}>{mesCorto(m)}</span>
              ),
            )}
          </div>
          <Divider my="sm" color="var(--linea)" />
          <Enlace href={`/anios/${anio}`} display="block" py={6} ta="center">Resumen de {anio}</Enlace>
        </Popover.Dropdown>
      </Popover>
      <Group gap={6} wrap="nowrap">
        <Flecha href={i > 0 ? enlace(meses[i - 1]) : null} nombre="Mes anterior" destino={i > 0 ? mesLargo(meses[i - 1]) : undefined} />
        <Flecha href={i < meses.length - 1 ? enlace(meses[i + 1]) : null} nombre="Mes siguiente" destino={i < meses.length - 1 ? mesLargo(meses[i + 1]) : undefined} siguiente />
      </Group>
    </Group>
  );
}

/** El año, con flechas a los vecinos: en su propia página o como filtro de los movimientos. */
export function SelectorAnio({ anio, anios, en }: { anio: number; anios: number[]; en: "/anios" | "/movimientos" }) {
  const sp = useSearchParams();
  const enlace = (a: number) => {
    if (!anios.includes(a)) return null;
    if (en === "/anios") return `/anios/${a}`;
    const p = new URLSearchParams(sp);
    p.set("anio", String(a));
    p.delete("mes");
    p.delete("tandas");
    return `/movimientos?${p}`;
  };
  return (
    <Group justify="space-between" wrap="nowrap" mih={44}>
      <Title order={1} fz={tamano(1)}>{anio}</Title>
      {anios.length > 1 && (
        <Group gap={6} wrap="nowrap">
          <Flecha href={enlace(anio - 1)} nombre="Año anterior" destino={String(anio - 1)} />
          <Flecha href={enlace(anio + 1)} nombre="Año siguiente" destino={String(anio + 1)} siguiente />
        </Group>
      )}
    </Group>
  );
}
