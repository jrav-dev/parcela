# Desplegar en Vercel y Neon

1. **Neon:** crea un proyecto en la región de Fráncfort (`aws-eu-central-1`) y copia sus dos cadenas de conexión, con y sin *pooling*.
2. **Vercel:** importa el repositorio. En *Environment Variables*, solo para **Production**, añade:

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | La conexión de Neon con *pooling* |
   | `DATABASE_URL_UNPOOLED` | La conexión directa, que usan las migraciones |
   | `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
   | `BETTER_AUTH_URL` | La dirección de la web, por ejemplo `https://parcela.example.com` |
   | `CRON_SECRET` | `openssl rand -hex 24` |
   | `EMAILS_PERMITIDOS` | Los emails de GitHub que pueden tener cuenta |
   | `GITHUB_CLIENT_ID` y `GITHUB_CLIENT_SECRET` | Los de una [OAuth App](https://github.com/settings/developers) con callback `https://<tu-web>/api/auth/callback/github` |

3. **Despliega.** Las migraciones se aplican solas en cada despliegue de producción. Las vistas previas no tocan la base de datos.

La función está fijada en Fráncfort (`fra1`) en `vercel.json`, para que esté cerca de la base de datos. Las demos caducadas se borran una vez al día.
