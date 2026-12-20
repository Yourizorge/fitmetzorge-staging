#!/bin/sh
# Starts the app in the online stand. Settings come from Render's environment only; nothing is printed.
set -eu
cd /app/_offline/phase6e_server_v1
exec node durable_local_front.cjs
