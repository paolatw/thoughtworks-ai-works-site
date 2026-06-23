# Stage 1: Build the Next.js static export
FROM node:22-alpine AS builder

WORKDIR /app

RUN apk add --no-cache libc6-compat

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Accept build args for NEXT_PUBLIC_ vars (baked into static build at compile time)
ARG NEXT_PUBLIC_WIDGET_HOST
ENV NEXT_PUBLIC_WIDGET_HOST=$NEXT_PUBLIC_WIDGET_HOST

ARG NEXT_PUBLIC_WIDGET_API_KEY
ENV NEXT_PUBLIC_WIDGET_API_KEY=$NEXT_PUBLIC_WIDGET_API_KEY

RUN npm run build

# Stage 2: Serve static files with nginx
FROM nginx:alpine

COPY --from=builder /app/out /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
