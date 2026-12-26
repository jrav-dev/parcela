import { Alert, Container } from "@mantine/core";
import { Cabecera } from "@/components/cabecera";
import { exigirUsuario } from "@/lib/sesion";

const hora = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const usuario = await exigirUsuario();
  return (
    <>
      <Cabecera nombre={usuario.nombre} imagen={usuario.imagen} />
      <Container component="main" size="xl" pb={64}>
        {usuario.demoHasta && (
          <Alert variant="light" mb="xl" title="Estás en la demo">
            Los datos son inventados y esta copia es solo tuya. Se borra el {hora.format(usuario.demoHasta)}.
          </Alert>
        )}
        {children}
      </Container>
    </>
  );
}
