// Respuestas de los reportes del Sprint 4 (HU028, HU029, HU035, HU036); espejo de ReporteDtos.java

interface BaseReporte {
  desde: string;
  hasta: string;
  sinDatos: boolean;
  mensaje?: string | null;
}

export interface MacroResumen {
  cumplimientoPct: number;
  promedioReal: number;
  promedioObjetivo: number;
  desviacionPct: number;
  totalRegistros: number;
  turnoCritico: string;
  diaCritico: string;
}

export type DimensionContraste =
  | 'DIA_SEMANA'
  | 'TURNO'
  | 'CANAL'
  | 'EVOLUCION_DIARIA'
  | 'RESPONSABLE';

export interface PuntoContraste {
  clave: string;
  etiqueta: string;
  valorSeleccion: number | null;
  valorReferencia: number | null;
  valorObjetivo: number | null;
  volumenSeleccion: number;
  volumenReferencia: number;
  cumplimientoSeleccionPct: number;
}

export interface ResumenContraste {
  picoEtiqueta: string;
  picoValor: number;
  valleEtiqueta: string;
  valleValor: number;
  brechaValor: number;
  hallazgoPrincipal: string;
}

export interface ContrasteReporte {
  tipo: string;
  dimension: DimensionContraste;
  etiquetaDimension: string;
  etiquetaSeleccion: string;
  etiquetaReferencia: string;
  etiquetaObjetivo: string;
  unidad: string;
  sinDatos: boolean;
  resumenEspecial?: ResumenContraste | null;
  series: PuntoContraste[];
}

export interface FilaCanal {
  canalCodigo: string;
  canalNombre: string;
  slaMinutos: number;
  pedidos: number;
  promedioMin: number;
  dentroSla: number;
  porcentajeSla: number;
}

export interface DespachoCanal extends BaseReporte {
  totalPedidos: number;
  promedioGlobalMin: number;
  porcentajeSlaGlobal: number;
  canales: FilaCanal[];
  macro?: MacroResumen | null;
}

export interface FilaPreparacion {
  platoId: number;
  plato: string;
  estacionId: number;
  estacion: string;
  items: number;
  realMin: number;
  estandarMin: number;
  desviacionPct: number;
  superaEstandar: boolean;
  dentroEstandar?: number;
}

export interface FilaEstacion {
  estacionId: number;
  estacion: string;
  items: number;
  realMin: number;
}

export interface Preparacion extends BaseReporte {
  platoMasLento?: FilaPreparacion | null;
  estacionMasLenta?: FilaEstacion | null;
  platos: FilaPreparacion[];
  estaciones: FilaEstacion[];
  macro?: MacroResumen | null;
}

export interface ConteoCanal {
  canalCodigo: string;
  canalNombre: string;
  pedidos: number;
}

export interface Franja {
  indice: number;
  etiqueta: string;
  pedidos: number;
  porCanal: ConteoCanal[];
}

export interface Franjas extends BaseReporte {
  dia?: number | null;
  totalPedidos: number;
  maximoPedidos: number;
  franjasPico: number[];
  franjas: Franja[];
  macro?: MacroResumen | null;
}

export interface FilaMotivo {
  motivoCodigo: string;
  motivo: string;
  anulaciones: number;
  mermas: number;
  total: number;
}

export interface FilaCruce {
  motivoCodigo: string;
  motivo: string;
  plato: string;
  items: number;
}

export interface DetalleAnulacion {
  itemId: number;
  codigoPedido: string;
  plato: string;
  cantidad: number;
  monto: number;
  motivoCodigo: string;
  motivo: string;
  estadoAlAnular: string;
  merma: boolean;
  fechaHora: string;
  responsable: string;
  // Quien autorizó la merma ("No requirió" si aún no se había iniciado).
  autorizadoPor: string;
}

export interface Anulaciones extends BaseReporte {
  totalAnulaciones: number;
  totalMermas: number;
  montoMermas: number;
  porMotivo: FilaMotivo[];
  cruce: FilaCruce[];
  detalle: DetalleAnulacion[];
  macro?: MacroResumen | null;
}
