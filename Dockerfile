FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production DB_PATH=/data/kilowott.db
EXPOSE 3000
CMD ["node", "server/node.js"]
