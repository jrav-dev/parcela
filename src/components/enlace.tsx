"use client";

import { Anchor, type AnchorProps } from "@mantine/core";
import Link from "next/link";

/** Enlace interno con el estilo de Mantine, utilizable desde componentes de servidor. */
export function Enlace(props: AnchorProps & { href: string; children: React.ReactNode }) {
  return <Anchor component={Link} {...props} />;
}
