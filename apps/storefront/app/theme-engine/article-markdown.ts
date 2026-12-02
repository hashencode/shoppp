import {
  parseArticleMarkdown,
  type ArticleMarkdownBlock,
  type ArticleMarkdownInline,
} from "@shoppp/contracts";
import { computed, defineComponent, h, type VNode } from "vue";

function renderInline(node: ArticleMarkdownInline): VNode | string {
  if (node.kind === "text") return node.text;
  const children = node.children.map(renderInline);
  if (node.kind === "link") return h("a", { href: node.href }, children);
  return h(node.kind === "strong" ? "strong" : "em", children);
}

function renderBlock(block: ArticleMarkdownBlock): VNode {
  if (block.kind === "list") {
    return h(
      block.ordered ? "ol" : "ul",
      block.ordered && block.start !== 1 ? { start: block.start } : {},
      block.items.map((item) => h("li", item.map(renderBlock))),
    );
  }
  const tag = block.kind === "paragraph" ? "p" : `h${block.level}`;
  return h(tag, block.children.map(renderInline));
}

export const ArticleMarkdown = defineComponent({
  props: { text: { type: String, required: true } },
  setup(props) {
    const parsed = computed(() => parseArticleMarkdown(props.text));
    return () =>
      parsed.value.ok
        ? h("div", { class: "released-content__markdown" }, parsed.value.blocks.map(renderBlock))
        : null;
  },
});
