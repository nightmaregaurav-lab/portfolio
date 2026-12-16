import type { Metadata } from "next";
import {
  BlogsConfig,
  CoreConfig,
  GalleryConfig,
  NavigationConfig,
  ProjectsConfig,
} from "@/configuration";
import { getActiveSlug } from "@/lib/slugs";

const SLUGS_BY_ROUTE: Record<
  string,
  { slugs: { slug: string; isActive: boolean }[] }[]
> = {
  blogs: BlogsConfig.posts,
  gallery: GalleryConfig.categories,
  projects: ProjectsConfig.projects,
};

export function getSiteName() {
  return (
    CoreConfig.websiteName?.trim() || CoreConfig.fullName?.trim() || "Portfolio"
  );
}

export function getAuthorName() {
  return CoreConfig.fullName?.trim() || getSiteName();
}

export function getSiteDescription() {
  return CoreConfig.seoDescription?.trim() || "A personal portfolio website.";
}

export function truncateDescription(text: string): string {
  if (text.length <= 160) return text;
  return `${text.slice(0, 157)}...`;
}

export function getTwitterHandle() {
  const twitterSocial = NavigationConfig.socials.find((s) =>
    /twitter\.com|x\.com/i.test(s.url),
  );
  if (twitterSocial) {
    const match = twitterSocial.url.match(/(?:twitter\.com|x\.com)\/([^/]+)/);
    if (match) return `@${match[1]}`;
  }

  return undefined;
}

type PageMetadataOptions = {
  title: string;
  description?: string;
  path: string;
  image?: string;
  keywords?: string[];
  type?: "website" | "article";
  publishedTime?: string;
  section?: string;
  tags?: string[];
};

export function getSiteUrl() {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://localhost:3000";
  return new URL(siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`);
}

export function getCanonicalUrl(path: string) {
  const siteUrl = getSiteUrl();
  if (!siteUrl) return undefined;

  const segments = path.split("/").filter(Boolean);
  const route = segments[0];
  const slug = segments[1];

  if (route && slug) {
    const entities = SLUGS_BY_ROUTE[route];
    const entity = entities?.find((item) =>
      item.slugs.some((itemSlug) => itemSlug.slug === slug),
    );
    const activeSlug = entity ? getActiveSlug(entity.slugs) : undefined;

    if (activeSlug) {
      segments[1] = activeSlug;
    }
  }

  const canonicalPath = `/${segments.join("/")}${path.endsWith("/") ? "/" : ""}`;
  return new URL(canonicalPath.replace(/^\/+/, ""), siteUrl).toString();
}

export function getAbsoluteUrl(pathOrUrl: string) {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }

  return getCanonicalUrl(pathOrUrl) || pathOrUrl;
}

export function createPageMetadata({
  title,
  description,
  path,
  image,
  keywords,
  type = "website",
  publishedTime,
  section,
  tags,
}: PageMetadataOptions): Metadata {
  const canonical = getCanonicalUrl(path);
  const imageUrl = getAbsoluteUrl(image || "/favicon.ico");
  const siteName = getSiteName();
  const authorName = getAuthorName();
  const resolvedDescription = truncateDescription(
    description?.trim() || getSiteDescription(),
  );

  const coreKeywords = CoreConfig.seoKeywords || [];
  const resolvedKeywords = keywords
    ? [...keywords, ...coreKeywords]
    : coreKeywords;

  return {
    title,
    description: resolvedDescription,
    keywords: resolvedKeywords,
    authors: [{ name: authorName }],
    alternates: canonical
      ? {
          canonical,
          languages: { en: canonical },
        }
      : undefined,
    openGraph: {
      type,
      url: canonical,
      title,
      description: resolvedDescription,
      siteName,
      locale: "en_US",
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
      ...(type === "article"
        ? {
            publishedTime,
            section,
            tags,
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      ...(getTwitterHandle()
        ? { site: getTwitterHandle(), creator: getTwitterHandle() }
        : {}),
      title,
      description: resolvedDescription,
      images: [{ url: imageUrl, alt: resolvedDescription }],
    },
    robots: { index: true, follow: true },
  };
}
