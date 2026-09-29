FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OMP_NUM_THREADS=2 \
    DOCLING_ARTIFACTS_PATH=/opt/models HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 \
    HF_HUB_DISABLE_TELEMETRY=1 HF_HOME=/tmp/huggingface XDG_CACHE_HOME=/tmp/cache TORCH_HOME=/tmp/torch
RUN apt-get update && apt-get install --no-install-recommends -y \
    poppler-utils tesseract-ocr tesseract-ocr-fra tesseract-ocr-eng libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /service
COPY requirements.txt fetch_models.py ./
RUN pip install --no-cache-dir -r requirements.txt \
    && HF_HUB_OFFLINE=0 TRANSFORMERS_OFFLINE=0 python fetch_models.py
COPY worker.py convert.py start.sh ./
RUN useradd --uid 10001 --create-home evidence && chmod +x /service/start.sh
USER 10001
EXPOSE 8000
ENTRYPOINT ["/service/start.sh"]
