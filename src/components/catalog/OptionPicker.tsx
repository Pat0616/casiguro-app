import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { CatalogItem, CatalogItemVariant } from "@/types";
import Modal from "@/components/ui/Modal";
import { cn, formatCurrency } from "@/lib/utils";
import {
  availableValues,
  findVariant,
  normalizePicks,
  optionGroupsOf,
  perUnit,
  priceIfPicked,
  variantPriceLabel,
  priceRangeLabel,
  type OptionPicks,
} from "@/lib/catalogOptions";

interface OptionPickerProps {
  item: CatalogItem;
  picks: OptionPicks;
  onChange: (picks: OptionPicks) => void;
  compact?: boolean;
}

// One row of choice chips per option group. Only choices offered with the earlier picks are shown, so an impossible
// combination (e.g. "Front only" with "A4 & A3") can't be picked. A choice that would settle the price shows it.
export default function OptionPicker({ item, picks, onChange, compact }: OptionPickerProps) {
  const groups = optionGroupsOf(item);
  return (
    <div className={compact ? "space-y-1.5" : "space-y-3"}>
      {groups.map((group, index) => {
        const values = availableValues(item, index, picks);
        return (
          <div key={group.name}>
            <p className={cn("font-semibold text-slate-500", compact ? "mb-0.5 text-[10px]" : "mb-1.5 text-xs uppercase tracking-wide")}>
              {group.name}
            </p>
            {values.length === 0 ? (
              <p className={cn("italic text-slate-400", compact ? "text-[10px]" : "text-xs")}>Choose the options above first</p>
            ) : (
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={group.name}>
                {values.map((value) => {
                  const selected = picks[group.name] === value;
                  const price = selected ? undefined : priceIfPicked(item, index, value, picks);
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onChange(normalizePicks(item, { ...picks, [group.name]: selected && values.length > 1 ? "" : value }))}
                      className={cn(
                        "rounded-full border font-medium transition",
                        compact ? "px-2 py-0.5 text-[10.5px]" : "px-3 py-1 text-xs",
                        selected
                          ? "border-sky-600 bg-sky-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:text-sky-700"
                      )}
                    >
                      {value}
                      {price !== undefined && <span className="ml-1 font-mono text-slate-400">{formatCurrency(price)}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface OptionPickerDialogProps {
  item: CatalogItem | null;
  onClose: () => void;
  onAdd: (item: CatalogItem, variant: CatalogItemVariant) => void;
  addLabel?: string;
}

// Used by the shopping grid, whose cards are too small for chip rows.
export function OptionPickerDialog({ item, onClose, onAdd, addLabel = "Add to cart" }: OptionPickerDialogProps) {
  const [picks, setPicks] = useState<OptionPicks>({});
  useEffect(() => {
    setPicks(item ? normalizePicks(item, {}) : {});
  }, [item]);
  if (!item) return null;
  const variant = findVariant(item, picks);
  const unit = perUnit(item.unit);
  return (
    <Modal open onClose={onClose} title={item.name} subtitle={`${item.categoryName || "General"} · ${priceRangeLabel(item)}${unit ? ` ${unit}` : ""}`}>
      {item.description && <p className="mb-4 text-sm text-slate-600">{item.description}</p>}
      <OptionPicker item={item} picks={picks} onChange={setPicks} />
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div>
          <p className="text-xs text-slate-500">{variant ? variant.name : "Choose an option in every group"}</p>
          <p className="font-mono text-lg font-bold text-slate-900">
            {variant ? variantPriceLabel(variant) : "—"}
            {variant && unit && <span className="ml-1 font-sans text-xs font-medium text-slate-500">{unit}</span>}
          </p>
        </div>
        <button
          type="button"
          disabled={!variant}
          onClick={() => {
            if (!variant) return;
            onAdd(item, variant);
            onClose();
          }}
          className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
          {addLabel}
        </button>
      </div>
    </Modal>
  );
}
