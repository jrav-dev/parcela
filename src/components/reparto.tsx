import { ColorSwatch, Group, Progress, ProgressRoot, ProgressSection, Stack, Text } from "@mantine/core";
import { formatEuros, formatEurosRedondos } from "@/lib/dinero";

type Parte = { nombre: string; saldoCent: number; objetivoCent?: number | null };

const COLORES = ["petroleo.8", "teja.5", "yellow.6", "grape.5", "blue.6", "lime.7"];
const variable = (c: string) => `var(--mantine-color-${c.replace(".", "-")})`;

/** Cómo se reparte el saldo de una cuenta entre apartados y dinero libre. */
export function Reparto({ partes, libreCent }: { partes: Parte[]; libreCent: number }) {
  const filas = [
    ...partes.map((p, i) => ({ ...p, color: COLORES[i % COLORES.length] })),
    { nombre: "Libre", saldoCent: libreCent, objetivoCent: null, color: "gray.5" },
  ];
  const total = filas.reduce((s, f) => s + Math.max(f.saldoCent, 0), 0) || 1;
  return (
    <Stack gap="md">
      <ProgressRoot size="xl" radius="sm" aria-hidden>
        {filas.map((f) => (
          <ProgressSection key={f.nombre} value={(Math.max(f.saldoCent, 0) / total) * 100} color={f.color} />
        ))}
      </ProgressRoot>
      <Stack gap="sm">
        {filas.map((f) => (
          <div key={f.nombre}>
            <Group justify="space-between" wrap="nowrap" gap="sm">
              <Group gap="xs" wrap="nowrap" miw={0}>
                <ColorSwatch size={10} radius={3} color={variable(f.color)} withShadow={false} aria-hidden />
                <Text size="sm" truncate>{f.nombre}</Text>
              </Group>
              <Text size="sm" fw={600} className="cifra">{formatEuros(f.saldoCent)}</Text>
            </Group>
            {f.objetivoCent ? (
              <Group gap="xs" mt={4} wrap="nowrap">
                <Progress
                  flex={1}
                  size="xs"
                  color={f.color}
                  value={Math.min((f.saldoCent / f.objetivoCent) * 100, 100)}
                  aria-label={`${f.nombre}: progreso hacia el objetivo`}
                />
                <Text size="xs" c="dimmed" className="cifra">de {formatEurosRedondos(f.objetivoCent)}</Text>
              </Group>
            ) : null}
          </div>
        ))}
      </Stack>
    </Stack>
  );
}
