// Respuestas de los reportes del Sprint 4 (HU028, HU029, HU035, HU036); espejo de ReporteDtos.java

interface BaseReporte {
  desde: string;
  hasta: string;
  sinDatos: boolean;
  mensaje?: string | null;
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
}

export interface Anulaciones extends BaseReporte {
  totalAnulaciones: number;
  totalMermas: number;
  montoMermas: number;
  porMotivo: FilaMotivo[];
  cruce: FilaCruce[];
  detalle: DetalleAnulacion[];
}
