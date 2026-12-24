import { useEffect, useState } from "react";
import { Briefcase, ChevronLeft, ChevronRight, Image as ImageIcon, Plus, Trash2, X } from "lucide-react";
import type { CatalogItem, SizePrice, SizeQuantity } from "@/types";
import { cn, formatCurrency } from "@/lib/utils";
import PriceInput from "@/components/ui/PriceInput";
import QuantityInput from "@/components/ui/QuantityInput";
import { withCurrent } from "@/utils/categoryAPI";
import { formatQuantity, hasSizes, lineAdjusted, perUnit, sizesVary } from "@/lib/catalogOptions";
import SizeBreakdownInput from "@/components/orders/SizeBreakdownInput";

export interface ShoppingCartLine {
  tempId: string;
  productServiceId?: string | null;
  itemName: string;
  itemDescription?: string;
  category?: string;
  selectedVariant?: string | null;
  /** Selling unit from the catalog (sqft, meter…); null = per piece */
  unit?: string | null;
  /** The catalog item records shirt sizes */
  usesSizes?: boolean;
  sizeBreakdown?: SizeQuantity[] | null;
  /** Catalog price of each size for the picked option (apparel); null = sizes are priced at the line price */
  sizePrices?: SizePrice[] | null;
  itemType: "product" | "service";
  isCustom: boolean;
  quantity: number;
  basePrice: number;
  finalUnitPrice: number;
  priceAdjustmentReason?: string | null;
  subtotal: number;
}

interface ShoppingCartPanelProps {
  items: ShoppingCartLine[];
  catalogItems: CatalogItem[];
  // Options for a custom line's category ("General" first), from categoryOptionNames()
  categoryNames: string[];
  totalQuantity: number;
  totalAmount: number;
  onAddCustom: () => void;
  onChange: (
    tempId: string,
    field: "itemName" | "category" | "quantity" | "finalUnitPrice" | "priceAdjustmentReason",
    value: string
  ) => void;
  onRemove: (tempId: string) => void;
  /** Shirt sizes of a line; without it the size input is hidden */
  onSizesChange?: (tempId: string, sizes: SizeQuantity[] | null) => void;
  onContinue?: () => void;
  continueLabel?: string;
  emptyMessage?: string;
  className?: string;
  onClose?: () => void;
}

