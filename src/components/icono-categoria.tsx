"use client";

import {
  IconArmchair,
  IconArrowsExchange,
  IconBolt,
  IconBriefcase,
  IconBus,
  IconDots,
  IconHome,
  IconPercentage,
  IconPill,
  IconPlane,
  IconRepeat,
  IconShirt,
  IconShoppingCart,
  IconSparkles,
  IconTicket,
  IconToolsKitchen2,
  IconUsers,
  type Icon,
} from "@tabler/icons-react";

const ICONOS: Record<string, Icon> = {
  nomina: IconBriefcase,
  intereses: IconPercentage,
  extra: IconSparkles,
  casa: IconHome,
  luz: IconBolt,
  suscripcion: IconRepeat,
  transporte: IconBus,
  super: IconShoppingCart,
  restaurante: IconToolsKitchen2,
  ocio: IconTicket,
  ropa: IconShirt,
  salud: IconPill,
  viaje: IconPlane,
  hogar: IconArmchair,
  ajeno: IconUsers,
  traspaso: IconArrowsExchange,
  otros: IconDots,
};

export function IconoCategoria({ icono, size = 20 }: { icono: string | null; size?: number }) {
  const Icono = ICONOS[icono ?? "otros"] ?? IconDots;
  return <Icono size={size} stroke={1.6} color="var(--mantine-color-dimmed)" style={{ flexShrink: 0 }} aria-hidden />;
}
