FROM python:3.12-slim
WORKDIR /srv/tives
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --system --uid 10001 tives \
    && install -d -o tives -g tives -m 0700 /var/cache/tives
COPY --chown=tives:tives . gateway
USER tives
EXPOSE 8080
CMD ["uvicorn", "gateway.app:app", "--host", "0.0.0.0", "--port", "8080"]
