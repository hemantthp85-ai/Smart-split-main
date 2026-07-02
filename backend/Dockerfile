FROM python:3.11-slim

# Set a working directory
WORKDIR /app

# Install system dependencies (if any) – keep minimal
RUN apt-get update && apt-get install -y --no-install-recommends 
    build-essential 
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy the application source code
COPY . ./

# Expose the default port (Railway will override with $PORT)
EXPOSE 8000

# Start the FastAPI app using uvicorn. Use $PORT if set, otherwise default to 8000.
CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}" ]
