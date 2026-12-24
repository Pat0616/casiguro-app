// Catalog options: option groups with one price per offered combination (mirrors backend/utils/catalogPricing.js).
// A legacy item (flat variants, no option groups) behaves as a single group called "Option".
import type { CatalogItem, CatalogItemVariant, CatalogOptionGroup, SizePrice, SizeQuantity } from "@/types";
import { formatCurrency } from "@/lib/utils";

export const OPTION_SEPARATOR = " · ";
export const LEGACY_GROUP = "Option";
export const MAX_OPTION_GROUPS = 4;

/** Units offered in the catalog editor (any short text is accepted). Blank = per piece. */
export const UNIT_SUGGESTIONS = ["pc", "set", "pack", "box", "sheet", "page", "ream", "sqft", "meter", "inch", "job"];

/** Sizes offered by the size breakdown input, in display order. Custom sizes can be typed too. */
export const SHIRT_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];

export type OptionPicks = Record<string, string>;

export function optionGroupsOf(item: Pick<CatalogItem, "optionGroups" | "variants">): CatalogOptionGroup[] {
  if (item.optionGroups && item.optionGroups.length > 0) return item.optionGroups;
  const variants = item.variants || [];
  return variants.length ? [{ name: LEGACY_GROUP, values: variants.map((v) => v.name) }] : [];
}

export function variantOptions(item: Pick<CatalogItem, "optionGroups">, variant: CatalogItemVariant): OptionPicks {
  if (item.optionGroups && item.optionGroups.length > 0) return variant.options || {};
  return { [LEGACY_GROUP]: variant.name };
}

export function hasOptions(item: Pick<CatalogItem, "variants">): boolean {
  return (item.variants || []).length > 0;
}

function matches(item: CatalogItem, variant: CatalogItemVariant, picks: OptionPicks, groups: CatalogOptionGroup[]) {
  const options = variantOptions(item, variant);
  return groups.every((group) => !picks[group.name] || options[group.name] === picks[group.name]);
}

/** Variants still possible with the picks made in the groups before `groupIndex`. */
function candidates(item: CatalogItem, groupIndex: number, picks: OptionPicks) {
  const groups = optionGroupsOf(item);
  const earlier = groups.slice(0, groupIndex);
  return (item.variants || []).filter((variant) => matches(item, variant, picks, earlier));
}

/** Values of group `groupIndex` that are offered together with the earlier picks (in the group's order). */
export function availableValues(item: CatalogItem, groupIndex: number, picks: OptionPicks): string[] {
  const groups = optionGroupsOf(item);
  const group = groups[groupIndex];
  if (!group) return [];
  const offered = new Set(candidates(item, groupIndex, picks).map((variant) => variantOptions(item, variant)[group.name]));
  return group.values.filter((value) => offered.has(value));
}

/** Drops picks that are no longer offered after an earlier change, and fills groups that have only one choice left. */
export function normalizePicks(item: CatalogItem, picks: OptionPicks): OptionPicks {
  const groups = optionGroupsOf(item);
  const next: OptionPicks = {};
  groups.forEach((group, index) => {
    const values = availableValues(item, index, next);
    if (picks[group.name] && values.includes(picks[group.name])) next[group.name] = picks[group.name];
    else if (values.length === 1) next[group.name] = values[0];
  });
  return next;
}

/** The variant chosen by a full set of picks, or undefined while a group is still open. */
export function findVariant(item: CatalogItem, picks: OptionPicks): CatalogItemVariant | undefined {
  const groups = optionGroupsOf(item);
  if (groups.length === 0 || groups.some((group) => !picks[group.name])) return undefined;
  return (item.variants || []).find((variant) => matches(item, variant, picks, groups));
}

/** Price of `value` in group `groupIndex` if picking it settles the price (all other groups already picked). */
export function priceIfPicked(item: CatalogItem, groupIndex: number, value: string, picks: OptionPicks): number | undefined {
  const groups = optionGroupsOf(item);
  const trial = { ...picks, [groups[groupIndex].name]: value };
  return findVariant(item, normalizePicks(item, trial))?.price;
}

