<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/marca/parcela-oscuro.svg">
  <img src="docs/marca/parcela-claro.svg" alt="Parcela" width="340">
</picture>

### Cada euro en su sitio

Finanzas personales para saber cuánto tienes, en qué se va<br>y para qué es cada parte de tus ahorros.

[![Comprobar](https://github.com/jrav-dev/parcela/actions/workflows/comprobar.yml/badge.svg)](https://github.com/jrav-dev/parcela/actions/workflows/comprobar.yml)
![Next.js 16](https://img.shields.io/badge/Next.js-16-1d2a2c?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3563a8?logo=typescript&logoColor=white)
![Mantine 9](https://img.shields.io/badge/Mantine-9-00717a?logo=mantine&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres-Drizzle-8d5797?logo=postgresql&logoColor=white)

**[Probar la demo →](https://miparcela.vercel.app)**

[Qué hace](#qué-hace) · [Cómo está hecha](#cómo-está-hecha) · [Probarla en local](#probarla-en-local) · [Desplegarla](docs/desplegar.md)

</div>

<br>

![Panel de Parcela: una banda reparte todo el dinero entre cuentas y apartados, y debajo se ve el gasto del mes](docs/capturas/panel.jpg)

La pieza central es **una banda con todo tu dinero**. Cada cuenta ocupa el ancho de lo que vale y, dentro, cada color es dinero reservado para algo: el colchón, un viaje, un portátil. Lo gris es lo que queda libre.

## Qué hace

<table>
<tr>
<td width="50%" valign="top">

**Reparte tus ahorros en apartados**<br>
Ponles un objetivo, mueve dinero entre ellos y mira en qué se gastó cada uno. En el banco no se mueve nada.

**Compara cada mes con tu media**<br>
Cada categoría enseña lo que llevas gastado y resalta lo que pasa de lo habitual.

**Mira lo que ahorra cada cuenta**<br>
Ves lo que llevas este mes frente al mismo día del mes pasado, y lo que quedó en cada uno de los anteriores.

**Mira el año entero**<br>
Lo que has ahorrado, con cuánto empezaste y en qué se ha ido, frente al año pasado en las mismas fechas.

**Lo que se repite, se apunta solo**<br>
Detecta tus gastos fijos y los apunta cada mes, o te pregunta antes si el importe cambia. En el panel ves lo que falta por pagar.

**Apunta en segundos desde el móvil**<br>
Propone la cuenta que más usas y deduce si el gasto es fijo o variable. Se instala como una app.

</td>
<td width="50%" valign="top">

**Se prueba sin registro**<br>
[Un clic](https://miparcela.vercel.app) crea una demo privada con un año de datos inventados. Se borra a las 24 horas.

**Tus datos son tuyos**<br>
Descárgalos cuando quieras y vuelve a importarlos. La copia lleva sus propias comprobaciones.

**Encuentra cualquier movimiento**<br>
Búsqueda sin preocuparse de los acentos y filtros por mes, cuenta, tipo y categoría.

**Pon tus propias categorías**<br>
Créalas, ordénalas y cámbiales el icono. Si borras una, eliges a cuál pasan sus movimientos.

**Corrige varios a la vez**<br>
Elige los movimientos que quieras y cámbiales el tipo, la cuenta, la categoría o el apartado, o bórralos de una vez.

</td>
</tr>
</table>

<div align="center">
  <img src="docs/capturas/movil-panel.jpg" width="270" alt="Panel en el móvil, en modo oscuro">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/capturas/movil-apuntar.jpg" width="270" alt="Formulario para apuntar un gasto en el móvil">
</div>

## Cómo está hecha

```mermaid
flowchart LR
  P([Persona]) -->|GitHub o demo| A[Better Auth]
  A --> N[Next.js<br>componentes de servidor]
  N --> R[Reglas y consultas<br>siempre por usuario]
  R --> D[(Postgres)]
  I[Importador] --> D
```

| Pieza | Elección |
|---|---|
| Web | Next.js 16 con App Router y Server Actions |
| Interfaz | Mantine 9, con modo claro y oscuro |
| Datos | Postgres con Drizzle, y Neon en producción |
| Acceso | Better Auth: GitHub por invitación y sesiones anónimas para la demo |
| Tests | Vitest contra un Postgres en memoria con las migraciones reales |

### Decisiones que merece la pena contar

- **La separación entre usuarios la vigila la base de datos.** Todas las consultas filtran por usuario y, además, las claves foráneas incluyen `user_id`. Un movimiento no puede apuntar a la cuenta de otra persona ni por error.
- **La demo no es un caso especial.** Es una sesión anónima que usa el mismo código que una cuenta real, con límite de peticiones, un máximo de demos a la vez y limpieza diaria.
- **El dinero son céntimos enteros.** Siempre positivos: el signo lo da el tipo de movimiento. Así no hay errores de redondeo.
- **Dos cambios a la vez no gastan el mismo dinero.** Mover dinero bloquea la cuenta hasta terminar.
- **La fecha y el mes en que cuenta un movimiento son datos distintos.** La nómina que llega el día 30 puede contar en el mes siguiente.
- **Un gasto que se repite no se apunta dos veces.** Cada mes resuelto es una fila con clave primaria propia, separada del movimiento. Da igual que coincidan la tarea diaria y una visita, y si borras el movimiento no vuelve a aparecer.
- **Importar es todo o nada.** Si un solo saldo no cuadra con lo esperado, no se guarda nada.

<details>
<summary><b>Estructura del proyecto</b></summary>

```text
src/
  app/          páginas, acciones y rutas
  components/   interfaz
  db/           esquema y conexión
  lib/          reglas, consultas, importador y acceso
drizzle/        migraciones
tests/          reglas, aislamiento entre usuarios e importación
docs/           despliegue y formato de importación
```

</details>

## Probarla en local

Necesitas Node 22, pnpm y Docker.

```bash
git clone https://github.com/jrav-dev/parcela.git
cd parcela
pnpm install
cp .env.example .env.local   # rellena BETTER_AUTH_SECRET
pnpm db:up                   # Postgres en el puerto 5433
pnpm db:migrate
pnpm dev
```

Abre `http://localhost:3000` y pulsa **Probar la demo**. Entrar con GitHub es opcional y se explica en [`.env.example`](.env.example).

| Comando | Qué hace |
|---|---|
| `pnpm test` | Pasa los tests |
| `pnpm typecheck` y `pnpm lint` | Comprobaciones estáticas |
| `pnpm db:generate` | Crea una migración tras cambiar el esquema |
| `pnpm db:studio` | Explora la base de datos |
| `pnpm importar` | Carga datos desde un fichero ([formato](docs/importar.md)) |

Para publicarla gratis en Vercel y Neon, sigue [la guía de despliegue](docs/desplegar.md).

<br>

<div align="center">
  <sub>Las capturas y la demo usan datos inventados.<br>
  Licencia <a href="LICENSE">MIT</a>. El nombre y el logo de Parcela no entran en la licencia.</sub>
</div>
