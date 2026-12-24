import { Fragment, useState } from "react";
import { ChevronsRight, Layers, Plus, Shirt, X } from "lucide-react";
import type { CatalogItemVariant, CatalogOptionGroup, SizePrice } from "@/types";
import PriceInput from "@/components/ui/PriceInput";
import { cn } from "@/lib/utils";
import { MAX_OPTION_GROUPS, OPTION_SEPARATOR, SHIRT_SIZES, UNIT_SUGGESTIONS } from "@/lib/catalogOptions";

export interface PricingValue {
  basePrice: number;
  optionGroups: CatalogOptionGroup[];
  /** Offered combinations only; `options` has a value for every group */
  variants: CatalogItemVariant[];
  unit: string | null;
  usesSizes: boolean;
  /** Size columns of the price grid (editor only; what is saved is each combination's sizePrices) */
  sizes: string[];
  /** Size prices of an apparel item without options */
  sizePrices: SizePrice[] | null;
}

interface PricingEditorProps {
  value: PricingValue;
  onChange: (value: PricingValue) => void;
}

const inputCls =
  "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500";

/** Every combination of the groups' values (cartesian product), in group order. */
function allCombos(groups: CatalogOptionGroup[]): Record<string, string>[] {
  return groups.reduce<Record<string, string>[]>(
    (acc, group) => acc.flatMap((combo) => group.values.map((value) => ({ ...combo, [group.name]: value }))),
    [{}]
  );
}

const comboKey = (groups: CatalogOptionGroup[], options: Record<string, string>) => groups.map((g) => options[g.name]).join("\u0001");
const comboName = (groups: CatalogOptionGroup[], options: Record<string, string>) => groups.map((g) => options[g.name]).join(OPTION_SEPARATOR);

const MAX_SIZES = 12;
const sameSize = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Size columns for an item: the sizes it already prices (usual order first), or the usual shirt sizes. */
function sizeColumns(variants: CatalogItemVariant[], sizePrices?: SizePrice[] | null): string[] {
  const used: string[] = [];
  for (const entry of [...variants.flatMap((v) => v.sizePrices || []), ...(sizePrices || [])]) {
    if (!used.some((s) => sameSize(s, entry.size))) used.push(entry.size);
  }
  if (used.length === 0) return [...SHIRT_SIZES];
  const rank = (size: string) => {
    const index = SHIRT_SIZES.findIndex((s) => sameSize(s, size));
    return index < 0 ? 100 : index;
  };
  return used.sort((a, b) => rank(a) - rank(b));
}

/** Every listed size at one price (used when sizes are switched on, or a combination is first offered) */
const allSizesAt = (sizes: string[], price: number): SizePrice[] => sizes.map((size) => ({ size, price }));

/** A combination's price is its lowest size price */
const lowest = (sizePrices: SizePrice[]) => (sizePrices.length ? Math.min(...sizePrices.map((p) => p.price)) : 0);

/**
 * Old items have flat options (name + price). The editor shows them as one group "Option" so they can be extended;
 * saving keeps the same option names, so existing quotation and order lines still match.
 */
export function toPricingValue(item: {
  basePrice: number;
  optionGroups?: CatalogOptionGroup[];
  variants?: CatalogItemVariant[];
  unit?: string | null;
  usesSizes?: boolean;
  sizePrices?: SizePrice[] | null;
}): PricingValue {
  const variants = item.variants || [];
  const shared = {
    basePrice: item.basePrice,
    unit: item.unit || null,
    usesSizes: Boolean(item.usesSizes),
    sizes: sizeColumns(variants, item.sizePrices),
    sizePrices: item.sizePrices || null,
  };
  if (item.optionGroups && item.optionGroups.length > 0) {
    return { ...shared, optionGroups: item.optionGroups, variants };
  }
  if (variants.length === 0) {
    return { ...shared, optionGroups: [], variants: [] };
  }
  return {
    ...shared,
    optionGroups: [{ name: "Option", values: variants.map((v) => v.name) }],
    variants: variants.map((v) => ({ name: v.name, price: v.price, options: { Option: v.name }, sizePrices: v.sizePrices })),
  };
}

