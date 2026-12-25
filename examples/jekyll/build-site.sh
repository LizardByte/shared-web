#!/usr/bin/env bash
set -euo pipefail

example_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
output_root="${READTHEDOCS_OUTPUT:-${example_dir}/build}"
jackal_dir="$(mktemp -d)"
trap 'rm -rf -- "$jackal_dir"' EXIT

git clone --quiet --depth 1 --branch master https://github.com/LizardByte/jackal.git "$jackal_dir"
export BUNDLE_GEMFILE="$jackal_dir/Gemfile"
export BUNDLE_FROZEN=true
bundle install

args=(--source "$example_dir" --destination "${output_root%/}/html/jekyll")
if [[ -n "${READTHEDOCS_VERSION:-}" ]]; then
  args+=(--baseurl "/projects/shared-web/${READTHEDOCS_VERSION}/jekyll")
fi
bundle exec jekyll build "${args[@]}"
