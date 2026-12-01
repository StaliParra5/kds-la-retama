// Reporte de despacho por canal (HU028): tiempo promedio desde el envío a cocina hasta el despacho y porcentaje
// de pedidos dentro del SLA, por canal. Solo cuenta pedidos despachados. Exporta a Excel (Esc. 6).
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
import type { DespachoCanal } from '../types/reportes';
import { minutos, porcentaje, useReporte } from '../utils/reportes';

export const AdminReporteDespachoPage: React.FC = () => {
  const [rango, setRango] = useState(rangoInicial);
  const { data, isLoading, invalido, mensajeError } = useReporte<DespachoCanal>(
    'despacho-canal',
    rango,
  );
  const color = kdsThemeTokens.chart;

  return (
    <LayoutReporte
      titulo="Despacho por canal"
      subtitulo="Tiempo de despacho y cumplimiento del SLA por canal (HU028)"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <FiltrosReporte rango={rango} onCambio={setRango} />
        <BotonExportar
          url="/reportes/despacho-canal/exportar"
          params={{ ...rango }}
          nombreArchivo="despacho-por-canal.xlsx"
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <TarjetaKpi etiqueta="Pedidos despachados" valor={String(data.totalPedidos)} />
            <TarjetaKpi etiqueta="Promedio de despacho" valor={minutos(data.promedioGlobalMin)} />
            <TarjetaKpi
              etiqueta="Dentro del SLA"
              valor={porcentaje(data.porcentajeSlaGlobal)}
              tono={
                data.porcentajeSlaGlobal >= 80
                  ? 'bueno'
                  : data.porcentajeSlaGlobal >= 50
                    ? 'alerta'
                    : 'critico'
              }
            />
          </div>

          <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3">
              Promedio de despacho frente al SLA (minutos)
            </h2>
            <div className="h-72" data-grafico-reporte>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.canales}>
                  <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                  <XAxis dataKey="canalNombre" stroke={color.texto} />
                  <YAxis stroke={color.texto} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="promedioMin" name="Promedio real" fill={color.serie} />
                  <Bar dataKey="slaMinutos" name="SLA objetivo" fill={color.rejilla} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <Tabla datos="despacho-canal">
            <thead>
              <tr>
                <th className={claseTh}>Canal</th>
                <th className={claseTh}>SLA</th>
                <th className={claseTh}>Pedidos</th>
                <th className={claseTh}>Promedio de despacho</th>
                <th className={claseTh}>Dentro del SLA</th>
                <th className={claseTh}>% dentro del SLA</th>
              </tr>
            </thead>
            <tbody>
              {data.canales.map((c) => (
                <tr key={c.canalCodigo} data-fila-canal={c.canalCodigo}>
                  <td className={`${claseTd} font-bold`}>{c.canalNombre}</td>
                  <td className={claseTd}>{c.slaMinutos} min</td>
                  <td className={claseTd}>{c.pedidos}</td>
                  <td className={claseTd}>{minutos(c.promedioMin)}</td>
                  <td className={claseTd}>{c.dentroSla}</td>
                  <td
                    className={`${claseTd} font-bold ${
                      c.porcentajeSla >= 80
                        ? 'text-secondary'
                        : c.porcentajeSla >= 50
                          ? 'text-tertiary'
                          : 'text-error'
                    }`}
                  >
                    {porcentaje(c.porcentajeSla)}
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
