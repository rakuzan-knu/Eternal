FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f

RUN apk add --no-cache ca-certificates gettext nginx nginx-mod-http-js \
    && mkdir -p \
        /etc/nginx/conf.d \
        /etc/nginx/snippets \
        /etc/nginx/njs \
        /etc/nginx/templates \
        /var/lib/nginx/tmp/client_body \
        /var/lib/nginx/tmp/proxy \
        /var/lib/nginx/tmp/fastcgi \
        /var/lib/nginx/tmp/uwsgi \
        /var/lib/nginx/tmp/scgi \
    && chown -R nginx:nginx /var/lib/nginx

COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/templates/ /etc/nginx/templates/
COPY nginx/snippets/ /etc/nginx/snippets/
COPY nginx/njs/jwt.js /etc/nginx/njs/jwt.js
COPY docker-entrypoint.sh /usr/local/bin/gateway-entrypoint

RUN chmod +x /usr/local/bin/gateway-entrypoint

EXPOSE 10000

ENTRYPOINT ["/usr/local/bin/gateway-entrypoint"]
CMD ["nginx", "-g", "daemon off;"]
