import { Container, Text, Title } from "@mantine/core";
import { Enlace } from "@/components/enlace";

export default function NoEncontrada() {
  return (
    <Container component="main" size="sm" py={96}>
      <Title order={1} mb="sm">Esta página no existe</Title>
      <Text mb="lg">Puede que hayas borrado lo que buscas o que el enlace esté mal.</Text>
      <Enlace href="/panel">Ir al panel</Enlace>
    </Container>
  );
}
