// Cuenta regresiva de un ítem en espera hasta su hora de disparo (HU024 Esc. 5).
// Usa la hora del servidor (no la de la PC) para que todas las pantallas muestren lo mismo. Al llegar a cero
// el aviso cambia a "Disparar ahora" sin recargar la pantalla.

import { type FC, useEffect, useState } from 'react';
import { ahoraServidor } from '../../api/reloj';

const formatear = (segundos: number): string => {
  const min = Math.floor(segundos / 60);
  const seg = segundos % 60;
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
};

export const CuentaRegresiva: FC<{ disparoMs: number; horaTexto: string }> = ({
  disparoMs,
  horaTexto,
}) => {
  const restante = () => Math.max(0, Math.ceil((disparoMs - ahoraServidor()) / 1000));
  const [segundos, setSegundos] = useState(restante);

  useEffect(() => {
    setSegundos(restante());
    const intervalo = setInterval(() => setSegundos(restante()), 1000);
    return () => clearInterval(intervalo);
  }, [disparoMs]);

  if (segundos <= 0) {
    return (
      <p data-disparar-ahora className="text-xs font-extrabold text-secondary mt-0.5">
        Disparar ahora
      </p>
    );
  }
  return (
    <p data-cuenta-regresiva className="text-xs font-semibold text-tertiary mt-0.5 tabular-nums">
      Disparo a las {horaTexto} · en {formatear(segundos)}
    </p>
  );
};
