FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.mjs studio.mjs deck.mjs schema.sql ./
COPY lib lib
COPY public public
RUN mkdir /app/data && chown node:node /app/data
USER node
ENV HOST=0.0.0.0
EXPOSE 3000
CMD ["node","server.mjs"]
