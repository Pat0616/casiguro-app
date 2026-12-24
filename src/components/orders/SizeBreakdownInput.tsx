import { useState } from "react";
import { Plus, Shirt, X } from "lucide-react";
import type { SizeQuantity } from "@/types";
import { cn, formatCurrency } from "@/lib/utils";
import PriceInput from "@/components/ui/PriceInput";
import { SHIRT_SIZES, sizeBasePrice, sizeTotal, sizeUnitPrice, type SizedLine } from "@/lib/catalogOptions";

interface SizeBreakdownInputProps {
  /** The line: its sizes, prices and the catalog's size prices for the picked option */
  line: SizedLine;
  onChange: (sizes: SizeQuantity[] | null) => void;
  disabled?: boolean;
  className?: string;
}

const digits = (text: string) => text.replace(/\D/g, "").slice(0, 6);
const cents = (n: number) => Math.round(n * 100);

// Shirt sizes of one line, each with its own quantity and price (e.g. S 5 × ₱250, 2XL 3 × ₱270). Optional; once a
// size has a quantity, the sizes decide the line's quantity and amount. Catalog apparel lists only the sizes its option
// is offered in, prefilled with their catalog prices; custom lines can add any size.
export default function SizeBreakdownInput({ line, onChange, disabled, className }: SizeBreakdownInputProps) {
  const list = line.sizeBreakdown || [];
  const [customName, setCustomName] = useState("");
  const catalogSizes = line.sizePrices && line.sizePrices.length ? line.sizePrices.map((p) => p.size) : null;
  const presets = catalogSizes || SHIRT_SIZES;
  const extra = list.filter((s) => !presets.some((p) => p.toLowerCase() === s.size.toLowerCase())).map((s) => s.size);
  const rows = [...presets, ...extra];
  const total = sizeTotal(list);
  const amount = list.filter((s) => s.quantity > 0).reduce((sum, s) => sum + s.quantity * cents(sizeUnitPrice(s, line)), 0) / 100;

  const find = (size: string) => list.find((s) => s.size.toLowerCase() === size.toLowerCase());
  // Price a newly used size starts at: its catalog price, else the price of the sizes already entered, else the line's
  const startPrice = (size: string) => {
    const catalog = line.sizePrices?.find((p) => p.size.toLowerCase() === size.toLowerCase());
    if (catalog) return catalog.price;
    const priced = list.find((s) => s.unitPrice != null);
    return priced?.unitPrice ?? line.finalUnitPrice;
  };
  const emit = (next: SizeQuantity[]) => {
    const order = (s: SizeQuantity) => {
      const index = rows.findIndex((r) => r.toLowerCase() === s.size.toLowerCase());
      return index < 0 ? 100 : index;
    };
    // Unused preset rows are dropped; a custom size stays until removed
    const kept = next
      .filter((s) => s.quantity > 0 || !presets.some((p) => p.toLowerCase() === s.size.toLowerCase()))
      .sort((a, b) => order(a) - order(b));
    onChange(kept.length ? kept : null);
  };
  const setQty = (size: string, quantity: number) => {
    const entry = find(size);
    emit(
      entry
        ? list.map((s) => (s === entry ? { ...s, quantity, unitPrice: s.unitPrice ?? startPrice(size) } : s))
        : [...list, { size, quantity, unitPrice: startPrice(size) }]
    );
  };
  const setPrice = (size: string, unitPrice: number) => {
    const entry = find(size);
    if (!entry) return;
    emit(list.map((s) => (s === entry ? { ...s, unitPrice } : s)));
  };
  const removeSize = (size: string) => emit(list.filter((s) => s.size.toLowerCase() !== size.toLowerCase()));
  const addCustom = () => {
    const name = customName.trim().slice(0, 12);
    if (!name || rows.some((r) => r.toLowerCase() === name.toLowerCase())) return;
    emit([...list, { size: name, quantity: 0, unitPrice: startPrice(name) }]);
    setCustomName("");
  };

  return (
    <div className={cn("rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-2", className)}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
          <Shirt className="h-3.5 w-3.5 text-slate-400" />
          Sizes
        </p>
        <p className={cn("text-[11px] font-semibold", total > 0 ? "text-emerald-600" : "text-slate-400")}>
          {total > 0 ? `${total} pcs · ${formatCurrency(amount)}` : "Optional"}
        </p>
      </div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <th className="py-0.5 font-semibold">Size</th>
            <th className="w-14 py-0.5 font-semibold">Qty</th>
            <th className="w-24 py-0.5 font-semibold">Price</th>
            <th className="py-0.5 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((size) => {
            const entry = find(size);
            const quantity = entry?.quantity || 0;
            const price = entry ? sizeUnitPrice(entry, line) : startPrice(size);
            const base = sizeBasePrice(entry || { size, quantity: 0 }, line);
            const adjusted = quantity > 0 && base != null && Math.abs(price - base) > 0.001;
            const isExtra = !presets.some((p) => p.toLowerCase() === size.toLowerCase());
            return (
              <tr key={size} className={cn(quantity > 0 ? "text-slate-900" : "text-slate-400")}>
                <td className="py-0.5 pr-1 font-bold">
                  <span className="inline-flex items-center gap-1">
                    {size}
                    {isExtra && !disabled && (
                      <button
                        type="button"
                        onClick={() => removeSize(size)}
                        aria-label={`Remove size ${size}`}
                        className="rounded-full p-0.5 text-slate-400 hover:bg-rose-100 hover:text-rose-600"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </span>
                </td>
                <td className="py-0.5 pr-1">
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={disabled}
                    value={quantity ? String(quantity) : ""}
                    onChange={(event) => setQty(size, Number(digits(event.target.value) || 0))}
                    placeholder="0"
                    aria-label={`Quantity for size ${size}`}
                    className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-center text-xs font-semibold text-slate-900 placeholder:text-slate-300 focus:border-sky-500 focus:outline-none"
                  />
                </td>
                <td className="py-0.5 pr-1">
                  <PriceInput
                    value={price}
                    disabled={disabled || !entry}
                    onChange={(value) => setPrice(size, value)}
                    aria-label={`Price for size ${size}`}
                    title={base != null ? `Catalog price ${formatCurrency(base)}` : undefined}
                    className={cn(
                      "w-full rounded border px-1.5 py-1 text-xs disabled:bg-transparent",
                      adjusted ? "border-amber-400 bg-amber-50 text-slate-900" : "border-slate-200 bg-white"
                    )}
                  />
                </td>
                <td className="py-0.5 text-right font-mono">{quantity > 0 ? formatCurrency(quantity * price) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!catalogSizes && !disabled && (
        <div className="mt-1 flex items-center gap-1">
          <input
            value={customName}
            onChange={(event) => setCustomName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addCustom();
              }
            }}
            placeholder="Other size"
            aria-label="Add another size"
            className="w-24 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
          />
          <button
            type="button"
            onClick={addCustom}
            aria-label="Add size"
            className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:border-sky-300 hover:text-sky-700"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
}

/** Read-only "S 5 × ₱250" chips for detail views (sizes saved before size prices existed show "S 5"). */
export function SizeBreakdownSummary({ sizes, className }: { sizes?: SizeQuantity[] | null; className?: string }) {
  if (!sizes || sizes.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      <Shirt className="h-3 w-3 text-slate-400" aria-label="Sizes" />
      {sizes.map((s) => (
        <span key={s.size} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
          {s.size} <span className="font-mono">{s.quantity}</span>
          {s.unitPrice != null && <span className="font-normal text-slate-500"> × {formatCurrency(s.unitPrice)}</span>}
        </span>
      ))}
    </div>
  );
}
