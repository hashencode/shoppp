import { describe, expect, test } from "bun:test";
import {
  articleContentDocumentSchema,
  catalogReleaseContentRecordSchema,
  parseArticleMarkdown,
  publishableContentDocumentSchema,
  storefrontContentDocumentSchema,
} from "../src";

const markdown = (text: string) => ({ id: "section.writing", kind: "markdown" as const, text });

describe("Article Markdown", () => {
  test("keeps the source ranges, nesting, list start and explicit secure links", () => {
    const source =
      "## Linen 🧵\n\n3. **Wash** gently\n4. _Dry_ flat\n\n[Care](https://studio.example/care)";
    const parsed = parseArticleMarkdown(source);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw Error("Expected Markdown");
    expect(parsed.ranges.map(({ start, end }) => source.slice(start, end))).toEqual(
      source.split("\n\n"),
    );
    expect(parsed.linkCount).toBe(1);
    expect(parsed.blocks).toMatchObject([
      { kind: "heading", level: 2 },
      {
        kind: "list",
        ordered: true,
        start: 3,
        items: [
          [
            {
              kind: "paragraph",
              children: [
                { kind: "strong", children: [{ kind: "text", text: "Wash" }] },
                { kind: "text", text: " gently" },
              ],
            },
          ],
          [
            {
              kind: "paragraph",
              children: [
                { kind: "emphasis", children: [{ kind: "text", text: "Dry" }] },
                { kind: "text", text: " flat" },
              ],
            },
          ],
        ],
      },
      { kind: "paragraph", children: [{ kind: "link", href: "https://studio.example/care" }] },
    ]);
  });

  test("identifies the source line for unpublishable syntax, unsafe targets and text limits", () => {
    for (const unsupported of [
      "# Heading",
      "> Quote",
      "~~~\ncode\n~~~",
      "`code`",
      "<b>bold</b>",
      "![photo](https://images.example/p.jpg)",
      "- [x] task",
      "|A|B|\n|-|-|\n|1|2|",
      "~~struck~~",
    ]) {
      expect(parseArticleMarkdown("Intro\n\n" + unsupported)).toMatchObject({
        ok: false,
        line: 3,
        error: "unsupported",
      });
    }
    for (const href of [
      "/internal",
      "javascript:alert(1)",
      "http://shop.example",
      "https://u:p@shop.example/a",
    ]) {
      expect(parseArticleMarkdown("Intro\n\n[read](" + href + ")")).toMatchObject({
        ok: false,
        line: 3,
        error: "unsafe-link",
      });
    }
    expect(parseArticleMarkdown("## " + "a".repeat(201))).toMatchObject({
      ok: false,
      error: "limit",
    });
    expect(parseArticleMarkdown("**" + "x".repeat(5001) + "**")).toMatchObject({
      ok: false,
      error: "limit",
    });
    expect(parseArticleMarkdown("\\# Ordinary prose at foo@example.org")).toMatchObject({
      ok: true,
      linkCount: 0,
    });
  });

  test("enforces limits across old and Markdown sections and keeps page and policy contracts separate", () => {
    const old = { id: "section.old", kind: "paragraph" as const, text: "**literal text**" };
    const record = markdown("A **new** paragraph.");
    expect(articleContentDocumentSchema.parse([old, record])).toEqual([old, record]);
    expect(publishableContentDocumentSchema.safeParse([record]).success).toBe(false);
    expect(storefrontContentDocumentSchema.safeParse([record]).success).toBe(false);
    const link = {
      id: "section.link",
      kind: "link",
      link: {
        label: "Studio",
        target: { kind: "external", url: "https://example.test" },
        targetBehavior: "new-window",
      },
    };
    expect(
      articleContentDocumentSchema.safeParse([
        link,
        markdown("[x](https://example.test) ".repeat(20)),
      ]).success,
    ).toBe(false);
    expect(
      articleContentDocumentSchema.safeParse([old, markdown(Array(40).fill("**a**").join("\n\n"))])
        .success,
    ).toBe(false);
    expect(articleContentDocumentSchema.safeParse([old, { ...record, id: old.id }]).success).toBe(
      false,
    );
    expect(articleContentDocumentSchema.safeParse([markdown("   ")]).success).toBe(false);
    const released = {
      id: "article.notes",
      kind: "article",
      route: "/magazine/notes",
      title: "Notes",
      version: 1,
      slug: "notes",
      digest: "a".repeat(64),
      payload: { sections: [old, record] },
    };
    expect(catalogReleaseContentRecordSchema.safeParse(released).success).toBe(true);
    expect(catalogReleaseContentRecordSchema.safeParse({ ...released, kind: "page" }).success).toBe(
      false,
    );
    expect(
      catalogReleaseContentRecordSchema.safeParse({ ...released, kind: "policy" }).success,
    ).toBe(false);
    expect(
      catalogReleaseContentRecordSchema.safeParse({ ...released, payload: { sections: [] } })
        .success,
    ).toBe(true);
  });
});
