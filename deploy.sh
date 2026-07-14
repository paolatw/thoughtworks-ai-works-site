#!/bin/bash

set -e

# ---------------------------------------------------------------------------
# Deploy script
#   - Backend  → GCP Cloud Run  (gcloud builds submit + gcloud run deploy)
#   - Frontend → Mobeus         (git push)
# ---------------------------------------------------------------------------

# Read config from .env
read_env() {
  grep "^${1}=" .env 2>/dev/null | cut -d '=' -f2-
}

PROJECT=$(read_env GCS_PROJECT_ID)
[ -z "$PROJECT" ] && echo "Error: GCS_PROJECT_ID must be set in .env" && exit 1

REGION="us-central1"
GIT_REMOTE="${GIT_REMOTE:-origin}"
GIT_BRANCH="${GIT_BRANCH:-$(git rev-parse --abbrev-ref HEAD)}"

# ---------------------------------------------------------------------------
# Parse flags: --frontend-only | --backend-only (default: both)
# ---------------------------------------------------------------------------
DEPLOY_FRONTEND=true
DEPLOY_BACKEND=true

for arg in "$@"; do
  case $arg in
    --frontend-only) DEPLOY_BACKEND=false ;;
    --backend-only)  DEPLOY_FRONTEND=false ;;
  esac
done

# ---------------------------------------------------------------------------
# Backend → GCP Cloud Run
# ---------------------------------------------------------------------------
if [ "$DEPLOY_BACKEND" = true ]; then
  echo "▶ Building backend Docker image..."
  gcloud builds submit backend/ \
    --config=backend/cloudbuild.yaml \
    --project="$PROJECT"

  echo "▶ Deploying backend to Cloud Run..."
  gcloud run deploy ai-works-conversation-api \
    --image="gcr.io/${PROJECT}/ai-works-conversation-api:latest" \
    --region="$REGION" \
    --project="$PROJECT" \
    --platform=managed \
    --allow-unauthenticated \
    --service-account="ai-works-conversation@${PROJECT}.iam.gserviceaccount.com"

  BACKEND_URL=$(gcloud run services describe ai-works-conversation-api \
    --region="$REGION" \
    --project="$PROJECT" \
    --format="value(status.url)")

  echo "✅ Backend deployed: $BACKEND_URL"
  echo ""
  echo "   Make sure NEXT_PUBLIC_CONVERSATION_API_URL=$BACKEND_URL"
  echo "   is set in your Mobeus build config before deploying the frontend."
  echo ""
fi

# ---------------------------------------------------------------------------
# Frontend → Mobeus (git push)
# ---------------------------------------------------------------------------
if [ "$DEPLOY_FRONTEND" = true ]; then
  echo "▶ Deploying frontend to Mobeus (git push $GIT_REMOTE $GIT_BRANCH)..."
  git push "$GIT_REMOTE" "$GIT_BRANCH"
  echo "✅ Frontend pushed — Mobeus will pick up the changes."
  echo ""
fi

echo "✅ Done."
