// Reporte de anulaciones y mermas (HU036): motivos por frecuencia, cruce motivo-plato, separación entre
// anulación (ítem sin iniciar) y merma (ítem que cocina ya había iniciado) y detalle por motivo (Esc. 5).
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
import type { Anulaciones } from '../types/reportes';
import { useReporte } from '../utils/reportes';

const soles = (valor: number): string => `S/ ${valor.toFixed(2)}`;

export const AdminReporteAnulacionesPage: React.FC = () => {
  const [rango, setRango] = useState(rangoInicial);
  const [motivo, setMotivo] = useState<string | null>(null);
  const { data, isLoading, invalido, mensajeError } = useReporte<Anulaciones>('anulaciones', rango);
  const color = kdsThemeTokens.chart;
  const detalle = data
    ? data.detalle.filter((d) => motivo === null || d.motivoCodigo === motivo)
    : [];

  return (
    <LayoutReporte
      titulo="Anulaciones y mermas"
      subtitulo="Motivos de anulación por plato y pérdida por mermas (HU036)"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <FiltrosReporte
          rango={rango}
          onCambio={(r) => {
            setRango(r);
            setMotivo(null);
          }}
        />
        <BotonExportar
          url="/reportes/anulaciones/exportar"
          params={{ ...rango }}
          nombreArchivo="anulaciones-y-mermas.xlsx"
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
            <TarjetaKpi
              etiqueta="Anulaciones (sin iniciar)"
              valor={String(data.totalAnulaciones)}
            />
            <TarjetaKpi
              etiqueta="Mermas (ya iniciados)"
              valor={String(data.totalMermas)}
              tono={data.totalMermas > 0 ? 'alerta' : 'neutro'}
            />
            <TarjetaKpi
              etiqueta="Pérdida por mermas"
              valor={soles(data.montoMermas)}
              tono={data.montoMermas > 0 ? 'critico' : 'neutro'}
            />
          </div>

          <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3">
              Motivos por frecuencia
            </h2>
            <div className="h-72" data-grafico-reporte>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.porMotivo}>
                  <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                  <XAxis dataKey="motivo" stroke={color.texto} />
                  <YAxis stroke={color.texto} allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="anulaciones" name="Anulaciones" stackId="a" fill={color.serie} />
                  <Bar dataKey="mermas" name="Mermas" stackId="a" fill={color.incumple} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <Tabla datos="motivos">
              <thead>
                <tr>
                  <th className={claseTh}>Motivo</th>
                  <th className={claseTh}>Anulaciones</th>
                  <th className={claseTh}>Mermas</th>
                  <th className={claseTh}>Total</th>
                </tr>
              </thead>
              <tbody>
                {data.porMotivo.map((m) => (
                  <tr
                    key={m.motivoCodigo}
                    data-fila-motivo={m.motivoCodigo}
                    onClick={() => setMotivo(motivo === m.motivoCodigo ? null : m.motivoCodigo)}
                    className={`cursor-pointer hover:bg-surface-container-low ${motivo === m.motivoCodigo ? 'bg-primary/10' : ''}`}
                  >
                    <td className={`${claseTd} font-bold`}>{m.motivo}</td>
                    <td className={claseTd}>{m.anulaciones}</td>
                    <td className={claseTd}>{m.mermas}</td>
                    <td className={`${claseTd} font-bold`}>{m.total}</td>
                  </tr>
                ))}
              </tbody>
            </Tabla>

            <Tabla datos="cruce">
              <thead>
                <tr>
                  <th className={claseTh}>Motivo</th>
                  <th className={claseTh}>Plato</th>
                  <th className={claseTh}>Ítems</th>
                </tr>
              </thead>
              <tbody>
                {data.cruce.map((c) => (
                  <tr key={`${c.motivoCodigo}-${c.plato}`}>
                    <td className={claseTd}>{c.motivo}</td>
                    <td className={`${claseTd} font-bold`}>{c.plato}</td>
                    <td className={claseTd}>{c.items}</td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          </div>

          <section data-detalle-anulaciones className="flex flex-col gap-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              Detalle{' '}
              {motivo
                ? `· ${data.porMotivo.find((m) => m.motivoCodigo === motivo)?.motivo}`
                : '· todos los motivos'}{' '}
              ({detalle.length})
            </h2>
            <Tabla datos="detalle">
              <thead>
                <tr>
                  <th className={claseTh}>Hora</th>
                  <th className={claseTh}>Pedido</th>
                  <th className={claseTh}>Plato</th>
                  <th className={claseTh}>Tipo</th>
                  <th className={claseTh}>Estado del ítem</th>
                  <th className={claseTh}>Responsable</th>
                  <th className={claseTh}>Monto</th>
                </tr>
              </thead>
              <tbody>
                {detalle.map((d) => (
                  <tr key={d.itemId}>
                    <td className={`${claseTd} font-mono text-xs`}>
                      {new Date(d.fechaHora).toLocaleString('es-PE', { hour12: false })}
                    </td>
                    <td className={`${claseTd} font-mono`}>{d.codigoPedido}</td>
                    <td className={`${claseTd} font-bold`}>
                      {d.cantidad}× {d.plato}
                    </td>
                    <td className={claseTd}>{d.merma ? 'Merma' : 'Anulación'}</td>
                    <td className={claseTd}>{d.estadoAlAnular}</td>
                    <td className={claseTd}>{d.responsable || '—'}</td>
                    <td className={claseTd}>{soles(d.monto)}</td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          </section>
        </>
      )}
    </LayoutReporte>
  );
};
