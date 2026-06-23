#!/bin/bash

set -e

# Read variables from .env file
PROJECT=$(grep '^GCS_PROJECT_ID=' .env | cut -d '=' -f2-)
FRIENDLY_PROJECT_NAME=$(grep '^FRIENDLY_PROJECT_NAME=' .env | cut -d '=' -f2-)

[ -z "$PROJECT" ] || [ -z "$FRIENDLY_PROJECT_NAME" ] && echo "Error: GCS_PROJECT_ID and FRIENDLY_PROJECT_NAME must be set in .env" && exit 1

# Read NEXT_PUBLIC_ vars from .env (baked into static build at compile time)
WIDGET_HOST=$(grep '^NEXT_PUBLIC_WIDGET_HOST=' .env | cut -d '=' -f2-)
WIDGET_API_KEY=$(grep '^NEXT_PUBLIC_WIDGET_API_KEY=' .env | cut -d '=' -f2-)

# Build and push image with public env vars baked in
gcloud builds submit --config cloudbuild.yaml --project "$PROJECT" \
  --substitutions=_FRIENDLY_PROJECT_NAME="$FRIENDLY_PROJECT_NAME",_NEXT_PUBLIC_WIDGET_HOST="$WIDGET_HOST",_NEXT_PUBLIC_WIDGET_API_KEY="$WIDGET_API_KEY"

# Deploy to Cloud Run
# Note: this is a static site served by nginx — no runtime env vars are needed
gcloud run deploy "$FRIENDLY_PROJECT_NAME" \
  --image "gcr.io/${PROJECT}/${FRIENDLY_PROJECT_NAME}:latest" \
  --region us-central1 \
  --platform managed \
  --allow-unauthenticated \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 3 \
  --project "$PROJECT"

# Print the live URL
SERVICE_URL=$(gcloud run services describe "$FRIENDLY_PROJECT_NAME" \
  --region us-central1 \
  --project "$PROJECT" \
  --format 'value(status.url)')

echo ""
echo "✅ Deployment complete!"
echo "🌐 Live URL: ${SERVICE_URL}"
