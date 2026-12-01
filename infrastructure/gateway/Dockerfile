FROM alpine:3.22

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
COPY nginx/njs/ /etc/nginx/njs/
COPY docker-entrypoint.sh /usr/local/bin/gateway-entrypoint

RUN chmod +x /usr/local/bin/gateway-entrypoint

EXPOSE 10000

ENTRYPOINT ["/usr/local/bin/gateway-entrypoint"]
CMD ["nginx", "-g", "daemon off;"]
