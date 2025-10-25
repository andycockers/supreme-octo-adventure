FROM node:18-alpine

WORKDIR /app

# Install ALSA utilities and dependencies
RUN apk add --no-cache \
    alsa-utils \
    alsa-lib \
    bash \
    procps

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["node", "audio-server.js"]