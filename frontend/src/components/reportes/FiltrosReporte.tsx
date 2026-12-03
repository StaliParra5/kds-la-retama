// Filtros comunes de los reportes: rango de fechas AAAA-MM-DD (HU028, HU029, HU035, HU036).
// Impide un rango inválido (inicio posterior al fin) y lo indica; el servidor lo valida también.
import React from 'react';

export interface RangoFechas {
  desde: string;
  hasta: string;
}

// Fecha local en formato AAAA-MM-DD (toISOString usaría UTC y corre el día en la noche de Lima)
export const fechaLocalIso = (fecha: Date): string => {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
};

// Rango inicial: los últimos 7 días, hoy incluido
export const rangoInicial = (): RangoFechas => {
  const hoy = new Date();
  const inicio = new Date(hoy);
  inicio.setDate(hoy.getDate() - 6);
  return { desde: fechaLocalIso(inicio), hasta: fechaLocalIso(hoy) };
};

export const rangoInvalido = (rango: RangoFechas): boolean =>
  rango.desde !== '' && rango.hasta !== '' && rango.desde > rango.hasta;

interface Props {
  rango: RangoFechas;
  onCambio: (rango: RangoFechas) => void;
  // Filtros propios de cada reporte (estación, día de la semana...)
  children?: React.ReactNode;
}

const claseCampo =
  'min-h-[44px] px-3 bg-surface-container-lowest border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40';

export const FiltrosReporte: React.FC<Props> = ({ rango, onCambio, children }) => (
  <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-end gap-4" data-filtros-reporte>
      <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
        Desde
        <input
          type="date"
          data-filtro-desde
          value={rango.desde}
          onChange={(e) => onCambio({ ...rango, desde: e.target.value })}
          className={claseCampo}
        />
      </label>
      <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
        Hasta
        <input
          type="date"
          data-filtro-hasta
          value={rango.hasta}
          onChange={(e) => onCambio({ ...rango, hasta: e.target.value })}
          className={claseCampo}
        />
      </label>
      {children}
    </div>
    {(rango.desde === '' || rango.hasta === '') && (
      <p
        role="alert"
        className="p-3 bg-error-container text-on-error-container text-xs rounded-lg border border-error/20 font-medium"
      >
        Indique las fechas Desde y Hasta para generar el reporte.
      </p>
    )}
    {rangoInvalido(rango) && (
      <p
        role="alert"
        data-rango-invalido
        className="p-3 bg-error-container text-on-error-container text-xs rounded-lg border border-error/20 font-medium"
      >
        La fecha de inicio no puede ser posterior a la fecha de fin.
      </p>
    )}
  </div>
);
