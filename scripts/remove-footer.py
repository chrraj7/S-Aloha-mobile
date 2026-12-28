#!/usr/bin/env python3
"""Remove an automatic footer from a text published on GitHub.

Run by .github/workflows/comments.yml. The pattern comes from the PIED variable (secret
PIED_A_RETIRER, shared with the parent S-Aloha repository): every line containing it is
removed, with the "---" separator before it.

- On an event, the text concerned is handled at once. An issue or pull request comment is
  deleted then posted again, clean, so that the old text does not stay in its history; the
  text of an issue, a pull request description, a review or a line comment is edited.
- Every day (`schedule`) or by hand, the texts changed in the last DAYS days are read again.
  All of them are then edited in place, comments included: posting an old comment again would
  change its date and its place in the discussion. `--dry-run` names them without writing.

A text is always read again just before it is fixed: the one in the event may be outdated,
and writing it would erase a change made in between.

Without a pattern, or when the text does not contain it, nothing is done. Only the texts of
the maintainer's account are touched (AUTHOR variable, set by the workflow; the repository
owner when it is missing): the text of another author (the description of their pull request
edited by the maintainer, for example) stays as it is (decision of 2026-12-07). The account
is named since 2026-12-28: the repository belongs to an organization, and its owner no
longer writes any text.

Shared control CTL-2 (footer removal), version 2: the same, in French, in S-Aloha
(scripts/retirer-pied.py, run by commentaires.yml). A change is carried over there, and the
version is raised on both sides.
"""
import datetime
import json
import os
import sys
import urllib.error
import urllib.request

API = os.environ.get('GITHUB_API_URL', 'https://api.github.com')
REPOSITORY = os.environ.get('GITHUB_REPOSITORY', '')
DAYS = 3


def clean(text, pattern):
    lines = [l for l in text.split('\n') if pattern not in l]
    while lines and not lines[-1].strip():
        lines.pop()
    if lines and lines[-1].strip() == '---':
        lines.pop()
        while lines and not lines[-1].strip():
            lines.pop()
    return '\n'.join(lines)


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None)
    req.add_header('Authorization', f'Bearer {os.environ["GH_TOKEN"]}')
    req.add_header('Accept', 'application/vnd.github+json')
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b'null')


def pages(path):
    n = 1
    while True:
        batch = call('GET', f'{path}{"&" if "?" in path else "?"}per_page=100&page={n}')
        yield from batch
        if len(batch) < 100:
            return
        n += 1


def fix(method, path, pattern, owner, repost=None, dry_run=False):
    """Read the text again and fix it if it carries the pattern. Return what was done, or None."""
    try:
        item = call('GET', path)
    except urllib.error.HTTPError as e:
        if e.code == 404:   # deleted in between
            return None
        raise
    text = item.get('body') or ''
    if (item.get('user') or {}).get('login') != owner or pattern not in text:
        return None
    if dry_run:
        return f'to fix: {path}'
    body = {'body': clean(text, pattern) or '.'}
    if repost:
        call('POST', repost, body)
        call('DELETE', path)
        return f'posted again: {path}'
    call(method, path, body)
    return f'fixed: {path}'


def from_event(event, data):
    """(method, path, repost) of the text the event announces."""
    repo = f'/repos/{REPOSITORY}'
    if event == 'issue_comment':
        return ('PATCH', f'{repo}/issues/comments/{data["comment"]["id"]}',
                f'{repo}/issues/{data["issue"]["number"]}/comments')
    if event == 'pull_request_review':
        return ('PUT', f'{repo}/pulls/{data["pull_request"]["number"]}'
                f'/reviews/{data["review"]["id"]}', None)
    if event == 'pull_request_review_comment':
        return 'PATCH', f'{repo}/pulls/comments/{data["comment"]["id"]}', None
    if event == 'issues':
        return 'PATCH', f'{repo}/issues/{data["issue"]["number"]}', None
    return 'PATCH', f'{repo}/pulls/{data["pull_request"]["number"]}', None


def recent(pattern):
    """(method, path) of the texts changed in the last DAYS days that carry the pattern."""
    repo = f'/repos/{REPOSITORY}'
    start = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=DAYS)
    since = f'since={start:%Y-%m-%dT%H:%M:%SZ}'
    carries = lambda o: pattern in (o.get('body') or '')
    for kind in ('issues', 'pulls'):
        for c in pages(f'{repo}/{kind}/comments?{since}'):
            if carries(c):
                yield 'PATCH', f'{repo}/{kind}/comments/{c["id"]}'
    for i in pages(f'{repo}/issues?state=all&{since}'):   # issues and pull requests
        kind = 'pulls' if 'pull_request' in i else 'issues'
        if carries(i):
            yield 'PATCH', f'{repo}/{kind}/{i["number"]}'
        if kind == 'pulls':
            for r in pages(f'{repo}/pulls/{i["number"]}/reviews'):
                if carries(r):
                    yield 'PUT', f'{repo}/pulls/{i["number"]}/reviews/{r["id"]}'


def main():
    pattern = os.environ.get('PIED', '').strip()
    if not pattern:
        print('PIED_A_RETIRER secret missing: nothing to do.')
        return
    event = os.environ['GITHUB_EVENT_NAME']
    owner = os.environ.get('AUTHOR', '').strip() or REPOSITORY.split('/')[0]
    if event not in ('schedule', 'workflow_dispatch'):
        with open(os.environ['GITHUB_EVENT_PATH']) as f:
            method, path, repost = from_event(event, json.load(f))
        print(fix(method, path, pattern, owner, repost) or 'Nothing to remove.')
        return
    done, refused = 0, 0
    for method, path in recent(pattern):
        try:
            result = fix(method, path, pattern, owner, dry_run='--dry-run' in sys.argv)
        except urllib.error.HTTPError as e:   # one refusal does not stop the others
            print(f'::error::{path}: HTTP {e.code}')
            refused += 1
            continue
        if result:
            print(result)
            done += 1
    print(f'{done} text(s) from the last {DAYS} days, {refused} refused.')
    if refused:
        sys.exit(1)


if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as e:
        sys.exit(f'GitHub refused the fix: HTTP {e.code} {e.read().decode()[:200]}')
