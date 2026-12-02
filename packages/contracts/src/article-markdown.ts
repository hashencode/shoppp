import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { credentialFreeHttpsUrlSchema } from "./storefront-links";

export type ArticleMarkdownInline =
  | { kind: "text"; text: string }
  | { kind: "emphasis" | "strong"; children: ArticleMarkdownInline[] }
  | { kind: "link"; href: string; children: ArticleMarkdownInline[] };

export type ArticleMarkdownBlock =
  | { kind: "paragraph"; children: ArticleMarkdownInline[] }
  | { kind: "heading"; level: 2 | 3; children: ArticleMarkdownInline[] }
  | { kind: "list"; ordered: boolean; start: number; items: ArticleMarkdownBlock[][] };

type MarkdownNode = ReturnType<typeof fromMarkdown>["children"][number];
type InlineNode = Extract<MarkdownNode, { type: "paragraph" }>["children"][number];
type Failure = { ok: false; line: number; error: "unsupported" | "unsafe-link" | "limit" };
type ParsedArticleMarkdown =
  | Failure
  | {
      ok: true;
      blocks: ArticleMarkdownBlock[];
      ranges: { start: number; end: number }[];
      linkCount: number;
    };

const extensions = {
  extensions: [gfm({ singleTilde: false })],
  mdastExtensions: gfmFromMarkdown(),
};
const forbiddenCharacters =
  // eslint-disable-next-line no-control-regex -- The publishing contract rejects these control characters.
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u;

class MarkdownIssue extends Error {
  readonly line: number;
  readonly issue: Failure["error"];

  constructor(line: number, issue: Failure["error"]) {
    super(issue);
    this.line = line;
    this.issue = issue;
  }
}

/** Parse only the structures an Article can publish. Both previews and the shop use this tree. */
export function parseArticleMarkdown(source: string): ParsedArticleMarkdown {
  if (source.length > 64_000 || new TextEncoder().encode(source).byteLength > 64_000) {
    return { ok: false, line: 1, error: "limit" };
  }
  const invalid = source.search(forbiddenCharacters);
  if (invalid !== -1) {
    return {
      ok: false,
      line: source.slice(0, invalid).split(/\r\n|\r|\n/).length,
      error: "unsupported",
    };
  }
  let linkCount = 0;

  function inline(node: InlineNode): ArticleMarkdownInline {
    const line = node.position?.start.line ?? 1;
    switch (node.type) {
      case "text":
        if (forbiddenCharacters.test(node.value)) throw new MarkdownIssue(line, "unsupported");
        return { kind: "text", text: node.value };
      case "break":
        return { kind: "text", text: "\n" };
      case "strong":
      case "emphasis":
        return { kind: node.type, children: node.children.map(inline) };
      case "link": {
        // GFM also identifies bare domains and emails. Keep implicit links as literal prose;
        // only the author's explicit Markdown links and angle-bracket autolinks are actionable.
        const literal = source.slice(node.position?.start.offset, node.position?.end.offset);
        if (!literal.startsWith("[") && !literal.startsWith("<")) {
          return { kind: "text", text: literal };
        }
        if (!credentialFreeHttpsUrlSchema.safeParse(node.url).success) {
          throw new MarkdownIssue(line, "unsafe-link");
        }
        if (node.title || node.children.length === 0) throw new MarkdownIssue(line, "unsupported");
        if (++linkCount > 20 || node.url.length > 2_000) throw new MarkdownIssue(line, "limit");
        const children = node.children.map(inline);
        if (inlineLength(children) > 120) throw new MarkdownIssue(line, "limit");
        return { kind: "link", href: node.url, children };
      }
      default:
        throw new MarkdownIssue(line, "unsupported");
    }
  }

  function inlineLength(nodes: ArticleMarkdownInline[]): number {
    return nodes.reduce(
      (length, item) =>
        length + (item.kind === "text" ? item.text.length : inlineLength(item.children)),
      0,
    );
  }

  function textChildren(
    node: Extract<MarkdownNode, { type: "heading" | "paragraph" }>,
    max: number,
  ) {
    const children = node.children.map(inline);
    const length = inlineLength(children);
    if (!length) throw new MarkdownIssue(node.position?.start.line ?? 1, "unsupported");
    if (length > max) throw new MarkdownIssue(node.position?.start.line ?? 1, "limit");
    return children;
  }

  function block(node: MarkdownNode): ArticleMarkdownBlock {
    const line = node.position?.start.line ?? 1;
    switch (node.type) {
      case "heading":
        if (node.depth !== 2 && node.depth !== 3) throw new MarkdownIssue(line, "unsupported");
        return { kind: "heading", level: node.depth, children: textChildren(node, 200) };
      case "paragraph":
        return { kind: "paragraph", children: textChildren(node, 5_000) };
      case "list":
        if (node.children.length > 20) throw new MarkdownIssue(line, "limit");
        return {
          kind: "list",
          ordered: Boolean(node.ordered),
          start: node.start ?? 1,
          items: node.children.map((item) => {
            if (item.checked != null || !item.children.length)
              throw new MarkdownIssue(item.position?.start.line ?? line, "unsupported");
            return item.children.map(block);
          }),
        };
      default:
        throw new MarkdownIssue(line, "unsupported");
    }
  }

  try {
    const tree = fromMarkdown(source, extensions);
    if (tree.children.length > 40)
      throw new MarkdownIssue(tree.children[40]?.position?.start.line ?? 1, "limit");
    const blocks = tree.children.map(block);
    return {
      ok: true,
      blocks,
      ranges: tree.children.map(({ position }) => ({
        start: position!.start.offset!,
        end: position!.end.offset!,
      })),
      linkCount,
    };
  } catch (error) {
    if (error instanceof MarkdownIssue) return { ok: false, line: error.line, error: error.issue };
    if (error instanceof RangeError) return { ok: false, line: 1, error: "limit" };
    throw error;
  }
}
