FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
COPY Caddyfile /etc/caddy/Caddyfile
COPY dist/ /srv/
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=2s \
    CMD wget -q -O /dev/null http://127.0.0.1:8000/prolfqua || exit 1
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile"]
