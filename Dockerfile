FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py factory.py radar.py product_files.py ledger.py document_export.py workflow.py pilot.py review_cli.py opportunities.py commission.py selection.py providers.py .
COPY static ./static
RUN useradd -m shop && mkdir data && chown shop:shop data
ENV HOST=0.0.0.0 PORT=8000 SHOP_DB=/app/data/shop.sqlite3
EXPOSE 8000
CMD ["sh","-c","mkdir -p /app/data && chown -R shop:shop /app/data && exec su -s /bin/sh shop -c 'exec python app.py'"]