/** Problems to fix before saving, or null. */
export function pricingProblem(value: PricingValue): string | null {
  const names = new Set<string>();
  for (const [index, group] of value.optionGroups.entries()) {
    const name = group.name.trim();
    if (!name) return `Name option group #${index + 1} (e.g. "Print area" or "Size").`;
    if (names.has(name.toLowerCase())) return `Option group "${name}" is listed twice.`;
    names.add(name.toLowerCase());
    if (group.values.length === 0) return `Add at least one choice to "${name}", or remove the group.`;
  }
  if (value.optionGroups.length > 0) {
    if (value.variants.length === 0) return "Mark at least one combination as offered and give it a price.";
    if (value.usesSizes) {
      for (const v of value.variants) {
        const label = comboName(value.optionGroups, v.options || {});
        if (!v.sizePrices || v.sizePrices.length === 0) return `Set at least one size price for "${label}", or mark it as not offered.`;
        const unpriced = v.sizePrices.find((p) => !(p.price > 0));
        if (unpriced) return `Set the ${unpriced.size} price for "${label}", or remove that size.`;
      }
    } else {
      const unpriced = value.variants.find((v) => !(v.price > 0));
      if (unpriced) return `Set a price for "${comboName(value.optionGroups, unpriced.options || {})}", or mark it as not offered.`;
    }
  } else if (value.usesSizes) {
    if (!value.sizePrices || value.sizePrices.length === 0) return "Set a price for at least one size.";
    const unpriced = value.sizePrices.find((p) => !(p.price > 0));
    if (unpriced) return `Set the ${unpriced.size} price, or remove that size.`;
  }
  if (value.usesSizes && value.sizes.length === 0) return "Add at least one size.";
  return null;
}

/** The value to save: size prices only for sizes still listed, and each combination's price = its lowest size price. */
export function pricingForSave(value: PricingValue): PricingValue {
  if (!value.usesSizes) {
    return { ...value, sizePrices: null, variants: value.variants.map(({ sizePrices: _sizes, ...v }) => v) };
  }
  const keep = (list?: SizePrice[] | null) => (list || []).filter((p) => value.sizes.some((s) => sameSize(s, p.size)));
  if (value.optionGroups.length === 0) {
    const sizePrices = keep(value.sizePrices);
    return { ...value, sizePrices, basePrice: lowest(sizePrices) };
  }
  return {
    ...value,
    sizePrices: null,
    variants: value.variants.map((v) => {
      const sizePrices = keep(v.sizePrices);
      return { ...v, sizePrices, price: lowest(sizePrices) };
    }),
  };
}

