# Environnement de développement local uniquement.
# La production tourne sur Cloudflare Workers (voir scripts/deploy.sh) ;
# ce conteneur sert la démo avec les bindings D1/R2 simulés par Wrangler.
FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 4321

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "4321"]
