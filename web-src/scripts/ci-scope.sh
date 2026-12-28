#!/usr/bin/env bash
# The step «Which tests» of .github/workflows/web.yml: writes unit=, webgl= and webts= (test-scope.mjs) to
# $GITHUB_OUTPUT. The checkout has only the last commit, so the one to compare with is fetched here.
set -uo pipefail
repo=repos/$GITHUB_REPOSITORY
runs=$repo/actions/workflows/web.yml/runs

if [ "${NO_TESTS:-}" = true ]; then # asked by hand
  echo "### Pubblicato senza test" >> "$GITHUB_STEP_SUMMARY"
  printf 'unit=\nwebgl=\nwebts=\n' >> "$GITHUB_OUTPUT"
  exit 0
fi

# only the runs of a push count as tested: one by hand may have had no tests
# the commit the changes are counted from; empty: not known, all the tests
base() {
  [ "$GITHUB_EVENT_NAME" = push ] || return
  local good
  good=$(gh api "$runs?branch=main&event=push&status=success&per_page=1" --jq '.workflow_runs[0].head_sha // empty') && [ -n "$good" ] || return
  gh api "$repo/compare/$good...$GITHUB_SHA" --jq .merge_base_commit.sha
}
# is this a merge into main that has web-src/ (and the workflow) just as its branch, where the tests went well?
tested_on_branch() {
  [ "$GITHUB_REF" = refs/heads/main ] || return
  [[ "$COMMIT_MSG" != *"[completi]"* ]] || return
  local branch
  branch=$(gh api "$repo/commits/$GITHUB_SHA" --jq '.parents[1].sha // empty') && [ -n "$branch" ] || return
  [ "$(gh api "$runs?head_sha=$branch&event=push&status=success&per_page=1" --jq .total_count)" != 0 ] || return
  git fetch -q --depth=1 origin "$branch" && git diff --quiet "$branch" HEAD -- . ../.github/workflows/web.yml
}

from=$(base) || from=
if [ -n "$from" ] && git fetch -q --depth=1 origin "$from" && plan=$(node scripts/test-scope.mjs --base "$from" --github); then
  if tested_on_branch; then
    plan=$'unit=\nwebgl=\nwebts='
    echo "### Test già passati sul ramo, con gli stessi file" >> "$GITHUB_STEP_SUMMARY"
  fi
  node scripts/test-scope.mjs --base "$from"
else
  plan=$(COMMIT_MSG="[completi]" node scripts/test-scope.mjs --base HEAD --github) || exit 1
fi
echo "$plan"
echo "$plan" >> "$GITHUB_OUTPUT"
{ echo '### Test lanciati'; echo '```'; echo "$plan"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"
