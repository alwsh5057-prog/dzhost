FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates build-essential libffi-dev && rm -rf /var/lib/apt/lists/*
COPY entrypoint.sh /entrypoint.sh
RUN chmod 755 /entrypoint.sh
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PIP_DISABLE_PIP_VERSION_CHECK=1 PIP_NO_CACHE_DIR=1
ENTRYPOINT ["/entrypoint.sh"]
