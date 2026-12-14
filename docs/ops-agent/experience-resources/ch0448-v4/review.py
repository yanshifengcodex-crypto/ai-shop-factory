"""Offline educational diff checker. Reads stdin only; never executes a diff."""
import json
import re
import sys

LIMIT = 256 * 1024
HUNK = re.compile(r'^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@')


def inspect(raw):
    if len(raw) > LIMIT:
        raise ValueError('diff exceeds 256 KiB')
    lines = raw.decode('utf-8', errors='strict').splitlines()
    file_no, line_no, in_hunk = 0, 0, False
    added = 0
    findings = []
    for line in lines:
        if line.startswith('diff --git '):
            file_no += 1
            in_hunk = False
            continue
        match = HUNK.match(line)
        if match:
            if not file_no:
                raise ValueError('expected git unified diff')
            line_no = int(match[2])
            in_hunk = True
            continue
        if not in_hunk:
            continue
        if line.startswith('+'):
            value = line[1:]
            added += 1
            rules = []
            if value.endswith((' ', '\t')):
                rules.append('trailing-whitespace')
            if re.match(r'^(<<<<<<< |=======\s*$|>>>>>>> )', value):
                rules.append('conflict-marker')
            if re.match(r'^\s*(?:breakpoint\s*\(|(?:pdb|ipdb)\.set_trace\s*\()', value):
                rules.append('debug-call-candidate')
            findings.extend({'file': file_no, 'line': line_no, 'rule': rule} for rule in rules)
            line_no += 1
        elif line.startswith(' '):
            line_no += 1
        elif line.startswith(('-', '\\')):
            pass
        else:
            in_hunk = False
    if raw.strip() and not file_no:
        raise ValueError('expected git unified diff')
    return {'files': file_no, 'added_lines': added, 'findings': findings,
            'scope': 'heuristic-only; no code or file paths in output'}


if __name__ == '__main__':
    try:
        result = inspect(sys.stdin.buffer.read(LIMIT + 1))
    except (ValueError, UnicodeError) as exc:
        print('Invalid input or size limit exceeded', file=sys.stderr)
        sys.exit(2)
    print(json.dumps(result, indent=2))
    sys.exit(1 if result['findings'] else 0)
