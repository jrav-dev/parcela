"use client";

import { AppShell, Avatar, Box, Button, Container, Group, Menu, Stack, Text, UnstyledButton, useComputedColorScheme, useMantineColorScheme } from "@mantine/core";
import { IconLayoutDashboard, IconBuildingBank, IconCalendarRepeat, IconDownload, IconList, IconLogout, IconMoon, IconPigMoney, IconPlus, IconSelector, IconSettings, IconSun } from "@tabler/icons-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { authCliente } from "@/lib/auth-cliente";
import clases from "./estructura.module.css";
import { Marca } from "./logo";

// En el móvil no caben todas abajo: las marcadas con `enMenu` están en el menú de la cuenta.
const SECCIONES = [
  { href: "/panel", nombre: "Panel", Icono: IconLayoutDashboard },
  { href: "/movimientos", nombre: "Movimientos", Icono: IconList },
  { href: "/repetidos", nombre: "Repetidos", Icono: IconCalendarRepeat, enMenu: true },
  { href: "/apartados", nombre: "Apartados", Icono: IconPigMoney },
  { href: "/cuentas", nombre: "Cuentas", Icono: IconBuildingBank },
  { href: "/ajustes", nombre: "Ajustes", Icono: IconSettings, enMenu: true },
];

type Props = { nombre: string; imagen: string | null; avisoDemo: string | null; children: React.ReactNode };

export function Estructura({ nombre, imagen, avisoDemo, children }: Props) {
  const ruta = usePathname();
  const actual = (href: string) =>
    ruta !== "/movimientos/nuevo" && (ruta === href || ruta.startsWith(`${href}/`)) ? ("page" as const) : undefined;

  return (
    <AppShell
      navbar={{ width: 232, breakpoint: "sm", collapsed: { mobile: true } }}
      footer={{ height: { base: "calc(64px + env(safe-area-inset-bottom))", sm: 0 } }}
      padding={0}
    >
      <AppShell.Navbar className={clases.barra} p="md">
        <Link href="/panel" aria-label="Parcela, ir al panel" className={clases.marca}>
          <Marca />
        </Link>
        <Button component={Link} href="/movimientos/nuevo" size="md" mb="lg" leftSection={<IconPlus size={18} aria-hidden />}>
          Apuntar
        </Button>
        <Stack component="nav" aria-label="Secciones" gap={4} flex={1}>
          {SECCIONES.map(({ href, nombre: seccion, Icono }) => (
            <Link key={href} href={href} className={clases.enlace} aria-current={actual(href)}>
              <Icono size={20} stroke={1.7} aria-hidden />
              {seccion}
            </Link>
          ))}
        </Stack>
        {avisoDemo && (
          <Text size="sm" c="dimmed" px={12} pb="md">
            {avisoDemo}
          </Text>
        )}
        <Cuenta nombre={nombre} imagen={imagen} completa />
      </AppShell.Navbar>

      <AppShell.Main>
        <Container size="lg" px={{ base: "md", sm: 32 }} pt={{ base: "sm", sm: 36 }} pb={64}>
          <Box hiddenFrom="sm" mb="lg">
            <Group justify="space-between" wrap="nowrap">
              <Link href="/panel" aria-label="Parcela, ir al panel" style={{ color: "inherit", textDecoration: "none" }}>
                <Marca size={24} />
              </Link>
              <Cuenta nombre={nombre} imagen={imagen} />
            </Group>
            {avisoDemo && <Text size="xs" c="dimmed" mt={4}>{avisoDemo}</Text>}
          </Box>
          {children}
        </Container>
      </AppShell.Main>

      <AppShell.Footer component="nav" aria-label="Secciones" hiddenFrom="sm" className={clases.pestanas}>
        {SECCIONES.filter((x) => !x.enMenu).map(({ href, nombre: seccion, Icono }) => (
          <Link key={href} href={href} className={clases.pestana} aria-current={actual(href)}>
            <Icono size={22} stroke={1.7} aria-hidden />
            {seccion}
          </Link>
        ))}
        <Link href="/movimientos/nuevo" className={clases.apuntar}>
          <IconPlus size={24} aria-hidden />
          Apuntar
        </Link>
      </AppShell.Footer>
    </AppShell>
  );
}

function Cuenta({ nombre, imagen, completa }: { nombre: string; imagen: string | null; completa?: boolean }) {
  const router = useRouter();
  const { setColorScheme } = useMantineColorScheme();
  const oscuro = useComputedColorScheme("light", { getInitialValueInEffect: true }) === "dark";
  const [saliendo, setSaliendo] = useState(false);

  async function salir() {
    setSaliendo(true);
    await authCliente.signOut().catch(() => null);
    router.replace("/");
    router.refresh();
  }

  return (
    <Menu position={completa ? "top-start" : "bottom-end"} width={208}>
      <Menu.Target>
        <UnstyledButton mih={44} px={completa ? 12 : 0} aria-label={`Cuenta de ${nombre}`}>
          <Group gap="sm" wrap="nowrap">
            <Avatar src={imagen} name={nombre} color="petroleo" size={32} />
            {completa && (
              <>
                <Text size="sm" truncate flex={1}>{nombre}</Text>
                <IconSelector size={16} aria-hidden />
              </>
            )}
          </Group>
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        {!completa && SECCIONES.filter((x) => x.enMenu).map(({ href, nombre: seccion, Icono }) => (
          <Menu.Item key={href} component={Link} href={href} leftSection={<Icono size={16} />}>{seccion}</Menu.Item>
        ))}
        <Menu.Item
          leftSection={oscuro ? <IconSun size={16} /> : <IconMoon size={16} />}
          onClick={() => setColorScheme(oscuro ? "light" : "dark")}
        >
          {oscuro ? "Modo claro" : "Modo oscuro"}
        </Menu.Item>
        <Menu.Item component="a" href="/exportar" download leftSection={<IconDownload size={16} />}>
          Descargar mis datos
        </Menu.Item>
        <Menu.Item leftSection={<IconLogout size={16} />} onClick={salir} disabled={saliendo}>
          Salir
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
