#!/usr/bin/env python3
"""Pull request hygiene: commit trailers and reserved terms.

    python3 scripts/check-hygiene.py <base> <head> [--strict]

- A commit carries a single trailer: `Signed-off-by` (DCO). Any other trailer
  (co-author, session link...) is reported. This rule applies to the project's own commits:
  an external contribution (pull request from a fork, read from the GitHub event in
  GITHUB_EVENT_PATH) keeps its trailers, which are only noted (decision of 2026-12-07).
- Reserved terms (names, internal addresses... that this public repository must not
  contain) are read from the HYGIENE_TERMES environment variable: one regular expression
  per line, case-insensitive. They are searched in the author, the commit messages and the
  added lines. A term is never printed: only its number.

Output: GitHub `::warning` annotations; exit code 0, except with --strict (exit code 1 when
a problem is found).

Shared control CTL-1 (hygiene), version 1: the same, in French, in S-Aloha
(scripts/check-hygiene.py). A change is carried over there, and the version is raised on both
sides.
"""
import json
import os
import re
import subprocess
import sys

TRAILER = re.compile(r'^([A-Za-z][A-Za-z-]*): .+$')


def git(*args):
    return subprocess.run(['git', *args], check=True, capture_output=True, text=True).stdout


def terms():
    lines = [l.strip() for l in os.environ.get('HYGIENE_TERMES', '').splitlines()]
    return [re.compile(l, re.I) for l in lines if l and not l.startswith('#')]


def found(patterns, text):
    return [i + 1 for i, p in enumerate(patterns) if p.search(text)]


def external_contribution():
    """True if the GitHub event is a pull request from a fork."""
    path = os.environ.get('GITHUB_EVENT_PATH')
    if not path or not os.path.isfile(path):
        return False
    with open(path, encoding='utf-8') as f:
        pr = json.load(f).get('pull_request') or {}
    if not pr:
        return False
    head = (pr.get('head') or {}).get('repo')
    base = (pr.get('base') or {}).get('repo') or {}
    # A deleted fork has no head repository: still external.
    return not head or head.get('full_name') != base.get('full_name')


def main():
    base, head = sys.argv[1], sys.argv[2]
    strict = '--strict' in sys.argv
    patterns = terms()
    external = external_contribution()
    if external:
        print('::notice::External contribution (fork): its trailers are noted, not refused.')
    if not patterns:
        print('::notice::HYGIENE_TERMES missing (pull request from a fork?): only trailers are checked.')
    problems = 0

    for sha in git('rev-list', '--no-merges', f'{base}..{head}').split():
        short = sha[:7]
        message = git('log', '-1', '--format=%B', sha).rstrip().splitlines()
        block = []
        for line in reversed(message):
            if not line.strip():
                break
            block.append(line)
        for line in block:
            m = TRAILER.match(line)
            if m and m.group(1).lower() != 'signed-off-by':
                if external:
                    print(f'::notice::Commit {short}: trailer "{m.group(1)}" from an external contribution, allowed.')
                    continue
                print(f'::warning::Commit {short}: trailer "{m.group(1)}" not allowed (only Signed-off-by is).')
                problems += 1
        identity = git('log', '-1', '--format=%an <%ae> / %cn <%ce>', sha)
        for n in found(patterns, identity):
            print(f'::warning::Commit {short}: author or committer contains reserved term #{n}.')
            problems += 1
        for n in found(patterns, '\n'.join(message)):
            print(f'::warning::Commit {short}: message contains reserved term #{n}.')
            problems += 1

    path, number = None, 0
    for line in git('diff', '--unified=0', '--no-color', f'{base}...{head}').splitlines():
        if line.startswith('+++ '):
            path = line[6:] if line.startswith('+++ b/') else None
        elif line.startswith('@@'):
            number = int(re.search(r'\+(\d+)', line).group(1))
        elif line.startswith('+') and path:
            for n in found(patterns, line[1:]):
                print(f'::warning file={path},line={number}::Reserved term #{n}.')
                problems += 1
            number += 1

    print(f'Hygiene: {problems} problem(s).')
    return 1 if strict and problems else 0


sys.exit(main())
