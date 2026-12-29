"use client";

import { Button, Group, Text } from "@mantine/core";
import { IconBrandGithub } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authCliente } from "@/lib/auth-cliente";

function mensajeDemo(estado: number, codigo?: string) {
  if (codigo === "DEMOS_LLENAS") return "Ahora mismo hay demasiadas demos abiertas. Prueba dentro de un rato.";
  if (estado === 429) return "Has abierto muchas demos seguidas. Espera un rato y vuelve a probar.";
  return "No se ha podido abrir la demo. Inténtalo otra vez.";
}

export function Entrar({ conGitHub, rechazado }: { conGitHub: boolean; rechazado: boolean }) {
  const router = useRouter();
  const [cargando, setCargando] = useState<"demo" | "github" | null>(null);
  const [error, setError] = useState<string | null>(
    rechazado ? "No se ha podido entrar con GitHub. Las cuentas son por invitación, pero la demo está abierta a todos." : null,
  );

  async function demo() {
    setCargando("demo");
    setError(null);
    let r = await authCliente.signIn.anonymous().catch(() => null);
    // La sesión de una demo caducada impide abrir otra: se cierra y se vuelve a pedir.
    if (r?.error?.code === "ANONYMOUS_USERS_CANNOT_SIGN_IN_AGAIN_ANONYMOUSLY") {
      await authCliente.signOut().catch(() => null);
      r = await authCliente.signIn.anonymous().catch(() => null);
    }
    if (!r || r.error) {
      setError(mensajeDemo(r?.error?.status ?? 0, r?.error?.code));
      setCargando(null);
      return;
    }
    router.replace("/panel");
    router.refresh();
  }

  async function github() {
    setCargando("github");
    setError(null);
    const r = await authCliente.signIn
      .social({ provider: "github", callbackURL: "/panel", errorCallbackURL: "/" })
      .catch(() => null);
    if (!r || r.error) {
      setError("No se ha podido conectar con GitHub. Inténtalo otra vez.");
      setCargando(null);
    }
  }

  return (
    <div>
      <Group gap="sm">
        <Button size="lg" onClick={demo} loading={cargando === "demo"} disabled={cargando === "github"}>
          Probar la demo
        </Button>
        {conGitHub && (
          <Button
            size="lg"
            variant="default"
            leftSection={<IconBrandGithub size={20} aria-hidden />}
            onClick={github}
            loading={cargando === "github"}
            disabled={cargando === "demo"}
          >
            Entrar con GitHub
          </Button>
        )}
      </Group>
      <Text size="sm" c="dimmed" mt="sm">
        La demo no pide registro. Usa datos inventados y se borra a las 24 horas.
      </Text>
      {error && (
        <Text role="alert" size="sm" c="red" mt="xs">
          {error}
        </Text>
      )}
    </div>
  );
}
