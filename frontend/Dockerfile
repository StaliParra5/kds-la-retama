# Multi-stage Dockerfile para KDS Frontend (La Retama Restaurante)
# Etapa 1: Compilación de la SPA React 19 con Node 22 y pnpm
FROM node:22-alpine AS builder
WORKDIR /app

# Instalar pnpm de forma determinista y segura en el entorno Alpine
RUN npm install -g pnpm@latest

# Aprovechar la caché de capas de Docker para dependencias
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Copiar el código fuente del frontend y compilar el bundle de producción
COPY . .
RUN pnpm build

# Etapa 2: Servidor web de alto rendimiento y bajo consumo (Nginx Alpine)
FROM nginx:alpine
WORKDIR /usr/share/nginx/html

# Limpiar archivos por defecto de Nginx
RUN rm -rf /etc/nginx/conf.d/* /usr/share/nginx/html/*

# Inyectar configuración personalizada para SPA (React Router v7) y reverse proxy
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copiar artefactos estáticos compilados desde la etapa builder
COPY --from=builder /app/dist .

# Exponer el puerto estándar HTTP (mapeado luego por Compose al puerto del host)
EXPOSE 80

# Iniciar Nginx en modo foreground para el ciclo de vida del contenedor
CMD ["nginx", "-g", "daemon off;"]
