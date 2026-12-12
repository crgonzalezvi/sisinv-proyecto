# Etapa 1: instala las dependencias de Python en un prefijo aparte
FROM python:3.11-slim AS builder
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt gunicorn

# Etapa 2: imagen de ejecucion
FROM python:3.11-slim
WORKDIR /app
COPY --from=builder /install /usr/local
COPY . .

EXPOSE 8002
CMD ["gunicorn", "--preload", "-w", "4", "-b", "0.0.0.0:8002", "app:app"]
