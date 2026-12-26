import { Estructura } from "@/components/estructura";
import { exigirUsuario } from "@/lib/sesion";

const hora = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { nombre, imagen, demoHasta } = await exigirUsuario();
  return (
    <Estructura
      nombre={nombre}
      imagen={imagen}
      avisoDemo={demoHasta && `Demo con datos inventados. Se borra el ${hora.format(demoHasta)}.`}
    >
      {children}
    </Estructura>
  );
}
