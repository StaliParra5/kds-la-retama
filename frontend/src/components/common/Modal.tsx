// Diálogo y piezas de formulario compartidas por las pantallas de administración
// (extraídas de AdminMesasPage para reutilizarlas en canales y reportes, Sprint 4).
import React from 'react';

export const Modal: React.FC<{
  icono: string;
  titulo: string;
  onCerrar: () => void;
  // Ancho del diálogo (por defecto el de los formularios cortos)
  ancho?: string;
  children: React.ReactNode;
}> = ({ icono, titulo, onCerrar, ancho = 'max-w-sm', children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-xs">
    <div
      role="dialog"
      aria-label={titulo}
      className={`bg-surface-container-lowest w-full ${ancho} rounded-2xl shadow-2xl border border-surface-container-high overflow-hidden animate-in fade-in zoom-in-95`}
    >
      <div className="bg-surface-container-low px-6 py-4 border-b border-surface-container-high flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-[22px]">{icono}</span>
          <h3 className="font-headline font-bold text-base text-on-surface">{titulo}</h3>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="text-on-surface-variant hover:text-on-surface p-1"
        >
          <span className="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>
      {children}
    </div>
  </div>
);

export const AvisoError: React.FC<{ texto: string }> = ({ texto }) => (
  <div
    role="alert"
    className="p-3 bg-error-container text-on-error-container text-xs rounded-lg border border-error/20 font-medium"
  >
    {texto}
  </div>
);

export const BotonesModal: React.FC<{
  onCancelar: () => void;
  ocupado: boolean;
  texto: string;
}> = ({ onCancelar, ocupado, texto }) => (
  <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-container-high">
    <button
      type="button"
      onClick={onCancelar}
      className="px-4 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface rounded-lg"
    >
      Cancelar
    </button>
    <button
      type="submit"
      disabled={ocupado}
      className="px-5 py-2.5 bg-primary hover:bg-primary-container text-on-primary text-xs font-bold rounded-lg shadow-sm transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
    >
      {ocupado ? 'Guardando...' : texto}
    </button>
  </div>
);
