#!/usr/bin/env python3
"""Build one self-contained review page from a JSON file of questions.

    python3 build_page.py questions.json -o review.html

The writer of the JSON never touches HTML or JavaScript. Every value is escaped here, so
quotes, newlines, "</script>" and emoji arrive on the page as plain text.

Input (keys marked * are required; unknown keys are an error):

    {
      "id": "storefront-q3",          * letters, digits . _ -   names the saved picks
      "version": 1,                     bump it to start every reviewer blank again
      "title": "Q3 backlog review",   *
      "intro": "What this is.",
      "closing": "Read notes.md first.",  added to the copied text; leave out for a client
      "questions": [                  *
        {
          "id": "ab-test",            * unique; keep it when you edit the page
          "question": "Ship variant B?",  *
          "section": "Needs a decision",  a heading, printed when it changes
          "context": "Plain text. A blank line starts a new paragraph.",
          "badge": "experiment",
          "choices": [                * this question's own answers
            ["ship", "Ship variant B", "optional: what picking it will do"],
            ["extend", "Extend the test"]
          ]
        }
      ]
    }

Exit codes: 0 = page written. 1 = the JSON was read but is not usable. 2 = could not read
the input or the template, or the command line was wrong. Nothing is written unless 0.
"""
import argparse
import html
import json
import os
import re
import sys
import tempfile

TEMPLATE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "template.html")
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]*\Z")
TOP = {"id", "version", "title", "intro", "closing", "questions"}
QUESTION = {"id", "question", "section", "context", "badge", "choices"}


class Invalid(Exception):
    pass


def no_duplicate_keys(pairs):
    seen = {}
    for key, value in pairs:
        if key in seen:
            raise Invalid(f'the key "{key}" appears twice in one object')
        seen[key] = value
    return seen


def text(obj, key, where, required=False):
    value = obj.get(key, "")
    if not isinstance(value, str):
        raise Invalid(f'{where}: "{key}" must be a string')
    if required and not value.strip():
        raise Invalid(f'{where}: "{key}" is missing or empty')
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        raise Invalid(f'{where}: "{key}" holds half of a surrogate pair (a cut-off emoji)')
    return value.strip()


def one_line(value):
    return " ".join(value.split())


def known_keys(obj, allowed, where):
    extra = sorted(set(obj) - allowed)
    if extra:
        raise Invalid(f"{where}: unknown key(s) {', '.join(extra)}")


def check_id(value, where):
    if not ID.match(value):
        raise Invalid(f'{where}: id "{value}" may hold only letters, digits, ".", "_" and "-"')
    return value


def read_choices(raw, where):
    if not isinstance(raw, list) or not raw:
        raise Invalid(f'{where}: "choices" must be a non-empty list')
    out, values = [], set()
    for choice in raw:
        if not (isinstance(choice, list) and len(choice) in (2, 3)
                and all(isinstance(part, str) and part.strip() for part in choice)):
            raise Invalid(f"{where}: each choice is [value, label] or [value, label, meaning], all non-empty")
        parts = [one_line(part) for part in choice]
        text({"choice": "".join(parts)}, "choice", where)
        check_id(parts[0], where)
        if parts[0].upper() in values:
            raise Invalid(f'{where}: two choices have the value "{parts[0]}"')
        values.add(parts[0].upper())
        out.append(parts)
    return out


def paragraphs(value):
    return "".join(f"<p>{html.escape(p.strip())}</p>" for p in re.split(r"\n\s*\n", value) if p.strip())


def widget(item):
    opts = html.escape(json.dumps(item["choices"], ensure_ascii=False))
    title = html.escape(item["question"])
    badge = f'<span class="badge">{html.escape(item["badge"])}</span>' if item["badge"] else ""
    ctx = f'<div class="fb-ctx">{paragraphs(item["context"])}</div>' if item["context"] else ""
    # A pick that has a meaning says so on the page too, so the reviewer knows what it will do.
    meanings = "".join(f"<li>{html.escape(c[1])}: {html.escape(c[2])}</li>" for c in item["choices"] if len(c) == 3)
    legend = f'<ul class="fb-meaning">{meanings}</ul>' if meanings else ""
    return (f'<div class="fb" data-id="{item["id"]}" data-q="{title}" data-opts=\'{opts}\'>\n'
            f'  <div class="fb-head"><span class="fb-q">{title}</span>{badge}</div>\n'
            f'  {ctx}\n'
            f'  <div class="fb-chips"></div>\n'
            f'  {legend}\n'
            f'  <textarea class="fb-note" placeholder="Notes…" aria-label="Note: {title}"></textarea>\n'
            f'</div>')


