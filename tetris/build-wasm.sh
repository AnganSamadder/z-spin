#!/usr/bin/env bash
set -eu
exec "$(dirname "$0")/../engine/build.sh"
