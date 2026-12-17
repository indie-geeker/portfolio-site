import rss from "@astrojs/rss";
import { getVisibleBlogPosts } from "../data/content-queries";
import { getPublicSiteSettings } from "../lib/server/settings";

export const prerender = false;

export async function GET(context) {
  const settings = getPublicSiteSettings();
  const blog = settings.modules.blog ? await getVisibleBlogPosts() : [];
  return rss({
    title: `${settings.profile.brandZh} / ${settings.profile.brandEn}`,
    description: settings.profile.heroSummaryZh,
    site: context.site,
    stylesheet: "/rss/feed.xsl",
    items: blog.map((post) => ({
      title: post.data.title,
      pubDate: post.data.publishDate,
      description: post.data.description || "",
      link: `/zh/blog/${post.slug.split("/").map(encodeURIComponent).join("/")}`,
    })),
  });
}