def render(data, template):
    if not isinstance(data, dict):
        raise Invalid("the top level must be an object")
    known_keys(data, TOP, "top level")
    review_id = check_id(text(data, "id", "top level", required=True), "top level")
    title = one_line(text(data, "title", "top level", required=True))
    version = data.get("version", 1)
    if not isinstance(version, int) or isinstance(version, bool) or version < 1:
        raise Invalid('top level: "version" must be a whole number, 1 or more')
    questions = data.get("questions")
    if not isinstance(questions, list) or not questions:
        raise Invalid('"questions" must be a non-empty list')

    blocks, ids, section = [], set(), ""
    for number, raw in enumerate(questions, 1):
        where = f"question {number}"
        if not isinstance(raw, dict):
            raise Invalid(f"{where} must be an object")
        known_keys(raw, QUESTION, where)
        item = {
            "id": check_id(text(raw, "id", where, required=True), where),
            "question": one_line(text(raw, "question", where, required=True)),
            "context": text(raw, "context", where).replace("\r\n", "\n"),
            "badge": one_line(text(raw, "badge", where)),
            "choices": read_choices(raw.get("choices"), where),
        }
        if item["id"] in ids:
            raise Invalid(f'{where}: the id "{item["id"]}" is used twice')
        ids.add(item["id"])
        heading = one_line(text(raw, "section", where))
        if heading and heading != section:
            section = heading
            blocks.append(f"<h2>{html.escape(heading)}</h2>")
        blocks.append(widget(item))

    config = json.dumps({"key": f"promptback:{review_id}:v{version}", "title": title,
                         "closing": text(data, "closing", "top level")}, ensure_ascii=False)
    # Inside a <script> block only "<" can end it ("</script>", "<!--"); \u003c is the same
    # character to JSON.parse.
    config = config.replace("<", "\\u003c")
    intro = text(data, "intro", "top level").replace("\r\n", "\n")
    slots = {
        "TITLE": html.escape(title),
        "INTRO": f'<div class="sub">{paragraphs(intro)}</div>' if intro else "",
        "QUESTIONS": "\n".join(blocks),
        "TOTAL": str(len(questions)),
        "CONFIG": config,
    }
    # One pass with a function: inserted text is never scanned again, so a question that
    # says "{{CONFIG}}" or "\1" stays exactly that.
    return re.sub(r"\{\{([A-Z]+)\}\}", lambda m: slots[m.group(1)], template)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build a review page from a JSON file of questions.")
    parser.add_argument("questions", help="input JSON file")
    parser.add_argument("-o", "--output", required=True, help="HTML file to write")
    args = parser.parse_args(argv)

    try:
        with open(TEMPLATE, encoding="utf-8") as handle:
            template = handle.read()
        with open(args.questions, encoding="utf-8-sig") as handle:
            data = json.load(handle, object_pairs_hook=no_duplicate_keys)
    except Invalid as error:
        print(f"build_page: invalid: {error}", file=sys.stderr)
        return 1
    except (OSError, ValueError, RecursionError) as error:
        print(f"build_page: could not read: {error}", file=sys.stderr)
        return 2
    if os.path.exists(args.output) and os.path.samefile(args.output, args.questions):
        print("build_page: invalid: the output would overwrite the input", file=sys.stderr)
        return 1
    try:
        page = render(data, template)
    except Invalid as error:
        print(f"build_page: invalid: {error}", file=sys.stderr)
        return 1

    folder = os.path.dirname(os.path.abspath(args.output))
    temp = None
    try:
        fd, temp = tempfile.mkstemp(dir=folder, suffix=".tmp")
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(page)
        mask = os.umask(0)
        os.umask(mask)
        os.chmod(temp, 0o666 & ~mask)
        os.replace(temp, args.output)
    except OSError as error:
        if temp and os.path.exists(temp):
            os.unlink(temp)
        print(f"build_page: could not write: {error}", file=sys.stderr)
        return 2
    print(f"build_page: wrote {args.output} ({len(data['questions'])} questions)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
