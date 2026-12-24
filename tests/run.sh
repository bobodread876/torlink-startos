#!/bin/sh
set -eu
test -f tests/core.mjs
for platform in arm64 amd64; do
  docker build --network none --platform "linux/$platform" -t "torlink-check:$platform" .
  for check in core terminal; do
  docker run --rm --network none --read-only --platform "linux/$platform" --cap-drop=ALL --security-opt no-new-privileges --memory 390m \
    --tmpfs /media:rw,nosuid,noexec,uid=10001,gid=10001,mode=0700 --tmpfs /state:rw,nosuid,noexec,uid=10001,gid=10001,mode=0700 \
    -e TORLINK_VOLUME=internal -e TORLINK_LABEL=Local -v "$PWD/tests/$check.mjs:/app/$check-test.mjs:ro" --entrypoint /usr/bin/node "torlink-check:$platform" "/app/$check-test.mjs"
  done
done
