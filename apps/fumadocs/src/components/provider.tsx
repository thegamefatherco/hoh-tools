import { navigate } from "astro:transitions/client";
import { RootProvider } from "fumadocs-ui/provider/astro";
import type { ComponentProps, ReactNode } from "react";

import SearchDialog from "@/components/search";
import { withBase } from "@/lib/base";

export interface ProviderProps {
  /** `Astro.url.pathname` */
  pathname: string;
  /** `Astro.params` */
  params: Record<string, string | undefined>;
  children?: ReactNode;
}

/** Links of the layouts, such as the logo's "/", with the site's base. */
const BaseLink = ({
  href,
  prefetch: _prefetch,
  ...props
}: ComponentProps<"a"> & { prefetch?: boolean }) => (
  <a href={href === undefined ? undefined : withBase(href)} {...props} />
);

const COMPONENTS = { Link: BaseLink };

export function Provider({ pathname, params, children }: ProviderProps) {
  return (
    <RootProvider
      components={COMPONENTS}
      pathname={pathname}
      params={params}
      navigate={navigate}
      search={{ SearchDialog }}
    >
      {children}
    </RootProvider>
  );
}
