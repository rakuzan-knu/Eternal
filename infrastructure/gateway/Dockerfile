FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf

RUN apk update && apk upgrade --no-cache \
    && apk add --no-cache --upgrade ca-certificates gettext nginx nginx-mod-http-js 'busybox>=1.37.0-r32' 'ssl_client>=1.37.0-r32' 'libssl3>=3.5.10-r0' 'libcrypto3>=3.5.10-r0' \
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