/** "₱25.00" or "₱25.00 – ₱85.00" */
export function priceRangeLabel(item: CatalogItem): string {
  const variants = item.variants || [];
  const prices = variants.length
    ? variants.flatMap((v) => (v.sizePrices?.length ? v.sizePrices.map((p) => p.price) : [v.price]))
    : (item.sizePrices || []).map((p) => p.price);
  if (prices.length === 0) return formatCurrency(item.basePrice);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatCurrency(min) : `${formatCurrency(min)} – ${formatCurrency(max)}`;
}

/** "₱250.00", or "From ₱250.00" when the option's sizes have different prices */
export function variantPriceLabel(variant: CatalogItemVariant): string {
  const prices = (variant.sizePrices || []).map((p) => p.price);
  if (prices.length > 1 && Math.max(...prices) !== Math.min(...prices)) return `From ${formatCurrency(Math.min(...prices))}`;
  return formatCurrency(variant.price);
}

/** A saved line whose price differs from the catalog (with size prices: any size differs from its recorded catalog price). */
export function savedLineAdjusted(line: { isCustom: boolean; basePrice: number; finalUnitPrice: number; sizeBreakdown?: SizeQuantity[] | null }): boolean {
  if (line.isCustom) return false;
  const priced = (line.sizeBreakdown || []).filter((s) => s.unitPrice != null && s.basePrice != null);
  if (priced.length) return priced.some((s) => Math.abs((s.unitPrice as number) - (s.basePrice as number)) > 0.001);
  return line.basePrice > 0 && Math.abs(line.finalUnitPrice - line.basePrice) > 0.001;
}

/** Unit price text of a saved line: "Per size" when its sizes have different prices. */
export function savedUnitPriceLabel(line: { finalUnitPrice: number; sizeBreakdown?: SizeQuantity[] | null }): string {
  const prices = new Set((line.sizeBreakdown || []).filter((s) => s.unitPrice != null).map((s) => Math.round((s.unitPrice as number) * 100)));
  return prices.size > 1 ? "Per size" : formatCurrency(line.finalUnitPrice);
}

/** "per sqft", "" for per piece */
export function perUnit(unit?: string | null): string {
  return unit && unit !== "pc" ? `per ${unit}` : "";
}

/** "18 sqft", "50 pcs", "1 pc" */
export function formatQuantity(quantity: number, unit?: string | null): string {
  const u = unit || "pc";
  if (u === "pc") return `${quantity} ${quantity === 1 ? "pc" : "pcs"}`;
  return `${quantity} ${u}`;
}

export function sizeTotal(sizes?: SizeQuantity[] | null): number {
  return (sizes || []).reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);
}

/** Keeps only sizes with a name and a quantity, for sending to the API (null when nothing is filled). */
export function cleanSizes(sizes?: SizeQuantity[] | null): SizeQuantity[] | null {
  const kept = (sizes || [])
    .filter((s) => s.size.trim() && Number(s.quantity) > 0)
    .map((s) => {
      const entry: SizeQuantity = { size: s.size.trim(), quantity: Number(s.quantity) };
      if (s.unitPrice != null) entry.unitPrice = s.unitPrice;
      return entry;
    });
  return kept.length ? kept : null;
}

/** "S 5 × ₱250.00 · L 4 × ₱270.00" ("S 10" for sizes saved before size prices existed) */
export function sizeSummary(sizes?: SizeQuantity[] | null): string {
  return (sizes || [])
    .filter((s) => s.quantity > 0)
    .map((s) => (s.unitPrice != null ? `${s.size} ${s.quantity} × ${formatCurrency(s.unitPrice)}` : `${s.size} ${s.quantity}`))
    .join(OPTION_SEPARATOR);
}

/** Error text when a filled breakdown doesn't add up to the line quantity, else null. */
export function sizeMismatch(sizes: SizeQuantity[] | null | undefined, quantity: number): string | null {
  const filled = cleanSizes(sizes);
  if (!filled) return null;
  const total = sizeTotal(filled);
  return total === quantity ? null : `Sizes add up to ${total}, but the quantity is ${quantity}.`;
}

// ---------- size prices (apparel) ----------

