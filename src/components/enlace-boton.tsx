"use client";

import { Button, type ButtonProps } from "@mantine/core";
import Link from "next/link";

export function EnlaceBoton(props: ButtonProps & { href: string; scroll?: boolean; children: React.ReactNode }) {
  return <Button component={Link} {...props} />;
}
