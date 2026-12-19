#!/bin/bash
set -eu

# Run from the repository root. Never install a hook in the source checkout.
repo=$(mktemp -d)
trap 'rm -rf "$repo"' EXIT
mkdir "$repo/tools"
cp -R .githooks .gitignore .gitleaks-version "$repo/"
cp tools/checkChanges.ts "$repo/tools/"
cd "$repo"
git init -q
git config user.name "Synthetic Test"
git config user.email "synthetic@example.invalid"
git config commit.gpgsign false
test -x .githooks/pre-commit
git config core.hooksPath .githooks

secret="ghp_$(printf %s synthetic-test-only | git hash-object --stdin | cut -c1-36)"
reject() {
  local expected=$1 output
  shift
  if output=$("$@" 2>&1); then
    echo "Expected rejection for $expected" >&2
    exit 1
  fi
  [[ "$output" == *"$expected"* && "$output" != *"$secret"* && "$output" != *private-marker* ]]
  echo "Rejected $expected without disclosing contents"
}

echo clean > clean.txt
git add clean.txt
git commit -qm clean
mkdir -p fixtures/nested
touch fixtures/sample.csv fixtures/nested/sample.{db,sqlite,xlsx}
git add fixtures
git commit -qm fixtures
node tools/checkChanges.ts HEAD^ HEAD
echo "Clean file and permitted fixtures passed"

echo "$secret" > credential.txt
git add credential.txt
echo clean > credential.txt
reject "Possible secret" git commit -qm secret
# Plant the staged finding in disposable history only.
git -c core.hooksPath=/dev/null commit -qm planted
git rm -qf credential.txt
git commit -qm removed
reject "Possible secret" node tools/checkChanges.ts HEAD~2 HEAD

mkdir -p personal-import nested/fixtures fixtures/ignored.db
for path in "export file.csv" data.sqlite-journal data.db-shm cache-wal sheet.xlsx \
  portfolio_manager.xml personal-import/note fixtures/data.xml fixtures/data.db-wal \
  nested/fixtures/data.csv fixtures/ignored.db/sample.csv; do
  echo private-marker > "$path"
  git add -f "$path"
  reject "$path" git commit -qm personal
  git restore --staged "$path"
done
git add -f "export file.csv"
git -c core.hooksPath=/dev/null commit -qm planted
git rm -q "export file.csv"
git commit -qm removed
reject "export file.csv" node tools/checkChanges.ts HEAD~2 HEAD
