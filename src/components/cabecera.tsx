"use client";

import { ActionIcon, Avatar, Container, Group, Menu, Text, UnstyledButton, useComputedColorScheme, useMantineColorScheme } from "@mantine/core";
import { IconChevronDown, IconLogout, IconMoon, IconSun } from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authCliente } from "@/lib/auth-cliente";

export function Cabecera({ nombre, imagen }: { nombre: string; imagen: string | null }) {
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
    <Container component="header" size="xl" py="md">
      <Group justify="space-between">
        <Text component={Link} href="/panel" fw={700} fz="lg" c="inherit" td="none">
          Finanzas
        </Text>
        <Group gap="xs">
          <ActionIcon
            variant="subtle"
            color="gray"
            size="xl"
            onClick={() => setColorScheme(oscuro ? "light" : "dark")}
            aria-label={oscuro ? "Usar modo claro" : "Usar modo oscuro"}
          >
            {oscuro ? <IconSun size={20} /> : <IconMoon size={20} />}
          </ActionIcon>
          <Menu position="bottom-end" width={200}>
            <Menu.Target>
              <UnstyledButton mih={44} aria-label={`Cuenta de ${nombre}`}>
                <Group gap="xs">
                  <Avatar src={imagen} name={nombre} color="petroleo" size={32} />
                  <Text size="sm" visibleFrom="sm">{nombre}</Text>
                  <IconChevronDown size={16} aria-hidden />
                </Group>
              </UnstyledButton>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconLogout size={16} />} onClick={salir} disabled={saliendo}>
                Salir
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>
    </Container>
  );
}
