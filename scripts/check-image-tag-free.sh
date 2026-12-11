#!/usr/bin/env bash
# Fails if an image reference (registry/name:tag) already exists, so a published
# release tag is never overwritten. Needs `docker login` for private images.
set -euo pipefail

ref="${1:?usage: check-image-tag-free.sh <image:tag>}"

if output=$(docker buildx imagetools inspect "$ref" 2>&1); then
  echo "::error::$ref is already published; release tags are immutable." >&2
  exit 1
fi

# Anything other than "not found" (auth, network) must not pass as "free".
if grep -qiE 'manifest unknown|not found' <<<"$output"; then
  echo "$ref is not published yet."
  exit 0
fi

echo "::error::could not check $ref: $output" >&2
exit 2
