import { catalogRelease } from "../generated/catalog";

export const notFoundStoreName = catalogRelease.site.name.trim() || "Shoppp";
export const notFoundTitle = `Page not found | ${notFoundStoreName}`;