/** The catalog price of each size for the picked option (or the item itself when it has no options); null = not priced per size. */
export function sizePricesFor(item: CatalogItem | undefined, variantName?: string | null): SizePrice[] | null {
  if (!item || !item.usesSizes) return null;
  if (variantName) return (item.variants || []).find((v) => v.name === variantName)?.sizePrices || null;
  if ((item.variants || []).length > 0) return null;
  return item.sizePrices && item.sizePrices.length ? item.sizePrices : null;
}

/** The lowest price of a size price list. */
export function lowestSizePrice(prices: SizePrice[]): number {
  return Math.min(...prices.map((p) => p.price));
}

export interface SizedLine {
  quantity: number;
  finalUnitPrice: number;
  basePrice: number;
  isCustom: boolean;
  productServiceId?: string | null;
  sizeBreakdown?: SizeQuantity[] | null;
  /** The catalog's size prices for this line's option (null = any size, priced at the line price) */
  sizePrices?: SizePrice[] | null;
}

const cents = (n: number) => Math.round(n * 100);

/** True when at least one size has a quantity: the sizes then decide the line's quantity and amount. */
export function hasSizes(line: Pick<SizedLine, "sizeBreakdown">): boolean {
  return sizeTotal(line.sizeBreakdown) > 0;
}

/** Price of one size: its own price, else the catalog price of that size, else the line's unit price. */
export function sizeUnitPrice(entry: SizeQuantity, line: Pick<SizedLine, "finalUnitPrice" | "sizePrices">): number {
  if (entry.unitPrice != null) return entry.unitPrice;
  const catalog = line.sizePrices?.find((p) => p.size.toLowerCase() === entry.size.toLowerCase());
  return catalog ? catalog.price : line.finalUnitPrice;
}

/** Catalog price of one size: recorded on the line, else from the catalog, else the line's base price (custom lines: none). */
export function sizeBasePrice(entry: SizeQuantity, line: SizedLine): number | undefined {
  if (line.isCustom || !line.productServiceId) return undefined;
  if (entry.basePrice != null) return entry.basePrice;
  const catalog = line.sizePrices?.find((p) => p.size.toLowerCase() === entry.size.toLowerCase());
  return catalog ? catalog.price : line.basePrice;
}

/** Applies a size breakdown to a line: with sizes filled, quantity = their sum and the amount = Σ qty × size price. */
export function withSizes<T extends SizedLine & { subtotal: number }>(line: T, sizes: SizeQuantity[] | null): T {
  const next = { ...line, sizeBreakdown: sizes };
  const filled = (sizes || []).filter((s) => s.quantity > 0);
  if (filled.length === 0) return { ...next, subtotal: cents(next.quantity * next.finalUnitPrice) / 100 };
  const quantity = sizeTotal(filled);
  const subtotalCents = filled.reduce((sum, s) => sum + s.quantity * cents(sizeUnitPrice(s, line)), 0);
  return { ...next, quantity, subtotal: subtotalCents / 100, finalUnitPrice: Math.round(subtotalCents / quantity) / 100 };
}

/** Line amount (sizes included). */
export function lineSubtotal(line: SizedLine): number {
  if (!hasSizes(line)) return cents(line.quantity * line.finalUnitPrice) / 100;
  return (line.sizeBreakdown || []).filter((s) => s.quantity > 0).reduce((sum, s) => sum + s.quantity * cents(sizeUnitPrice(s, line)), 0) / 100;
}

/** True when the sizes are not all at one price (the unit price column then shows "various"). */
export function sizesVary(line: SizedLine): boolean {
  const prices = new Set((line.sizeBreakdown || []).filter((s) => s.quantity > 0).map((s) => cents(sizeUnitPrice(s, line))));
  return prices.size > 1;
}

/** A catalog line whose price (or any size's price) differs from the catalog: needs a price adjustment reason. */
export function lineAdjusted(line: SizedLine): boolean {
  if (line.isCustom || !line.productServiceId) return false;
  if (!hasSizes(line)) return Math.abs(line.finalUnitPrice - line.basePrice) > 0.001;
  return (line.sizeBreakdown || []).some((s) => {
    if (s.quantity <= 0) return false;
    const base = sizeBasePrice(s, line);
    return base != null && Math.abs(sizeUnitPrice(s, line) - base) > 0.001;
  });
}
