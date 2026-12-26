"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { ToolSlug } from "@/lib/tools/registry";

/** Each tool is its own chunk: a visitor downloads only the one they open. Still prerendered to HTML. */
const COMPONENTS: Record<ToolSlug, ComponentType> = {
  "website-checker": dynamic(() => import("./website-checker")),
  "ai-seo-kit": dynamic(() => import("./ai-seo-kit")),
  "ai-website-battle": dynamic(() => import("./ai-website-battle")),
  "seo-growth-kit": dynamic(() => import("./seo-growth-kit")),
  "ai-visibility-checker": dynamic(() => import("./ai-visibility-checker")),
  "ai-file-checker": dynamic(() => import("./ai-file-checker")),
  "ai-files-checker": dynamic(() => import("./ai-files-checker")),
  "link-preview-checker": dynamic(() => import("./link-preview-checker")),
  "redirect-checker": dynamic(() => import("./redirect-checker")),
  "email-domain-checker": dynamic(() => import("./email-domain-checker")),
  "meta-tag-generator": dynamic(() => import("./meta-tag-generator")),
  "robots-txt-generator": dynamic(() => import("./robots-txt-generator")),
  "llms-txt-generator": dynamic(() => import("./llms-txt-generator")),
  "faq-schema-generator": dynamic(() => import("./faq-schema-generator")),
  "utm-link-builder": dynamic(() => import("./utm-link-builder")),
  "copy-checker": dynamic(() => import("./copy-checker")),
  "launch-checklist": dynamic(() => import("./launch-checklist")),
  "sitemap-generator": dynamic(() => import("./sitemap-generator")),
  "schema-generator": dynamic(() => import("./schema-generator")),
  "share-image-maker": dynamic(() => import("./share-image-maker")),
  "legal-page-starter": dynamic(() => import("./legal-page-starter")),
  "slug-cleaner": dynamic(() => import("./slug-cleaner")),
  "launch-post-writer": dynamic(() => import("./launch-post-writer")),
  "launch-date-planner": dynamic(() => import("./launch-date-planner")),
  "pricing-copy-checker": dynamic(() => import("./pricing-copy-checker")),
  "keyword-density-checker": dynamic(() => import("./keyword-density-checker")),
  "robots-txt-tester": dynamic(() => import("./robots-txt-tester")),
  "qr-code-generator": dynamic(() => import("./qr-code-generator")),
  "headline-analyzer": dynamic(() => import("./headline-analyzer")),
  "email-subject-tester": dynamic(() => import("./email-subject-tester")),
  "startup-name-generator": dynamic(() => import("./startup-name-generator")),
  "social-image-sizes": dynamic(() => import("./social-image-sizes")),
  "password-generator": dynamic(() => import("./password-generator")),
  "saas-metrics-calculator": dynamic(() => import("./saas-metrics-calculator")),
  "launch-time-converter": dynamic(() => import("./launch-time-converter")),
  "launch-countdown": dynamic(() => import("./launch-countdown")),
  "hashtag-generator": dynamic(() => import("./hashtag-generator")),
  "json-formatter": dynamic(() => import("./json-formatter")),
  "favicon-generator": dynamic(() => import("./favicon-generator")),
  "color-contrast-checker": dynamic(() => import("./color-contrast-checker")),
  "case-converter": dynamic(() => import("./case-converter")),
  "base64-tool": dynamic(() => import("./base64-tool")),
};

export function ToolRunner({ slug }: { slug: ToolSlug }) {
  const Tool = COMPONENTS[slug];
  return <Tool />;
}