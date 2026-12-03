// Botón "Exportar a Excel" de los reportes: descarga el .xlsx con los mismos datos de la pantalla.
import axios from 'axios';
import React, { useState } from 'react';
import { useToast } from '../../context/ToastContext';
import { descargarArchivo } from '../../utils/descarga';

interface Props {
  // Endpoint de exportación del reporte, por ejemplo /reportes/despacho-canal/exportar
  url: string;
  params: Record<string, string | number | undefined>;
  nombreArchivo: string;
  deshabilitado?: boolean;
}

export const BotonExportar: React.FC<Props> = ({ url, params, nombreArchivo, deshabilitado }) => {
  const { showToast } = useToast();
  const [ocupado, setOcupado] = useState(false);

  const exportar = async () => {
    setOcupado(true);
    try {
      await descargarArchivo(url, params, nombreArchivo);
    } catch (err) {
      // Con responseType blob, el mensaje del servidor llega como Blob: se lee como texto
      let mensaje = 'No se pudo exportar el reporte.';
      if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
        try {
          mensaje = JSON.parse(await err.response.data.text()).mensaje ?? mensaje;
        } catch {
          // se queda el mensaje por defecto
        }
      }
      showToast(mensaje, 'error');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <button
      type="button"
      data-exportar-excel
      onClick={exportar}
      disabled={deshabilitado || ocupado}
      className="min-h-[44px] px-4 inline-flex items-center gap-2 bg-secondary text-on-secondary text-xs font-bold rounded-lg shadow-sm hover:opacity-90 disabled:opacity-50 cursor-pointer transition-all active:scale-95"
    >
      <span className="material-symbols-outlined text-[18px]">download</span>
      {ocupado ? 'Exportando...' : 'Exportar a Excel'}
    </button>
  );
};
