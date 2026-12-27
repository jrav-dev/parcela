# Finanzas

App para llevar las cuentas personales: ingresos, gastos, traspasos entre cuentas y apartados, que son partes de tus ahorros reservadas para algo concreto.

Se puede probar sin registro. «Probar la demo» crea una copia privada con datos inventados que se borra a las 24 horas.

> En desarrollo. Ya funcionan el acceso, la demo, el panel, los movimientos, las cuentas y los apartados. Falta el despliegue.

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
