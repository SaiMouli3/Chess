#!/usr/bin/env python3
"""Check a cold email draft for the mistakes a script can catch.

    check_email.py [--step 1|2|3|reply] [--final] FILE   ("-" reads stdin)

FILE looks like this. The footer starts after a line holding only "--":

    Subject: after-hours calls

    Darlene,
    ...
    --
    Sam Lee, Example Co, 1 Example St, Denver, CO 80202
    Not interested? Tell me and I won't email again.

--final also requires the footer. Exit code: 0 passed, 1 errors, 2 bad input.
It cannot check whether a claim is true.
"""
import argparse
import re
import sys

WORDS = {"1": 60, "2": 50, "3": 30, "reply": 80}
LINKS = {"1": 0, "2": 1, "3": 0, "reply": 1}
BANNED = (
    "finds you well", "following up", "checking in", "circling back",
    "reaching out", "wanted to", "i'd love to", "picture this", "imagine if",
    "what if i told you", "in today's", "quick question", "worth a quick",
    "let me know if you're interested", "game-changer", "game changer",
    "cutting-edge", "revolutionary", "revolutionize", "supercharge",
    "act now", "click here", "limited time", "special offer", "risk-free",
    "no obligation", "no pressure", "guaranteed", "companies like yours",
    "great question",
)
URL = re.compile(r"(?:https?://|www\.)\S+", re.I)


def check(text, step="1", final=False):
    """Return (errors, warnings, word_count)."""
    text = text.replace("\r\n", "\n").replace("\u2019", "'").strip()
    m = re.match(r"subject:[ \t]*(.*)(?:\n|$)", text, re.I)
    if not m:
        raise ValueError('the first line must be "Subject: ..."')
    subject = m.group(1).strip()
    parts = re.split(r"(?m)^--[ \t]*$", text[m.end():], maxsplit=1)
    body, footer = parts[0].strip(), parts[1].strip() if len(parts) > 1 else ""
    errors, warnings = [], []
    no_urls = URL.sub("LINK", body)
    count = len(body.split())

    if not body:
        errors.append("the body is empty")
    if count > WORDS[step]:
        errors.append(f"{count} words; the maximum is {WORDS[step]}")
    if not subject and step != "reply":
        errors.append("the subject is empty")
    if step != "reply":
        if re.match(r"(re|fwd?)\s*:", subject, re.I):
            errors.append('fake "re:" or "fwd:" in the subject')
        if subject and not 2 <= len(subject.split()) <= 5:
            warnings.append("the subject should be 2 to 5 words")
        if re.search(r"[A-Z]", subject):
            warnings.append("subject has capitals; keep them only for names")

    both = f"{subject}\n{no_urls}"
    for phrase in BANNED:
        if re.search(rf"(?<!\w){re.escape(phrase)}(?!\w)", both, re.I):
            errors.append(f'banned phrase: "{phrase}"')
    tags = re.findall(r"\{+[^{}\n]*\}+|\[[^\]\n]+\]", f"{subject}\n{body}\n{footer}")
    if tags:
        errors.append("unfilled placeholder: " + ", ".join(sorted(set(tags))))
    # En dashes in number ranges (9\u20135) are fine; dashes between words are not.
    if re.search(r"\u2014|(?<!\d)\u2013|\u2013(?!\d)|\w[ \t]+--?[ \t]+\w", both):
        errors.append("dash between words; use a period or comma")
    if "!" in both:
        errors.append("exclamation mark")
    if no_urls.count("?") > 1:
        errors.append("more than one question")
    links = len(URL.findall(body))
    if links > LINKS[step]:
        errors.append(f"{links} link(s); the maximum is {LINKS[step]}")
    if re.search(r"(?m)^\s*(?:[-*\u2022]|\d+[.)]|#+)\s+|\*\*|__", body):
        errors.append("lists or markdown; use plain text")
    if re.search(r"</?[a-z][^>\n]*>", body, re.I):
        errors.append("HTML; use plain text")

    # Skip the greeting to see how the message itself opens.
    opening = re.sub(r"^(?:(?:hi|hello|hey|dear)\s+)?[^\s,]+(?:\s+[^\s,]+)?,\s*",
                     "", body, count=1, flags=re.I)
    if step in "12" and re.match(r"(?:i|we)\b", opening, re.I):
        warnings.append('opens with "I" or "we"; start with them')

    if final and step != "reply":
        if not footer:
            errors.append('no footer after a "--" line')
        else:
            if not re.search(r"\d", footer):
                errors.append("footer seems to lack a postal address")
            if not re.search(r"unsubscribe|opt.?out|not interested|stop|"
                             r"(?:won't|not) (?:e-?mail|write|contact)", footer, re.I):
                warnings.append("no opt-out line recognised in the footer")
    return errors, warnings, count


def main():
    ap = argparse.ArgumentParser(description="Check a cold email draft.")
    ap.add_argument("file")
    ap.add_argument("--step", choices=list(WORDS), default="1")
    ap.add_argument("--final", action="store_true", help="also require the footer")
    args = ap.parse_args()
    try:
        if args.file == "-":
            text = sys.stdin.read()
        else:
            with open(args.file, encoding="utf-8") as f:
                text = f.read()
        errors, warnings, count = check(text, args.step, args.final)
    except (OSError, ValueError) as e:
        print(f"Can't check: {e}", file=sys.stderr)
        return 2
    for e in errors:
        print(f"ERROR  {e}")
    for w in warnings:
        print(f"WARN   {w}")
    print(f"{'FAILED' if errors else 'PASSED'}  {count} words, limit {WORDS[args.step]}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
