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
  const invalido = rangoInvalido(rango) || rango.desde === '' || rango.hasta === '';
  const consulta = useQuery<T>({
    queryKey: ['reporte', ruta, rango.desde, rango.hasta, extra],
    queryFn: async () =>
      (await apiClient.get(`/reportes/${ruta}`, { params: { ...rango, ...extra } })).data,
    enabled: !invalido,
  });
  const error = consulta.error
    ? axios.isAxiosError(consulta.error)
      ? (consulta.error.response?.data?.mensaje ?? 'No se pudo generar el reporte.')
      : 'No se pudo generar el reporte.'
    : null;
  return { ...consulta, invalido, mensajeError: error };
};

export const minutos = (valor: number): string => `${valor.toFixed(1)} min`;
export const porcentaje = (valor: number): string => `${valor.toFixed(1)} %`;
