# Install phpactor PHAR into the container from GitHub releases
RUN curl -sLo /usr/local/bin/phpactor https://github.com/phpactor/phpactor/releases/latest/download/phpactor.phar \
    && chmod +x /usr/local/bin/phpactor \
    && (phpactor --version || true)
RUN npm i -g @biomejs/biome@2
RUN apt-get install -y codespell libvips42t64
RUN curl -sLo /usr/local/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 \
    && chmod +x /usr/local/bin/cloudflared
# Playwright + headless Chromium (shared path so any container user can run it), see .ddev/scripts/screenshot.cjs
# pixelmatch/pngjs are used by .ddev/scripts/shots.cjs to diff screenshot snapshots
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright
RUN npm i -g playwright pixelmatch@5 pngjs@7 \
    && npx playwright install --with-deps chromium \
    && chmod -R a+rX /opt/ms-playwright
# Google Analytics MCP (read-only), started by VS Code via .mcp.json
RUN apt-get install -y python3-venv \
    && python3 -m venv /opt/analytics-mcp \
    && /opt/analytics-mcp/bin/pip install --no-cache-dir analytics-mcp==1.1.0 \
    && chmod -R a+rX /opt/analytics-mcp
RUN npm i -g modern-web-guidance
