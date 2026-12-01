// Reporte de preparación por plato y estación (HU029): tiempo real desde En preparación hasta Listo frente al
// tiempo estándar. Resalta los platos cuyo tiempo real supera el estándar en más de 20 % (Esc. 5).
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../api/client';
import { BotonExportar } from '../components/reportes/BotonExportar';
import { FiltrosReporte, rangoInicial } from '../components/reportes/FiltrosReporte';
import {
  claseTd,
  claseTh,
  EstadoConsulta,
  LayoutReporte,
  Tabla,
} from '../components/reportes/LayoutReporte';
import { TarjetaKpi } from '../components/reportes/TarjetaKpi';
import { kdsThemeTokens } from '../theme/kdsTheme';
import type { Estacion } from '../types';
import type { Preparacion } from '../types/reportes';
import { minutos, useReporte } from '../utils/reportes';

export const AdminReportePreparacionPage: React.FC = () => {
  const [rango, setRango] = useState(rangoInicial);
  const [estacionId, setEstacionId] = useState('');
  const { data, isLoading, invalido, mensajeError } = useReporte<Preparacion>(
    'preparacion',
    rango,
    {
      estacionId: estacionId || undefined,
    },
  );
  const { data: estaciones = [] } = useQuery<Estacion[]>({
    queryKey: ['estaciones'],
    queryFn: async () => (await apiClient.get('/estaciones')).data,
  });
  const color = kdsThemeTokens.chart;

  return (
    <LayoutReporte
      titulo="Preparación por plato y estación"
      subtitulo="Tiempo real de preparación frente al estándar (HU029)"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <FiltrosReporte rango={rango} onCambio={setRango}>
          <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
            Estación
            <select
              data-filtro-estacion
              value={estacionId}
              onChange={(e) => setEstacionId(e.target.value)}
              className="min-h-[44px] px-3 bg-surface-container-lowest border border-outline-variant rounded-lg text-sm text-on-surface"
            >
              <option value="">Todas</option>
              {estaciones.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
          </label>
        </FiltrosReporte>
        <BotonExportar
          url="/reportes/preparacion/exportar"
          params={{ ...rango, estacionId: estacionId || undefined }}
          nombreArchivo="preparacion-por-plato.xlsx"
          deshabilitado={invalido || !data || data.sinDatos}
        />
      </div>

      <EstadoConsulta
        cargando={isLoading && !invalido}
        error={mensajeError}
        sinDatos={data?.sinDatos}
        mensaje={data?.mensaje}
      />

      {data && !data.sinDatos && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {data.platoMasLento && (
              <TarjetaKpi
                etiqueta="Plato más lento"
                valor={data.platoMasLento.plato}
                detalle={`${minutos(data.platoMasLento.realMin)} promedio · ${data.platoMasLento.estacion}`}
                tono={data.platoMasLento.superaEstandar ? 'critico' : 'neutro'}
              />
            )}
            {data.estacionMasLenta && (
              <TarjetaKpi
                etiqueta="Estación más lenta"
                valor={data.estacionMasLenta.estacion}
                detalle={`${minutos(data.estacionMasLenta.realMin)} promedio · ${data.estacionMasLenta.items} ítems`}
              />
            )}
          </div>

          <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3">
              Tiempo real frente al estándar (minutos)
            </h2>
            <div className="h-[28rem]" data-grafico-reporte>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.platos}>
                  <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="plato"
                    stroke={color.texto}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={120}
                  />
                  <YAxis stroke={color.texto} />
                  <Tooltip />
                  <Legend verticalAlign="top" height={32} />
                  <Bar dataKey="realMin" name="Real promedio" fill={color.serie} />
                  <Bar dataKey="estandarMin" name="Estándar" fill={color.rejilla} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <Tabla datos="preparacion">
            <thead>
              <tr>
                <th className={claseTh}>Plato</th>
                <th className={claseTh}>Estación</th>
                <th className={claseTh}>Ítems</th>
                <th className={claseTh}>Estándar</th>
                <th className={claseTh}>Real promedio</th>
                <th className={claseTh}>Desviación</th>
              </tr>
            </thead>
            <tbody>
              {data.platos.map((p) => (
                <tr
                  key={`${p.platoId}-${p.estacionId}`}
                  data-fila-plato={p.plato}
                  data-supera-estandar={p.superaEstandar}
                  className={p.superaEstandar ? 'bg-error/5' : ''}
                >
                  <td className={`${claseTd} font-bold`}>{p.plato}</td>
                  <td className={claseTd}>{p.estacion}</td>
                  <td className={claseTd}>{p.items}</td>
                  <td className={claseTd}>{minutos(p.estandarMin)}</td>
                  <td className={claseTd}>{minutos(p.realMin)}</td>
                  <td
                    className={`${claseTd} font-bold ${p.superaEstandar ? 'text-error' : 'text-on-surface'}`}
                  >
                    {p.desviacionPct > 0 ? '+' : ''}
                    {p.desviacionPct.toFixed(1)} %
                    {p.superaEstandar && (
                      <span className="ml-2 text-[10px] uppercase tracking-wide">
                        Supera el estándar
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        </>
      )}
    </LayoutReporte>
  );
};
