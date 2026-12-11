#!/usr/bin/env python3
"""Check that a tool pull request only touches the paths that tool owns.

A "tool pull request" is one whose branch is named tool/<name>, or one opened
by a bot that is not listed under exempt_bots. Every file it changes must match
a pattern listed for <name> in the allowlist. Any other pull request passes.

Allowlist format (.github/tool-paths.json):

    {
      "exempt_bots": ["dependabot[bot]"],
      "tools": {
        "example": ["tools/example.md", "assets/tools/example.*", "tools/example/*"]
      }
    }

Patterns are shell-style and case-sensitive. "*" matches any run of characters,
including "/", so "tools/example/*" covers everything under that folder.

Usage: check_tool_paths.py ALLOWLIST CHANGED_FILES
  CHANGED_FILES is a text file with one changed path per line.
  The pull request is described by the environment variables HEAD_REF,
  AUTHOR and AUTHOR_TYPE.
"""

import fnmatch
import json
import os
import sys

BRANCH_PREFIX = "tool/"


def check(allowlist, head_ref, author, author_type, changed):
    """Return (ok, message)."""
    exempt = set(allowlist.get("exempt_bots", []))
    tools = allowlist.get("tools", {})

    on_tool_branch = head_ref.startswith(BRANCH_PREFIX)
    by_publishing_bot = author_type == "Bot" and author not in exempt

    if not on_tool_branch and not by_publishing_bot:
        return True, "Not a tool pull request; nothing to check."

    if not on_tool_branch:
        return False, (
            f"Pull request opened by bot '{author}' from branch '{head_ref}'. "
            f"Bot pull requests must come from a '{BRANCH_PREFIX}<name>' branch."
        )

    tool = head_ref[len(BRANCH_PREFIX):]
    patterns = tools.get(tool)
    if not patterns:
        return False, f"No allowlist entry for tool '{tool}' in tool-paths.json."

    if not changed:
        return False, "The pull request changes no files."

    outside = [
        path for path in changed
        if not any(fnmatch.fnmatchcase(path, pattern) for pattern in patterns)
    ]
    if outside:
        listing = "\n".join(f"  {path}" for path in outside)
        return False, (
            f"Tool '{tool}' may only change: {', '.join(patterns)}\n"
            f"These files are outside that:\n{listing}"
        )

    return True, f"All {len(changed)} changed file(s) are inside the paths owned by '{tool}'."


def main(argv):
    if len(argv) != 3:
        print(__doc__)
        return 2
    with open(argv[1]) as handle:
        allowlist = json.load(handle)
    with open(argv[2]) as handle:
        changed = sorted({line.strip() for line in handle if line.strip()})

    ok, message = check(
        allowlist,
        os.environ.get("HEAD_REF", ""),
        os.environ.get("AUTHOR", ""),
        os.environ.get("AUTHOR_TYPE", ""),
        changed,
    )
    print(message)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
