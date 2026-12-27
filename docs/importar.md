# Importar datos

```bash
pnpm importar privado/datos.json --email yo@ejemplo.com --probar   # comprueba sin guardar
pnpm importar privado/datos.json --email yo@ejemplo.com            # guarda
```

Guarda tus ficheros en `privado/`, que git ignora. El formato es el de [`ejemplo-importacion.json`](ejemplo-importacion.json):

- Los importes son **céntimos** enteros y positivos en los movimientos. El signo lo da `tipo`.
- `tipo` es `ingreso`, `gasto_fijo`, `gasto_variable`, `gasto_ajeno` o `traspaso`. Los traspasos llevan `destino`.
- `periodo` es el mes en el que cuenta el movimiento. Si falta, se usa el de `fecha`.
- `comprobar` es opcional y muy recomendable: son los saldos y totales que ya conoces. Si algo no coincide, no se guarda nada.

Si el usuario ya tiene datos hace falta `--reemplazar`, que borra los que tuviera.
