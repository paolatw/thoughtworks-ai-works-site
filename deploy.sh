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
  --no-allow-unauthenticated \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 3 \
  --project "$PROJECT"

# ---------------------------------------------------------------------------
# Grant access. We try fully-public first; if the org policy blocks allUsers,
# we fall back to granting the current user (you) invoker access so you can
# still view the site via an authenticated proxy.
# ---------------------------------------------------------------------------
PUBLIC=false
echo "Attempting to make the service publicly accessible (allUsers) ..."
if gcloud run services add-iam-policy-binding "$FRIENDLY_PROJECT_NAME" \
  --region us-central1 \
  --project "$PROJECT" \
  --member "allUsers" \
  --role "roles/run.invoker" 2>/dev/null; then
  PUBLIC=true
  echo "✅ Service is now public."
else
  echo "⚠️  Org policy blocks public (allUsers) access. Falling back to per-user access."
  CURRENT_USER=$(gcloud config get-value account 2>/dev/null)
  gcloud run services add-iam-policy-binding "$FRIENDLY_PROJECT_NAME" \
    --region us-central1 \
    --project "$PROJECT" \
    --member "user:${CURRENT_USER}" \
    --role "roles/run.invoker"
  echo "✅ Granted invoker access to: ${CURRENT_USER}"
fi

# Print the live URL
SERVICE_URL=$(gcloud run services describe "$FRIENDLY_PROJECT_NAME" \
  --region us-central1 \
  --project "$PROJECT" \
  --format 'value(status.url)')

echo ""
echo "✅ Deployment complete!"
echo "🌐 Live URL: ${SERVICE_URL}"
if [ "$PUBLIC" = true ]; then
  echo "🌍 The site is public — open the URL directly in any browser."
else
  echo "🔒 The site is NOT public (blocked by org policy)."
  echo "   To view it yourself in a browser, start an authenticated proxy:"
  echo ""
  echo "     gcloud run services proxy ${FRIENDLY_PROJECT_NAME} --region us-central1 --project ${PROJECT}"
  echo ""
  echo "   then open http://localhost:8080"
  echo ""
  echo "   For org-wide browser access without a proxy, set up Cloud IAP + an HTTPS Load Balancer,"
  echo "   or ask a GCP admin to allow public Cloud Run services on project ${PROJECT}."
fi
