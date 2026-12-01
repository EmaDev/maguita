"use client";

import { Button, Card, CardHeader, ProgressBar } from "lib-kit-components";
import type { Movement } from "@/lib/data/home";
import type { ExpenseCategoryItem, ExpensePresetItem } from "@/lib/data/expense-categories";
import { categoryBudgets, formatMoney, type CategoryBudget } from "@/lib/home-model";

/**
 * "Topes por categoría" de la tab Movimientos: para cada categoría con tope,
 * cuántas veces se cargó en el período, cuánto lleva y cuánto falta. Si la
 * categoría tiene un único botón de carga rápida, también cuántas cargas más
 * de ese botón entran. Sin categorías con tope no se muestra nada: el tope se
 * define en Ajustes → Categorías.
 */
interface CategoryBudgetsSectionProps {
  categories: ExpenseCategoryItem[];
  presets: ExpensePresetItem[];
  movements: Movement[];
  /** Abre Ajustes, donde se edita el tope de cada categoría. */
  onConfigure: () => void;
}

export function CategoryBudgetsSection({
  categories,
  presets,
  movements,
  onConfigure,
}: CategoryBudgetsSectionProps) {
  const budgets = categoryBudgets(categories, movements, presets);
  if (budgets.length === 0) return null;

  return (
    <Card variant="glass" padding="md">
      <CardHeader
        title="Topes por categoría"
        subtitle="Cargas y lo que falta en este período."
        aside={
          <Button size="sm" variant="ghost" onClick={onConfigure}>
            Editar
          </Button>
        }
      />
      <div className="mt-3 space-y-4">
        {budgets.map((budget) => (
          <BudgetRow key={budget.category.id} budget={budget} />
        ))}
      </div>
    </Card>
  );
}

function BudgetRow({ budget }: { budget: CategoryBudget }) {
  const { category, spent, count, limit, remaining, pct, over, presetLoadsLeft } = budget;

  let status: string;
  if (over) status = `Te pasaste ${formatMoney(-remaining)}`;
  else if (remaining === 0) status = "Llegaste justo al tope";
  else status = `Faltan ${formatMoney(remaining)}`;

  let loadsHint: string | null = null;
  if (!over && remaining > 0 && presetLoadsLeft) {
    const { preset, loads } = presetLoadsLeft;
    loadsHint =
      loads === 0
        ? `no entra otra de ${preset.name}`
        : `${loads} ${loads === 1 ? "carga más" : "cargas más"} de ${preset.name}`;
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-base">
          {category.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{category.name}</p>
          <p className="truncate text-[11px] text-muted">
            {count} {count === 1 ? "carga" : "cargas"} · {formatMoney(spent)} de {formatMoney(limit)}
          </p>
        </div>
      </div>
      <ProgressBar size="sm" value={pct} tone={over ? "danger" : pct >= 80 ? "accent" : "primary"} />
      <p className={`text-[11px] ${over ? "text-danger" : "text-muted"}`}>
        {status}
        {loadsHint && ` · ${loadsHint}`}
      </p>
    </div>
  );
}
