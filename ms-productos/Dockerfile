FROM python:3.11-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt gunicorn

COPY . .

EXPOSE 8002
CMD ["gunicorn", "--preload", "-w", "4", "-b", "0.0.0.0:8002", "app:app"]
