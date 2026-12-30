import Link from "fumadocs-core/link";
import type { LinkProps } from "fumadocs-core/link";
import { Card as BaseCard } from "fumadocs-ui/components/card";
import type { CardProps } from "fumadocs-ui/components/card";
import { DocsBody } from "fumadocs-ui/layouts/docs/page";
import defaultMdxComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";

import { withBase } from "@/lib/base";

// Page content is an island of its own, outside the provider: its links get the base here.
const ContentLink = ({ href, ...props }: LinkProps) => (
  <Link href={href === undefined ? undefined : withBase(href)} {...props} />
);

const Card = ({ href, ...props }: CardProps) => (
  <BaseCard href={href === undefined ? undefined : withBase(href)} {...props} />
);

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    Card,
    a: ContentLink,
    ...components,
  } satisfies MDXComponents;
}

// for the Fumadocs integration, `wrapper` gives the content its prose styles
export default getMDXComponents({ wrapper: DocsBody });
