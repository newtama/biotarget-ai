# BioTarget AI docking worker: Node + Python 3.11 + Meeko/RDKit + AutoDock Vina
FROM node:24-bookworm-slim

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:/usr/local/bin:$PATH"
ENV DEBIAN_FRONTEND=noninteractive
RUN corepack enable \
  && apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv python3-pip curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

RUN python3 -m venv workers/docking/.venv \
  && workers/docking/.venv/bin/pip install --no-cache-dir --upgrade pip \
  && workers/docking/.venv/bin/pip install --no-cache-dir meeko rdkit scipy gemmi spyrmsd

RUN mkdir -p workers/docking/bin \
  && curl -L --fail --silent --show-error -o workers/docking/bin/vina \
     https://github.com/forlilab/AutoDock-Vina/releases/download/v1.2.7/vina_1.2.7_linux_x86_64 \
  && chmod +x workers/docking/bin/vina \
  && ln -s /app/workers/docking/bin/vina /usr/local/bin/vina

ENV DOCKING_PYTHON=/app/workers/docking/.venv/bin/python
ENV NODE_ENV=production

CMD ["pnpm", "worker"]