// Catalog editor: unit, shirt sizes, and either one price or option groups with a price per offered combination.
// One group → a simple list. Two or more → a grid: rows are the combinations of the first groups, columns the choices
// of the last group; an empty cell means that combination isn't offered (e.g. "Front only" has no "A4 & A3").
export default function PricingEditor({ value, onChange }: PricingEditorProps) {
  const { optionGroups: groups, variants } = value;
  const [draftValues, setDraftValues] = useState<Record<number, string>>({});
  const [editingChip, setEditingChip] = useState<{ group: number; index: number; text: string } | null>(null);
  const [draftSize, setDraftSize] = useState("");

  const set = (patch: Partial<PricingValue>) => onChange({ ...value, ...patch });
  const withNames = (gs: CatalogOptionGroup[], vs: CatalogItemVariant[]) =>
    vs.map((v) => ({ ...v, name: comboName(gs, v.options || {}) }));
  const setGroupsAndVariants = (gs: CatalogOptionGroup[], vs: CatalogItemVariant[]) =>
    set({ optionGroups: gs, variants: withNames(gs, vs) });

  const priceOf = (options: Record<string, string>) => {
    const key = comboKey(groups, options);
    return variants.find((v) => comboKey(groups, v.options || {}) === key);
  };
  const setPrice = (options: Record<string, string>, price: number | null) => {
    const key = comboKey(groups, options);
    const rest = variants.filter((v) => comboKey(groups, v.options || {}) !== key);
    setGroupsAndVariants(groups, price === null ? rest : [...rest, { name: "", price, options }]);
  };

  // ---------- size prices ----------
  const sizes = value.sizes;
  const toggleSizes = (on: boolean) => {
    if (!on) return set({ usesSizes: false });
    // Switching sizes on: every size starts at the price the item or combination already had
    const cols = sizes.length ? sizes : [...SHIRT_SIZES];
    set({
      usesSizes: true,
      sizes: cols,
      sizePrices: value.sizePrices && value.sizePrices.length ? value.sizePrices : allSizesAt(cols, value.basePrice || 0),
      variants: variants.map((v) => (v.sizePrices && v.sizePrices.length ? v : { ...v, sizePrices: allSizesAt(cols, v.price) })),
    });
  };
  const addSize = () => {
    const text = draftSize.trim().slice(0, 12);
    setDraftSize("");
    if (!text || sizes.some((s) => sameSize(s, text)) || sizes.length >= MAX_SIZES) return;
    set({ sizes: [...sizes, text] });
  };
  const removeSize = (size: string) => {
    const drop = (list?: SizePrice[] | null) => (list || []).filter((p) => !sameSize(p.size, size));
    set({
      sizes: sizes.filter((s) => !sameSize(s, size)),
      sizePrices: drop(value.sizePrices),
      variants: variants.map((v) => ({ ...v, sizePrices: drop(v.sizePrices) })),
    });
  };
  /** Size prices of one row: a combination (options) or, with no option groups, the item itself (null) */
  const rowPrices = (options: Record<string, string> | null): SizePrice[] | null =>
    options === null ? value.sizePrices || [] : priceOf(options)?.sizePrices || (priceOf(options) ? [] : null);
  const setRowPrices = (options: Record<string, string> | null, list: SizePrice[] | null) => {
    if (options === null) return set({ sizePrices: list || [] });
    const key = comboKey(groups, options);
    const rest = variants.filter((v) => comboKey(groups, v.options || {}) !== key);
    setGroupsAndVariants(groups, list === null ? rest : [...rest, { name: "", price: lowest(list), options, sizePrices: list }]);
  };
  const setSizePrice = (options: Record<string, string> | null, size: string, price: number | null) => {
    const list = rowPrices(options) || [];
    const others = list.filter((p) => !sameSize(p.size, size));
    setRowPrices(options, price === null ? others : [...others, { size, price }]);
  };
  const fillRow = (options: Record<string, string> | null) => {
    const list = rowPrices(options) || [];
    const first = sizes.map((s) => list.find((p) => sameSize(p.size, s))).find((p) => p && p.price > 0);
    if (first) setRowPrices(options, allSizesAt(sizes, first.price));
  };

  const addGroup = () => setGroupsAndVariants([...groups, { name: "", values: [] }], variants);
  const removeGroup = (gi: number) => {
    const removedName = groups[gi].name;
    const nextGroups = groups.filter((_, i) => i !== gi);
    const seen = new Set<string>();
    const nextVariants = nextGroups.length === 0 ? [] : variants
      .map((v) => {
        const { [removedName]: _dropped, ...options } = v.options || {};
        return { ...v, options };
      })
      .filter((v) => {
        const key = comboKey(nextGroups, v.options);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    setGroupsAndVariants(nextGroups, nextVariants);
  };
  const renameGroup = (gi: number, name: string) => {
    const oldName = groups[gi].name;
    const nextGroups = groups.map((g, i) => (i === gi ? { ...g, name } : g));
    const nextVariants = variants.map((v) => {
      const { [oldName]: picked, ...options } = v.options || {};
      return { ...v, options: { ...options, [name]: picked } };
    });
    setGroupsAndVariants(nextGroups, nextVariants);
  };
  const addValue = (gi: number) => {
    const text = (draftValues[gi] || "").trim().slice(0, 60);
    if (!text || groups[gi].values.some((v) => v.toLowerCase() === text.toLowerCase())) return;
    const group = groups[gi];
    const nextGroups = groups.map((g, i) => (i === gi ? { ...g, values: [...g.values, text] } : g));
    let nextVariants = variants;
    if (group.values.length === 0 && variants.length > 0) {
      // First choice of a new group: existing prices carry over to it
      nextVariants = variants.map((v) => ({ ...v, options: { ...(v.options || {}), [group.name]: text } }));
    } else if (nextGroups.every((g) => g.values.length > 0)) {
      // A new choice is offered with every combination of the other groups; the admin fills in the prices
      const others = nextGroups.filter((_, i) => i !== gi);
      nextVariants = [...variants, ...allCombos(others).map((combo) => ({ name: "", price: 0, options: { ...combo, [group.name]: text } }))];
    }
    setDraftValues((d) => ({ ...d, [gi]: "" }));
    setGroupsAndVariants(nextGroups, nextVariants);
  };
  const removeValue = (gi: number, value: string) => {
    const name = groups[gi].name;
    setGroupsAndVariants(
      groups.map((g, i) => (i === gi ? { ...g, values: g.values.filter((v) => v !== value) } : g)),
      variants.filter((v) => (v.options || {})[name] !== value)
    );
  };
  const renameValue = (gi: number, index: number, text: string) => {
    const group = groups[gi];
    const old = group.values[index];
    const next = text.trim().slice(0, 60);
    if (!next || next === old || group.values.some((v, i) => i !== index && v.toLowerCase() === next.toLowerCase())) return;
    setGroupsAndVariants(
      groups.map((g, i) => (i === gi ? { ...g, values: g.values.map((v, j) => (j === index ? next : v)) } : g)),
      variants.map((v) => ((v.options || {})[group.name] === old ? { ...v, options: { ...v.options, [group.name]: next } } : v))
    );
  };

  const complete = groups.length > 0 && groups.every((g) => g.name.trim() && g.values.length > 0);
  const lastGroup = groups[groups.length - 1];
  const rowGroups = groups.slice(0, -1);

  const priceCell = (options: Record<string, string>, label: string) => {
    const variant = priceOf(options);
    if (!variant) {
      return (
        <button
          type="button"
          onClick={() => setPrice(options, 0)}
          title={`${label}: not offered. Click to offer it.`}
          aria-label={`Offer ${label}`}
          className="flex h-9 w-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-300 hover:border-sky-300 hover:text-sky-600"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      );
    }
    return (
      <div className="relative">
        <PriceInput
          value={variant.price}
          onChange={(price) => setPrice(options, price)}
          aria-label={`Price for ${label}`}
          className={cn(
            "w-full rounded-lg border px-2 py-2 pr-6 text-right font-mono text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500",
            variant.price > 0 ? "border-slate-200" : "border-amber-300 bg-amber-50"
          )}
        />
        <button
          type="button"
          onClick={() => setPrice(options, null)}
          title="Not offered"
          aria-label={`Stop offering ${label}`}
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  };

  const sizeChips = (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs font-bold text-slate-700">Sizes</span>
      {sizes.map((size) => (
        <span key={size} className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 py-0.5 pl-2.5 pr-1 text-xs font-semibold text-violet-800">
          {size}
          <button
            type="button"
            onClick={() => removeSize(size)}
            aria-label={`Remove size ${size}`}
            className="rounded-full p-0.5 text-violet-400 hover:bg-white hover:text-rose-600"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      {sizes.length < MAX_SIZES && (
        <input
          value={draftSize}
          maxLength={12}
          onChange={(event) => setDraftSize(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              addSize();
            }
          }}
          onBlur={addSize}
          placeholder="Add size"
          aria-label="Add a size"
          className="w-24 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs focus:border-sky-500 focus:outline-none"
        />
      )}
    </div>
  );

  const sizeCell = (options: Record<string, string> | null, size: string, label: string) => {
    const entry = (rowPrices(options) || []).find((p) => sameSize(p.size, size));
    if (!entry) {
      return (
        <button
          type="button"
          onClick={() => setSizePrice(options, size, 0)}
          title={`${label}: ${size} not offered. Click to offer it.`}
          aria-label={`Offer ${size} for ${label}`}
          className="flex h-9 w-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-300 hover:border-sky-300 hover:text-sky-600"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      );
    }
    return (
      <div className="relative">
        <PriceInput
          value={entry.price}
          onChange={(price) => setSizePrice(options, entry.size, price)}
          aria-label={`${size} price for ${label}`}
          className={cn(
            "w-full rounded-lg border px-2 py-2 pr-6 text-right font-mono text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500",
            entry.price > 0 ? "border-slate-200" : "border-amber-300 bg-amber-50"
          )}
        />
        <button
          type="button"
          onClick={() => setSizePrice(options, entry.size, null)}
          title={`${size} not offered`}
          aria-label={`Stop offering ${size} for ${label}`}
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  };

  // Apparel price grid: rows = option combinations (or the item itself), columns = sizes
  const sizeGrid = (rows: (Record<string, string> | null)[]) => (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full border-collapse text-xs">
        <thead className="bg-slate-50 text-[11px] text-slate-500">
          <tr>
            {groups.length > 0 && (
              <th className="sticky left-0 z-10 min-w-[150px] whitespace-nowrap bg-slate-50 px-2 py-2 text-left font-semibold">
                {groups.map((g) => g.name).join(" · ")} ＼ Size
              </th>
            )}
            {sizes.map((size) => (
              <th key={size} className="min-w-[84px] px-1 py-2 text-center font-semibold text-slate-700">{size}</th>
            ))}
            <th className="w-10 px-1 py-2"><span className="sr-only">Row actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((options) => {
            const label = options === null ? "this item" : comboName(groups, options);
            const offered = rowPrices(options) !== null;
            return (
              <tr key={label} className="border-t border-slate-100">
                {options !== null && (
                  <td className={cn("sticky left-0 z-10 whitespace-nowrap bg-white px-2 py-1.5 font-semibold", offered ? "text-slate-700" : "text-slate-300")}>
                    {label}
                  </td>
                )}
                {offered ? (
                  sizes.map((size) => (
                    <td key={size} className="px-1 py-1.5">{sizeCell(options, size, label)}</td>
                  ))
                ) : (
                  <td colSpan={sizes.length} className="px-1.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => setRowPrices(options, allSizesAt(sizes, 0))}
                      className="flex h-9 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-200 text-xs text-slate-400 hover:border-sky-300 hover:text-sky-600"
                    >
                      <Plus className="h-3.5 w-3.5" /> Not offered: click to offer {label}
                    </button>
                  </td>
                )}
                <td className="px-1 py-1.5">
                  {offered && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => fillRow(options)}
                        title="Copy the first price to every size"
                        aria-label={`Copy the first price to every size of ${label}`}
                        className="rounded p-1 text-slate-400 hover:bg-sky-50 hover:text-sky-700"
                      >
                        <ChevronsRight className="h-3.5 w-3.5" />
                      </button>
                      {options !== null && (
                        <button
                          type="button"
                          onClick={() => setRowPrices(options, null)}
                          title="Stop offering this combination"
                          aria-label={`Stop offering ${label}`}
                          className="rounded p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Selling unit</label>
          <input
            list="catalog-unit-suggestions"
            value={value.unit || ""}
            maxLength={20}
            onChange={(event) => set({ unit: event.target.value.trim() ? event.target.value : null })}
            placeholder="pc (per piece)"
            className={inputCls}
          />
          <datalist id="catalog-unit-suggestions">
            {UNIT_SUGGESTIONS.map((unit) => <option key={unit} value={unit} />)}
          </datalist>
          <p className="mt-1 text-[11px] text-slate-400">Prices are per this unit; the quantity is counted in it (e.g. sqft for tarpaulin).</p>
        </div>
        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-700 sm:mt-5">
          <input
            type="checkbox"
            checked={value.usesSizes}
            onChange={(event) => toggleSizes(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
          />
          <span>
            <span className="inline-flex items-center gap-1 font-semibold"><Shirt className="h-3.5 w-3.5 text-slate-400" /> Record shirt sizes</span>
            <span className="block text-[11px] text-slate-500">Each size gets its own price; order lines record how many of each size.</span>
          </span>
        </label>
      </div>

      {groups.length === 0 ? (
        <div>
          {value.usesSizes ? (
            <div className="space-y-2">
              {sizeChips}
              <p className="text-xs font-bold text-slate-700">
                Price per size (₱) <span className="text-rose-500">*</span>
              </p>
              {sizeGrid([null])}
            </div>
          ) : (
            <>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Price (₱) <span className="text-rose-500">*</span>
              </label>
              <PriceInput
                value={value.basePrice ?? 0}
                onChange={(basePrice) => set({ basePrice })}
                placeholder="0.00"
                className={inputCls}
              />
            </>
          )}
          <button
            type="button"
            onClick={addGroup}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700"
          >
            <Layers className="h-3.5 w-3.5" /> Add options (sizes, print area, material…)
          </button>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-700">Options</p>
              <p className="text-[11px] text-slate-500">Staff pick one choice from each group. Click a choice to rename it.</p>
            </div>
            {groups.length < MAX_OPTION_GROUPS && (
              <button
                type="button"
                onClick={addGroup}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-700"
              >
                <Plus className="h-3.5 w-3.5" /> Group
              </button>
            )}
          </div>

          {groups.map((group, gi) => (
            <div key={gi} className="rounded-lg border border-slate-200 bg-white p-2.5">
              <div className="flex items-center gap-2">
                <input
                  value={group.name}
                  maxLength={40}
                  onChange={(event) => renameGroup(gi, event.target.value)}
                  placeholder={gi === 0 ? "Group name, e.g. Print area" : "Group name, e.g. Size"}
                  aria-label={`Option group ${gi + 1} name`}
                  className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1.5 text-sm font-semibold focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => removeGroup(gi)}
                  aria-label={`Remove option group ${group.name || gi + 1}`}
                  title="Remove this group"
                  className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {group.values.map((choice, index) =>
                  editingChip && editingChip.group === gi && editingChip.index === index ? (
                    <input
                      key={index}
                      autoFocus
                      value={editingChip.text}
                      maxLength={60}
                      onChange={(event) => setEditingChip({ ...editingChip, text: event.target.value })}
                      onBlur={() => {
                        renameValue(gi, index, editingChip.text);
                        setEditingChip(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          (event.target as HTMLInputElement).blur();
                        }
                        if (event.key === "Escape") setEditingChip(null);
                      }}
                      className="w-32 rounded-full border border-sky-400 px-2.5 py-1 text-xs focus:outline-none"
                    />
                  ) : (
                    <span key={index} className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-sky-800">
                      <button type="button" onClick={() => setEditingChip({ group: gi, index, text: choice })} className="hover:underline">
                        {choice}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeValue(gi, choice)}
                        aria-label={`Remove ${choice}`}
                        className="rounded-full p-0.5 text-sky-400 hover:bg-white hover:text-rose-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )
                )}
                <input
                  value={draftValues[gi] || ""}
                  maxLength={60}
                  onChange={(event) => setDraftValues((d) => ({ ...d, [gi]: event.target.value }))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === ",") {
                      event.preventDefault();
                      addValue(gi);
                    }
                  }}
                  onBlur={() => addValue(gi)}
                  placeholder={group.values.length ? "Add choice" : "Type a choice, press Enter"}
                  aria-label={`Add a choice to ${group.name || "this group"}`}
                  className="w-40 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>
          ))}

          {complete && value.usesSizes && (
            <div className="space-y-2">
              {sizeChips}
              <p className="text-xs font-bold text-slate-700">
                Prices per size <span className="font-normal text-slate-500">({variants.length} of {allCombos(groups).length} combinations offered)</span>
              </p>
              {sizeGrid(allCombos(groups))}
              <p className="text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-0.5"><Plus className="h-3 w-3" /></span> = size not offered for that
                combination (click to offer); <ChevronsRight className="inline h-3 w-3" /> copies the first price across the row;
                × stops offering. Amber = no price yet.
              </p>
            </div>
          )}

          {complete && !value.usesSizes && (
            <div>
              <p className="mb-1.5 text-xs font-bold text-slate-700">
                Prices <span className="font-normal text-slate-500">({variants.length} offered{value.unit ? `, per ${value.unit}` : ""})</span>
              </p>
              {groups.length === 1 ? (
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {lastGroup.values.map((choice) => (
                    <div key={choice} className="grid grid-cols-[minmax(0,1fr)_130px] items-center gap-2 rounded-lg bg-white px-2 py-1">
                      <span className="truncate text-sm text-slate-700" title={choice}>{choice}</span>
                      {priceCell({ [lastGroup.name]: choice }, choice)}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-500">
                      <tr>
                        <th className="sticky left-0 z-10 min-w-[130px] whitespace-nowrap bg-slate-50 px-2 py-2 text-left font-semibold">
                          {rowGroups.map((g) => g.name).join(" · ")} ＼ {lastGroup.name}
                        </th>
                        {lastGroup.values.map((choice) => (
                          <th key={choice} className="min-w-[104px] px-1.5 py-2 text-center font-semibold text-slate-700">{choice}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {allCombos(rowGroups).map((row) => {
                        const rowLabel = comboName(rowGroups, row);
                        return (
                          <Fragment key={rowLabel}>
                            <tr className="border-t border-slate-100">
                              <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-2 py-1.5 font-semibold text-slate-700">{rowLabel}</td>
                              {lastGroup.values.map((choice) => (
                                <td key={choice} className="px-1.5 py-1.5">
                                  {priceCell({ ...row, [lastGroup.name]: choice }, `${rowLabel}${OPTION_SEPARATOR}${choice}`)}
                                </td>
                              ))}
                            </tr>
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-1.5 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-0.5"><Plus className="h-3 w-3" /></span> = not offered (click to offer);{" "}
                × on a price stops offering it. Amber = no price yet.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
