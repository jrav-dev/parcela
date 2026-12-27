# Importar datos

```bash
pnpm importar privado/datos.json --email yo@ejemplo.com --probar   # comprueba sin guardar
pnpm importar privado/datos.json --email yo@ejemplo.com            # guarda
```

Guarda tus ficheros en `privado/`, que git ignora. El formato es el de [`ejemplo-importacion.json`](ejemplo-importacion.json):

- Los importes son **céntimos** enteros y positivos en los movimientos. El signo lo da `tipo`.
- `tipo` es `ingreso`, `gasto_fijo`, `gasto_variable`, `gasto_ajeno` o `traspaso`. Los traspasos llevan `destino`.
- `periodo` es el mes en el que cuenta el movimiento. Si falta, se usa el de `fecha`.
- `redondeo`, en una cuenta, es el nombre de aquella a la que va el redondeo de sus gastos. En un traspaso, `redondeoDe` es el puesto de su gasto en la lista, empezando por 1. Los dos son opcionales.
- `repetidos` es opcional: lo que se repite cada mes o cada año. `resueltos` son los meses ya apuntados u omitidos, para no duplicarlos.
- `comprobar` es opcional y muy recomendable: son los saldos y totales que ya conoces. Si algo no coincide, no se guarda nada.

Si el usuario ya tiene datos hace falta `--reemplazar`, que borra los que tuviera.

La opción «Descargar mis datos» de la app genera un fichero en este mismo formato, con sus comprobaciones. Sirve de copia de seguridad y para llevar los datos a otra instalación.
