import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import rehypeHighlight from "rehype-highlight";
import rehypeStringify from "rehype-stringify";
import { visit } from "unist-util-visit";
import type { Root, Element } from "hast";
import { existsSync } from "node:fs";
import type { ArticleInput } from "../content/article";
import { relativePath, assetForArticle, assetFile } from "./assets";
export async function renderMarkdownBody(
  options: {
    body: string;
    assetMap: Record<string, string>;
    cover?: string | null;
    hasAsset: (id: string) => boolean;
  },
  preview = false,
) {
  const issues: string[] = [],
    warnings: string[] = [],
    ids = new Set<string>();
  function resolveImage(source: string) {
    if (/^https:\/\//i.test(source)) return source;
    try {
      const path = relativePath(source);
      const id = options.assetMap[path];
      if (!id || !options.hasAsset(id) || !existsSync(assetFile(id))) {
        issues.push(`缺少图片：${path}`);
        return "";
      }
      ids.add(id);
      return preview ? `/api/admin/assets/${id}` : `/media/${id}`;
    } catch {
      issues.push(`图片路径不受支持：${source}`);
      return "";
    }
  }
  const result = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(() => (tree: import("mdast").Root) => {
      visit(tree, "text", (node) => {
        if (/\[\[[^\]]+\]\]/.test(node.value))
          warnings.push("Obsidian 双链暂不支持，请改为普通链接");
        if (/\$[^$\n]+\$/.test(node.value))
          warnings.push("数学公式暂显示为原文");
      });
    })
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(() => (tree: Root) => {
      visit(tree, "element", (node: Element) => {
        if (
          ["script", "iframe", "object", "embed", "style"].includes(
            node.tagName,
          ) ||
          Object.keys(node.properties).some((k) => /^on/i.test(k))
        )
          warnings.push("已移除不安全的 HTML 内容");
        if (node.tagName === "img") {
          if (node.properties.srcSet)
            issues.push("图片 srcset 暂不支持，请改用普通图片");
          node.properties.src = resolveImage(String(node.properties.src || ""));
        }
        if (node.tagName === "a") {
          const href = String(node.properties.href || "");
          if (/^\s*(javascript|data|vbscript):/i.test(href))
            warnings.push("已移除不安全链接");
          else if (href && !/^(https?:|mailto:|\/|#)/i.test(href))
            issues.push(`请将文章链接改为完整网址或站内绝对路径：${href}`);
        }
        if (
          node.tagName === "code" &&
          (node.properties.className as string[] | undefined)?.includes(
            "language-mermaid",
          )
        )
          warnings.push("Mermaid 暂显示为代码");
      });
    })
    .use(rehypeSanitize)
    .use(rehypeHighlight, { detect: false, ignoreMissing: true })
    .use(rehypeStringify)
    .process(options.body);
  if (options.cover) {
    if (!options.hasAsset(options.cover) || !existsSync(assetFile(options.cover)))
      issues.push("封面图片不存在");
    else ids.add(options.cover);
  }
  return {
    html: String(result),
    issues: [...new Set(issues)],
    warnings: [...new Set(warnings)],
    assetIds: [...ids],
  };
}

export async function renderMarkdown(
  data: ArticleInput,
  articleId: string,
  preview = false,
) {
  return renderMarkdownBody(
    {
      body: data.body,
      assetMap: data.assetMap,
      cover: data.cover,
      hasAsset: (id) => Boolean(assetForArticle(id, articleId)),
    },
    preview,
  );
}
