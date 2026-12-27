<h1><img src="public/icono-192.png" width="40" alt="" align="top"> Parcela</h1>

**Cada euro en su sitio.** App para llevar las cuentas personales: ingresos, gastos, traspasos entre cuentas y apartados, que son partes de tus ahorros reservadas para algo concreto.

Se puede probar sin registro. «Probar la demo» crea una copia privada con datos inventados que se borra a las 24 horas.

![Panel con todo el dinero repartido entre cuentas y apartados](docs/capturas/panel.jpg)

<p>
  <img src="docs/capturas/movil-panel.jpg" width="260" alt="Panel en el móvil, en modo oscuro">
  <img src="docs/capturas/movil-apuntar.jpg" width="260" alt="Formulario para apuntar un gasto en el móvil">
</p>

## Qué hace

- **Panel por mes:** cuánto tienes, en qué se ha ido y cómo se compara con tu media.
- **Movimientos:** apuntar, editar, buscar y filtrar, pensado para hacerlo desde el móvil.
- **Apartados:** reservar dinero para algo, moverlo y ver en qué se gastó.
- **Tus datos son tuyos:** puedes descargarlos y volver a importarlos cuando quieras.

## Tecnología

Next.js 16, TypeScript, Mantine 9, Postgres con Drizzle, Better Auth y Vitest.

## Ponerla en marcha

Necesitas Node 22, pnpm y Docker.

```bash
pnpm install
cp .env.example .env.local   # rellena BETTER_AUTH_SECRET
pnpm db:up                   # Postgres local en el puerto 5433
pnpm db:migrate
pnpm dev
```

Sin configurar GitHub, la app funciona solo con la demo. Para tener cuenta propia, crea una [OAuth App](https://github.com/settings/developers) y rellena `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` y `EMAILS_PERMITIDOS`.

| Comando | Qué hace |
|---|---|
| `pnpm test` | Tests, con un Postgres en memoria |
| `pnpm typecheck` y `pnpm lint` | Comprobaciones estáticas |
| `pnpm db:generate` | Crea una migración tras cambiar `src/db/schema.ts` |
| `pnpm importar` | Carga datos desde un fichero ([formato](docs/importar.md)) |
| `pnpm db:studio` | Explora la base de datos |

## Decisiones

- **Cada usuario ve solo lo suyo.** Las consultas filtran por usuario. Además, las claves foráneas incluyen `user_id`, así que la base de datos rechaza un movimiento que use la cuenta de otra persona.
- **La demo es una sesión anónima normal.** Usa el mismo código que una cuenta real. Tiene límite de peticiones, un máximo de demos simultáneas y una limpieza diaria.
- **El dinero son céntimos enteros,** siempre positivos. El signo lo da el tipo de movimiento.
- **La fecha y el mes en que cuenta un movimiento son datos distintos.** La nómina que llega el día 30 puede contar en el mes siguiente.
- **Los traspasos no son ingresos ni gastos,** así que no cambian el ahorro del mes.

## Desplegarla

En [docs/desplegar.md](docs/desplegar.md) está cómo publicarla gratis en Vercel con una base de datos de Neon.