export default function ShoppingCartPanel({
  items,
  catalogItems,
  categoryNames,
  totalQuantity,
  totalAmount,
  onAddCustom,
  onChange,
  onRemove,
  onSizesChange,
  onContinue,
  continueLabel = "Continue",
  emptyMessage = "Add a product or service to start your order.",
  className,
  onClose,
}: ShoppingCartPanelProps) {
  const [page, setPage] = useState(1);
  const pageSize = 7;
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  return (
    <section className={cn("flex min-h-0 flex-col rounded-2xl border border-slate-200 bg-white shadow-sm", className)}>
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 p-4">
        <div>
          <h3 className="font-bold text-slate-900">Your cart <span className="text-slate-400">({items.length})</span></h3>
          <p className="mt-0.5 text-xs text-slate-500">Review items, quantities, and pricing.</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close cart" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onAddCustom}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Custom
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-sm text-slate-500">
            {emptyMessage}
          </p>
        ) : (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
            {items.slice((page - 1) * pageSize, page * pageSize).map((item) => {
              const catalogItem = catalogItems.find((catalog) => catalog.id === item.productServiceId);
              const adjusted = lineAdjusted(item);
              const sized = hasSizes(item);
              const unit = perUnit(item.unit);
              const showSizes = Boolean(onSizesChange) && (item.usesSizes || item.sizeBreakdown != null);
              return (
                <article key={item.tempId} className="rounded-xl border border-slate-200 p-3">
                <div className="flex gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    {catalogItem?.imageUrl ? (
                      <img src={catalogItem.imageUrl} alt={item.itemName} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-400"><ImageIcon className="h-5 w-5" /></div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      {item.isCustom ? (
                        <input
                          value={item.itemName}
                          onChange={(event) => onChange(item.tempId, "itemName", event.target.value)}
                          placeholder="Custom item name"
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1.5 text-sm font-bold"
                        />
                      ) : (
                        <div className="min-w-0">
                          <p className="line-clamp-2 text-base font-bold text-slate-900">{item.itemName}</p>
                          {item.selectedVariant && (
                            <p className="mt-0.5 text-xs font-semibold text-sky-700">Option: {item.selectedVariant}</p>
                          )}
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {item.itemType === "service" && <Briefcase className="mr-1 inline h-3 w-3" />}
                            {item.itemType === "service" ? "Service" : "Product"} · Base {formatCurrency(item.basePrice)}{unit && ` ${unit}`}
                          </p>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemove(item.tempId)}
                        aria-label={`Remove ${item.itemName || "custom item"}`}
                        className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {item.isCustom && (
                      <select
                        value={item.category || "General"}
                        onChange={(event) => onChange(item.tempId, "category", event.target.value)}
                        className="mt-2 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600"
                      >
                        {withCurrent(categoryNames, item.category).map((category) => <option key={category} value={category}>{category}</option>)}
                      </select>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Quantity{item.unit && item.unit !== "pc" ? ` (${item.unit})` : ""}
                    {sized ? (
                      <p className="mt-1 rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-sm text-slate-700">{item.quantity} <span className="text-[10px] text-slate-400">from sizes</span></p>
                    ) : (
                      <QuantityInput
                        value={item.quantity}
                        onChange={(quantity) => onChange(item.tempId, "quantity", String(quantity))}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                      />
                    )}
                  </label>
                  <label className="text-[11px] font-semibold text-slate-600">
                    {unit ? `Price ${unit}` : "Unit price"}
                    {sized ? (
                      <p className="mt-1 rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-sm text-slate-700">
                        {sizesVary(item) ? "Per size" : formatCurrency(item.finalUnitPrice)}
                      </p>
                    ) : (
                      <PriceInput
                        value={item.finalUnitPrice}
                        onChange={(price) => onChange(item.tempId, "finalUnitPrice", String(price))}
                        className={`mt-1 w-full rounded-lg border px-2 py-1.5 text-sm ${adjusted ? "border-amber-400 bg-amber-50" : "border-slate-200"}`}
                      />
                    )}
                  </label>
                </div>
                {showSizes && onSizesChange && (
                  <SizeBreakdownInput
                    className="mt-2"
                    line={item}
                    onChange={(sizes) => onSizesChange(item.tempId, sizes)}
                  />
                )}
                {!showSizes && onSizesChange && item.isCustom && (
                  <button
                    type="button"
                    onClick={() => onSizesChange(item.tempId, [])}
                    className="mt-2 text-[11px] font-semibold text-sky-700 hover:underline"
                  >
                    + Add shirt sizes
                  </button>
                )}
                {adjusted && (
                  <label className="mt-2 block text-[11px] font-semibold text-amber-800">
                    Price adjustment reason
                    <input
                      value={item.priceAdjustmentReason || ""}
                      onChange={(event) => onChange(item.tempId, "priceAdjustmentReason", event.target.value)}
                      placeholder="Required for adjusted catalog prices"
                      className="mt-1 w-full rounded-lg border border-amber-300 px-2 py-1.5 text-xs"
                    />
                  </label>
                )}
                <div className="mt-2 flex justify-between border-t border-slate-100 pt-2 text-xs">
                  <span className="text-slate-500">
                    {formatQuantity(item.quantity, item.unit)} × {sized && sizesVary(item) ? "size prices" : formatCurrency(item.finalUnitPrice)}
                  </span>
                  <span className="font-bold text-slate-900">{formatCurrency(item.subtotal)}</span>
                </div>
                </article>
              );
            })}
          </div>
        )}
        {items.length > pageSize && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-500">
              Items {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, items.length)} of {items.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1} aria-label="Previous cart page" className="rounded-md border border-slate-200 p-1 text-slate-600 disabled:opacity-40"><ChevronLeft className="h-3.5 w-3.5" /></button>
              <span className="text-[11px] text-slate-600">{page}/{pageCount}</span>
              <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page === pageCount} aria-label="Next cart page" className="rounded-md border border-slate-200 p-1 text-slate-600 disabled:opacity-40"><ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 bg-slate-50 p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{totalQuantity} total units</p>
            <p className="text-xl font-extrabold text-slate-900">{formatCurrency(totalAmount)}</p>
          </div>
          {onContinue && (
            <button
              type="button"
              onClick={onContinue}
              className="rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700"
            >
              {continueLabel} →
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
