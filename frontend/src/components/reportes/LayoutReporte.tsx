// Marco común de las pantallas de reportes con barra lateral izquierda, cabecera con filtros y estados UI.
import React from 'react';
import { AdminLayout } from '../common/AdminLayout';

export const LayoutReporte: React.FC<{
  titulo: string;
  subtitulo: string;
  acciones?: React.ReactNode;
  children: React.ReactNode;
}> = ({ titulo, subtitulo, acciones, children }) => (
  <AdminLayout>
    <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
      <div>
        <h1 className="font-headline font-bold text-2xl text-on-surface tracking-tight">
          {titulo}
        </h1>
        <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider mt-1">
          {subtitulo}
        </p>
      </div>
      {acciones && <div className="flex flex-wrap items-end gap-3">{acciones}</div>}
    </div>
    {children}
  </AdminLayout>
);

// Estados comunes de la consulta: skeleton de carga, error con reintento y estado vacío.
export const EstadoConsulta: React.FC<{
  cargando: boolean;
  error: string | null;
  sinDatos?: boolean;
  mensaje?: string | null;
  onReintentar?: () => void;
}> = ({ cargando, error, sinDatos, mensaje, onReintentar }) => {
  if (cargando) {
    return (
      <div className="flex flex-col gap-4 animate-pulse" aria-busy="true">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-surface-container" />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 h-80 rounded-xl bg-surface-container" />
          <div className="xl:col-span-7 flex flex-col gap-4">
            <div className="h-56 rounded-xl bg-surface-container" />
            <div className="h-64 rounded-xl bg-surface-container" />
          </div>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div
        role="alert"
        className="p-4 bg-error-container text-on-error-container text-sm rounded-xl border border-error/20 font-medium flex flex-wrap items-center justify-between gap-3"
      >
        <span>{error}</span>
        {onReintentar && (
          <button
            type="button"
            onClick={onReintentar}
            className="px-3 py-1.5 rounded-lg bg-error text-on-error text-xs font-bold hover:opacity-90 cursor-pointer"
          >
            Reintentar
          </button>
        )}
      </div>
    );
  }
  if (sinDatos) {
    return (
      <div
        data-sin-datos
        className="flex flex-col items-center py-16 text-center text-on-surface-variant"
      >
        <span className="material-symbols-outlined text-[56px] text-outline/60 mb-2">
          query_stats
        </span>
        <p className="font-headline text-lg font-extrabold text-on-surface">Sin datos</p>
        <p className="text-sm mt-1">{mensaje ?? 'No hay registros en el rango seleccionado.'}</p>
      </div>
    );
  }
  return null;
};

export const Tabla: React.FC<{ children: React.ReactNode; datos?: string }> = ({
  children,
  datos,
}) => (
  <div className="overflow-x-auto bg-surface-container-lowest border border-surface-container-high rounded-xl">
    <table data-tabla-reporte={datos} className="w-full text-sm">
      {children}
    </table>
  </div>
);

export const claseTh =
  'text-left px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant bg-surface-container-low';
export const claseTd = 'px-3 py-2 border-t border-surface-container-high';
