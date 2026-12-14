#!/usr/bin/env python3
"""Offline educational diff triage. Reads stdin, emits only counts and hints."""
import json
import re
import sys

MAX_BYTES = 256 * 1024


def analyze(raw):
    if len(raw) > MAX_BYTES:
        raise ValueError('diff exceeds 256 KiB')
    text = raw.decode('utf-8', errors='strict')
    files = additions = deletions = 0
    test_touched = dependency_touched = False
    in_hunk = False
    for line in text.splitlines():
        if line.startswith('diff --git '):
            files += 1
            in_hunk = False
        elif not in_hunk and line.startswith('+++ b/'):
            path = line[6:].lower()
            test_touched |= bool(re.search(r'(^|/)(tests?|__tests__)/|(^|/)test_[^/]+\.py$|\.(test|spec)\.[^/]+$', path))
            dependency_touched |= path.rsplit('/', 1)[-1] in {'package.json', 'package-lock.json', 'pyproject.toml', 'requirements.txt', 'uv.lock'}
        elif line.startswith('@@ '):
            in_hunk = True
        elif in_hunk and line.startswith('+'):
            additions += 1
        elif in_hunk and line.startswith('-'):
            deletions += 1
    hints = []
    if files and not test_touched:
        hints.append('No recognized test path changed; confirm whether tests are needed.')
    if dependency_touched:
        hints.append('Dependency manifest changed; confirm lockfile and compatibility.')
    if additions + deletions > 200:
        hints.append('Large text change; consider smaller review units.')
    return dict(files=files, additions=additions, deletions=deletions,
                recognized_test_path=test_touched, dependency_manifest=dependency_touched,
                hints=hints, verdict='human-review-required')


def main():
    try:
        raw = sys.stdin.buffer.read(MAX_BYTES + 1)
        print(json.dumps(analyze(raw), ensure_ascii=False, indent=2))
    except (ValueError, UnicodeError):
        print('Unsupported input or size limit exceeded.', file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
