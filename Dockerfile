FROM node:18-alpine AS BUILD_IMAGE

RUN apk add --no-cache libc6-compat

WORKDIR /app

COPY package*.json ./

# install dependencies
RUN npm ci
COPY . .

# Accept build argument and set as env var for build
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# build
RUN npm run build

# remove dev dependencies
RUN npm prune --production

FROM node:18-alpine

WORKDIR /app

# copy from build image
COPY --from=BUILD_IMAGE /app/package.json ./package.json
COPY --from=BUILD_IMAGE /app/node_modules ./node_modules
COPY --from=BUILD_IMAGE /app/.next ./.next
COPY --from=BUILD_IMAGE /app/public ./public

EXPOSE 80

ENV PORT 80

CMD ["npm", "start"]