// Descarga de archivos generados por el servidor (Excel de los reportes, Sprint 4).
import { apiClient } from '../api/client';

// Un reporte grande tarda más que el timeout general de 10 s
const TIMEOUT_DESCARGA_MS = 60000;

// Nombre del archivo según la cabecera Content-Disposition; si falta, el de respaldo
const nombreDeCabecera = (cabecera: string | undefined, respaldo: string): string => {
  const match = cabecera?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  return match ? decodeURIComponent(match[1]) : respaldo;
};

export const descargarArchivo = async (
  url: string,
  params: Record<string, string | number | undefined>,
  nombreRespaldo: string,
): Promise<void> => {
  const respuesta = await apiClient.get<Blob>(url, {
    params,
    responseType: 'blob',
    timeout: TIMEOUT_DESCARGA_MS,
  });
  const enlace = document.createElement('a');
  const objeto = URL.createObjectURL(respuesta.data);
  enlace.href = objeto;
  enlace.download = nombreDeCabecera(respuesta.headers['content-disposition'], nombreRespaldo);
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(objeto);
};
