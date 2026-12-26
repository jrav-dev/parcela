import { Progress, Text } from "@mantine/core";
import { formatEuros, formatEurosRedondos } from "@/lib/dinero";

export function ProgresoObjetivo({ nombre, saldoCent, objetivoCent, color }: { nombre: string; saldoCent: number; objetivoCent: number; color: string }) {
  const falta = objetivoCent - saldoCent;
  return (
    <>
      <Progress mt="sm" size="md" radius="xs" color={color} value={Math.min(Math.max(saldoCent / objetivoCent, 0), 1) * 100} aria-label={`Progreso de ${nombre}`} />
      <Text size="sm" c="dimmed" mt={6}>
        {falta > 0
          ? `Faltan ${formatEuros(falta)} para llegar a ${formatEurosRedondos(objetivoCent)}`
          : `Has llegado a tu objetivo de ${formatEurosRedondos(objetivoCent)}`}
      </Text>
    </>
  );
}
