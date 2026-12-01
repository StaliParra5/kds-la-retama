// Marco común de las pantallas de reportes (HU028, HU029, HU035, HU036): barra, título, filtros y contenido.
import React from 'react';
import { LaRetamaWatermark } from '../common/LaRetamaWatermark';
import { TopAppBar } from '../common/TopAppBar';

export const LayoutReporte: React.FC<{
  titulo: string;
  subtitulo: string;
  children: React.ReactNode;
}> = ({ titulo, subtitulo, children }) => (
  <div className="min-h-screen flex flex-col bg-background font-sans text-on-surface">
    <TopAppBar />
    <main className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6 flex flex-col gap-6">
      <div>
        <h1 className="font-headline font-bold text-2xl text-on-surface tracking-tight">
          {titulo}
        </h1>
        <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider mt-1">
          {subtitulo}
        </p>
      </div>
      {children}
    </main>
    <LaRetamaWatermark />
  </div>
);

// Estados comunes de la consulta: cargando, error y sin registros en el rango
export const EstadoConsulta: React.FC<{
  cargando: boolean;
  error: string | null;
  sinDatos?: boolean;
  mensaje?: string | null;
}> = ({ cargando, error, sinDatos, mensaje }) => {
  if (cargando) {
    return (
      <div className="p-12 text-center text-on-surface-variant">
        <span className="inline-block w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mb-2" />
        <p className="text-xs font-bold">Generando el reporte...</p>
      </div>
    );
  }
  if (error) {
    return (
      <p
        role="alert"
        className="p-4 bg-error-container text-on-error-container text-sm rounded-xl border border-error/20 font-medium"
      >
        {error}
      </p>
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
