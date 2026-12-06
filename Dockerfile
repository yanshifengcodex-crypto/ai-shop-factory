FROM python:3.12-slim
WORKDIR /app
COPY app.py .
COPY static ./static
RUN useradd -m shop && mkdir data && chown shop:shop data
USER shop
ENV HOST=0.0.0.0 PORT=8000 SHOP_DB=/app/data/shop.sqlite3
EXPOSE 8000
CMD ["python","app.py"]
