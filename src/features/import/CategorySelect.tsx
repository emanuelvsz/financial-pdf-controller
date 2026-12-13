import { Select } from '@/components/ui/input';
import type { Category } from '@/lib/categories';

type Common = { categories: Category[]; category: string; className?: string };

/** Active categories (plus the current value, if it was deactivated or is unknown to the sheet). */
export function CategorySelect({
  categories,
  category,
  onChange,
  className,
}: Common & { onChange: (category: string) => void }) {
  const current = categories.find((c) => c.name === category);
  const unknown = category && !current;
  return (
    <Select
      className={className}
      value={category}
      aria-invalid={unknown || undefined}
      aria-label="Categoria"
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">— sem categoria —</option>
      {unknown && <option value={category}>{category} (não cadastrada)</option>}
      {categories
        .filter((c) => c.active || c.name === category)
        .map((c) => (
          <option key={c.name} value={c.name}>
            {c.name}
          </option>
        ))}
    </Select>
  );
}

export function SubcategorySelect({
  categories,
  category,
  subcategory,
  onChange,
  className,
}: Common & { subcategory: string; onChange: (subcategory: string) => void }) {
  const subs = (categories.find((c) => c.name === category)?.subcategories ?? []).filter(
    (s) => s.active || s.name === subcategory,
  );
  return (
    <Select
      className={className}
      value={subcategory}
      disabled={!category}
      aria-label="Sub-categoria"
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">—</option>
      {subcategory && !subs.some((s) => s.name === subcategory) && <option value={subcategory}>{subcategory}</option>}
      {subs.map((s) => (
        <option key={s.name} value={s.name}>
          {s.name}
        </option>
      ))}
    </Select>
  );
}
