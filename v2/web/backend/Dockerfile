# syntax=docker/dockerfile:1.7
# Hindcast London V2 — Production Read-Only Backend (DATA_MODE=release)
# Build from repository root:
#   docker build -f v2/web/backend/Dockerfile -t hindcast-london-backend:a4-final .

FROM node:22-alpine AS builder
WORKDIR /app/v2/web/backend

COPY v2/web/backend/package.json v2/web/backend/package-lock.json ./
RUN npm ci

COPY v2/web/backend/tsconfig.json ./
COPY v2/web/backend/src ./src
COPY v2/web/backend/tests ./tests
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    DATA_MODE=release \
    REPO_ROOT=/app \
    PORT=4000 \
    HOST=0.0.0.0

# Install production dependencies only
COPY v2/web/backend/package.json v2/web/backend/package-lock.json ./v2/web/backend/
RUN cd /app/v2/web/backend && npm ci --omit=dev && npm cache clean --force

# Copy compiled backend
COPY --from=builder /app/v2/web/backend/dist ./v2/web/backend/dist

# Copy ONLY the 43 SHA-256 verified serving artifacts & consumer manifest
COPY ["Task 2/eda_hourly_history.parquet", "./Task 2/eda_hourly_history.parquet"]
COPY v2/data/raw_weather/source_extract.zip ./v2/data/raw_weather/source_extract.zip
COPY v2/data/derived/energy_weather_hourly.parquet ./v2/data/derived/energy_weather_hourly.parquet
COPY v2/data/derived/model_rows.parquet ./v2/data/derived/model_rows.parquet
COPY v2/data/derived/origins.csv ./v2/data/derived/origins.csv
COPY v2/features/dictionary.csv v2/features/availability.csv v2/features/screening.csv ./v2/features/
COPY v2/analytics/profiles.csv v2/analytics/days.parquet v2/analytics/coverage.csv v2/analytics/coverage_details.csv v2/analytics/weather_bins.csv v2/analytics/weather_assoc.csv v2/analytics/recurrence.csv v2/analytics/acf.csv v2/analytics/weekday_heatmap.csv ./v2/analytics/
COPY v2/out/benchmarks/predictions.parquet ./v2/out/benchmarks/predictions.parquet
COPY v2/out/stat/predictions.parquet v2/out/stat/local_xai.parquet v2/out/stat/global_xai.csv v2/out/stat/fits.csv v2/out/stat/metrics.csv v2/out/stat/features.csv ./v2/out/stat/
COPY v2/out/ml/predictions.parquet v2/out/ml/local_xai.parquet v2/out/ml/global_xai.csv v2/out/ml/fits.csv v2/out/ml/metrics.csv v2/out/ml/features.csv ./v2/out/ml/
COPY v2/comparison/selection.json v2/comparison/scores.csv v2/comparison/cases.csv ./v2/comparison/
COPY v2/models/arima/metadata.json ./v2/models/arima/metadata.json
COPY v2/models/sarimax/metadata.json ./v2/models/sarimax/metadata.json
COPY v2/models/ridge/metadata.json ./v2/models/ridge/metadata.json
COPY v2/models/xgboost/metadata.json ./v2/models/xgboost/metadata.json
COPY v2/config/protocol.json ./v2/config/protocol.json
COPY v2/docs/consumer_artifact_manifest.json v2/docs/acceptance.md v2/docs/weather.md v2/docs/operation_guide.md v2/docs/assets.md ./v2/docs/
COPY v2/data_prep/README.md ./v2/data_prep/README.md

RUN chown -R node:node /app
USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "v2/web/backend/dist/src/server.js"]
