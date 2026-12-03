// Utilidades de las pantallas de reportes

import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { apiClient } from '../api/client';
import { type RangoFechas, rangoInvalido } from '../components/reportes/FiltrosReporte';

// Consulta un reporte; no consulta mientras el rango sea inválido (la pantalla ya lo avisa)
export const useReporte = <T>(
  ruta: string,
  rango: RangoFechas,
  extra: Record<string, string | number | undefined> = {},
) => {
  const fechasIncompletas = rango.desde === '' || rango.hasta === '';
  const invalido = rangoInvalido(rango) || fechasIncompletas;
  const consulta = useQuery<T>({
    queryKey: ['reporte', ruta, rango.desde, rango.hasta, extra],
    queryFn: async () =>
      (await apiClient.get(`/reportes/${ruta}`, { params: { ...rango, ...extra } })).data,
    enabled: !invalido,
  });
  const error = fechasIncompletas
    ? 'Seleccione las fechas Desde y Hasta para consultar este reporte.'
    : consulta.error
      ? axios.isAxiosError(consulta.error)
        ? (consulta.error.response?.data?.mensaje ?? 'No se pudo generar el reporte.')
        : 'No se pudo generar el reporte.'
      : null;
  return { ...consulta, invalido, mensajeError: error };
};

export const minutos = (valor: number): string => `${valor.toFixed(1)} min`;
export const porcentaje = (valor: number): string => `${valor.toFixed(1)} %`;

/** Alterna la inclusión de una clave dentro de la selección múltiple para gráficos de contraste. */
export const alternarSeleccion = (actual: string[], clave: string): string[] =>
  actual.includes(clave) ? actual.filter((c) => c !== clave) : [...actual, clave];
