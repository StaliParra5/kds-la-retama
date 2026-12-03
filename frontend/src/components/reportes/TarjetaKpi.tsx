// Tarjeta de indicador de los reportes (valor grande con etiqueta).
import React from 'react';

interface Props {
  etiqueta: string;
  valor: string;
  detalle?: string;
  // Resalta el indicador (por ejemplo, un plato que supera su tiempo estándar)
  tono?: 'neutro' | 'bueno' | 'alerta' | 'critico';
}

const CLASE_TONO: Record<NonNullable<Props['tono']>, string> = {
  neutro: 'text-on-surface',
  bueno: 'text-secondary',
  alerta: 'text-tertiary',
  critico: 'text-error',
};

export const TarjetaKpi: React.FC<Props> = ({ etiqueta, valor, detalle, tono = 'neutro' }) => (
  <div
    data-kpi={etiqueta}
    className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4 shadow-sm"
  >
    <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
      {etiqueta}
    </p>
    <p className={`font-headline font-extrabold text-2xl mt-1 ${CLASE_TONO[tono]}`}>{valor}</p>
    {detalle && <p className="text-xs text-on-surface-variant mt-0.5">{detalle}</p>}
  </div>
);
