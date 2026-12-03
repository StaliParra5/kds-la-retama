// Contenedor maestro para pantallas administrativas (/admin/*) con barra lateral izquierda fija
// y área de trabajo adaptable a la derecha.
import React from 'react';
import { AdminSidebar } from './AdminSidebar';
import { LaRetamaWatermark } from './LaRetamaWatermark';

export const AdminLayout: React.FC<{
  children: React.ReactNode;
  anchoMaximo?: string;
}> = ({ children, anchoMaximo = 'max-w-[1600px]' }) => (
  <div className="min-h-screen flex flex-col lg:flex-row bg-background font-sans text-on-surface">
    <AdminSidebar />
    <main className="flex-1 min-w-0 p-4 lg:p-6">
      <div className={`${anchoMaximo} w-full mx-auto flex flex-col gap-5`}>{children}</div>
    </main>
    <LaRetamaWatermark />
  </div>
);
