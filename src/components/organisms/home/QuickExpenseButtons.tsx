"use client";

import { useState, useTransition } from "react";
import { Button, Card, CardHeader, useSnackbar } from "lib-kit-components";
import { PlusIcon } from "@/components/atoms/icons";
import type { Movement } from "@/lib/data/home";
import type { ExpenseCategoryItem, ExpensePresetItem } from "@/lib/data/expense-categories";
import { quickAddExpenseAction, undoQuickExpenseAction } from "@/lib/data/expenses-actions";
import { formatMoney, presetUsage, type PresetUsage } from "@/lib/home-model";

/**
 * "Cargas rápidas" de la tab Movimientos: los botones que armó el usuario
 * ("⛽ Nafta auto · $30.000"), cada uno con cuántas veces se tocó en el
 * período. Un toque carga el gasto; "Nuevo"/"Editar" abren el creador
 * (`ExpensePresetsEditor`) en un sheet.
 *
 * El toque no pide confirmación (es la gracia), así que el snack de éxito
 * trae "Deshacer" (`undoQuickExpenseAction`, con ventana de un par de
 * minutos). Los contadores se actualizan solos: las acciones revalidan
 * `/inicio` y `MovementsPanel` vuelve con `movements` nuevos.
 */
interface QuickExpenseButtonsProps {
  cycleId: string;
  today: string;
  presets: ExpensePresetItem[];
  categories: ExpenseCategoryItem[];
  movements: Movement[];
  /** El período ya terminó: se ven los contadores, pero no se puede cargar. */
  disabled: boolean;
  /** Abre el creador de botones. */
  onManage: () => void;
}

export function QuickExpenseButtons({
  cycleId,
  today,
  presets,
  categories,
  movements,
  disabled,
  onManage,
}: QuickExpenseButtonsProps) {
  const { snack } = useSnackbar();
  const [pending, startTransition] = useTransition();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  // Un botón cuya categoría se borró no tiene dónde cargar (el server lo
  // rechazaría); `deleteExpenseCategoryAction` ya los borra, esto cubre la
  // foto vieja hasta que llegue la revalidación.
  const usages = presetUsage(presets, categories, movements).filter((usage) => usage.category);

  if (usages.length === 0) {
    return (
      <button
        type="button"
        onClick={onManage}
        className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-3 text-left transition-colors hover:border-primary/40"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <PlusIcon className="h-4 w-4" />
        </span>
        <span className="text-xs text-muted">
          <span className="block text-sm font-semibold text-foreground">
            Creá un botón de carga rápida
          </span>
          Ej. “Nafta auto” por $30.000: lo cargás con un toque y ves cuántas veces lo usaste.
        </span>
      </button>
    );
  }

  function undo(movementId: string) {
    startTransition(async () => {
      try {
        await undoQuickExpenseAction(movementId);
        snack({ message: "Gasto deshecho.", variant: "neutral" });
      } catch (error) {
        snack({
          message: error instanceof Error ? error.message : "No se pudo deshacer el gasto.",
          variant: "error",
        });
      }
    });
  }

  function load(usage: PresetUsage) {
    const { preset, category } = usage;
    setLoadingId(preset.id);
    startTransition(async () => {
      try {
        const { movementId, amount, title } = await quickAddExpenseAction({
          cycleId,
          presetId: preset.id,
          date: today,
        });
        snack({
          message: `${category?.emoji ?? ""} ${title}: ${formatMoney(amount)} · ${usage.count + 1}ª vez en el período.`.trim(),
          variant: "success",
          action: { label: "Deshacer", onClick: () => undo(movementId) },
        });
      } catch (error) {
        snack({
          message: error instanceof Error ? error.message : "No se pudo cargar el gasto.",
          variant: "error",
        });
      } finally {
        setLoadingId(null);
      }
    });
  }

  return (
    <Card variant="glass" padding="md">
      <CardHeader
        title="Cargas rápidas"
        subtitle="Un toque carga el gasto de hoy."
        aside={
          <Button size="sm" variant="ghost" onClick={onManage}>
            Editar
          </Button>
        }
      />
      <div className="mt-3 grid grid-cols-2 gap-2">
        {usages.map((usage) => (
          <PresetButton
            key={usage.preset.id}
            usage={usage}
            loading={loadingId === usage.preset.id}
            disabled={disabled || pending}
            onClick={() => load(usage)}
          />
        ))}
      </div>
    </Card>
  );
}

function PresetButton({
  usage,
  loading,
  disabled,
  onClick,
}: {
  usage: PresetUsage;
  loading: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const { preset, category, count } = usage;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`Cargar ${preset.name} por ${formatMoney(preset.amount)}`}
      aria-busy={loading}
      className={`flex min-w-0 items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2.5 text-left transition-all hover:border-primary/40 active:scale-[0.98] disabled:opacity-50 ${
        loading ? "animate-pulse" : ""
      }`}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-base">
        {category?.emoji ?? "•"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">{preset.name}</span>
        <span className="block truncate text-[11px] text-muted">
          {formatMoney(preset.amount)} · {count === 0 ? "sin usar" : `${count} ${count === 1 ? "vez" : "veces"}`}
        </span>
      </span>
    </button>
  );
}
