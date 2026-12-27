/** Lo que falta hasta el siguiente euro. Un importe exacto redondea 1 €, como hacen los bancos. */
export const redondeoDe = (importeCent: number) => 100 - (importeCent % 100);
