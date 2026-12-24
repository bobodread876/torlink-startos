FROM scratch
ARG TARGETARCH
COPY .stage/${TARGETARCH}/ /
COPY --chmod=u=rwX,go=rX .stage/common/ /app/
COPY --chmod=u=rwX,go=rX app/ /app/
COPY --chmod=u=rwX,go=rX web/ /app/web/
COPY --chmod=u=rwX,go=rX notices/ /app/notices/
USER 10001:10001
WORKDIR /app
ENV FORCE_COLOR=3 NODE_ENV=production HOME=/state
ENTRYPOINT ["/usr/bin/node","/app/server.mjs"]
