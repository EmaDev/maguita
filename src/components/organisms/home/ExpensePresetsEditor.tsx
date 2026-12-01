"use client";

import { useMemo, useState, useTransition } from "react";
import { Button, ChipCarousel, Input, useSnackbar, type Chip } from "lib-kit-components";
import { TrashIcon } from "@/components/atoms/icons";
import { AmountInput } from "@/components/molecules/AmountInput";
import type { ExpenseCategoryItem, ExpensePresetItem } from "@/lib/data/expense-categories";
import {
  deleteExpensePresetAction,
  upsertExpensePresetAction,
} from "@/lib/data/expense-presets-actions";
import { formatMoney } from "@/lib/home-model";

/** Mismo tope que valida `upsertExpensePresetAction`. */
const MAX_NAME_LENGTH = 40;

/**
 * Creador de botones de carga rápida del gestor de gastos: nombre ("Nafta
 * auto"), monto ($30.000) y categoría. Se monta en dos lugares — el sheet que
 * abre la card "Cargas rápidas" y la sección del panel de Ajustes — y, como
 * `ExpenseCategoriesEditor`, guarda la lista en estado local y la reemplaza
 * con lo que devuelve cada Server Action: el contenido de un sheet no se
 * vuelve a montar solo con props nuevas mientras está abierto.
 */
interface ExpensePresetsEditorProps {
  initialPresets: ExpensePresetItem[];
  categories: ExpenseCategoryItem[];
  /** Arranca con el formulario de alta enfocado (abierto desde "Nuevo botón"). */
  autoFocusName?: boolean;
}

export function ExpensePresetsEditor({
  initialPresets,
  categories,
  autoFocusName,
}: ExpensePresetsEditorProps) {
  const { snack } = useSnackbar();
  const [pending, startTransition] = useTransition();
  const [presets, setPresets] = useState(initialPresets);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Remonta el formulario de alta (y lo vacía) sólo cuando el alta salió bien:
  // si falla, el usuario no pierde lo que había tipeado.
  const [createFormKey, setCreateFormKey] = useState(0);

  function run(task: () => Promise<ExpensePresetItem[]>, message: string, onDone?: () => void) {
    startTransition(async () => {
      try {
        setPresets(await task());
        onDone?.();
        snack({ message, variant: "success" });
      } catch (error) {
        snack({
          message: error instanceof Error ? error.message : "No se pudo guardar el botón.",
          variant: "error",
        });
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {presets.length === 0 && (
          <p className="py-2 text-center text-sm text-muted">
            Todavía no creaste ningún botón.
          </p>
        )}
        {presets.map((preset) => {
          const category = categories.find((item) => item.id === preset.categoryId);
          return editingId === preset.id ? (
            <div key={preset.id} className="rounded-xl border border-primary/40 px-3 py-2.5">
              <PresetForm
                initial={preset}
                categories={categories}
                pending={pending}
                submitLabel="Guardar"
                onCancel={() => setEditingId(null)}
                onSubmit={(values) =>
                  run(
                    () => upsertExpensePresetAction({ id: preset.id, ...values }),
                    "Botón actualizado.",
                    () => setEditingId(null)
                  )
                }
              />
            </div>
          ) : (
            <div
              key={preset.id}
              className="flex items-center gap-3 rounded-xl border border-border px-3 py-2"
            >
              <span className="text-xl">{category?.emoji ?? "•"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{preset.name}</p>
                <p className="truncate text-[11px] text-muted">
                  {formatMoney(preset.amount)} · {category?.name ?? "Sin categoría"}
                </p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => setEditingId(preset.id)}
              >
                Editar
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Eliminar ${preset.name}`}
                disabled={pending}
                onClick={() =>
                  run(() => deleteExpensePresetAction(preset.id), "Botón eliminado.")
                }
              >
                <TrashIcon />
              </Button>
            </div>
          );
        })}
      </div>

      <div className="border-t border-border pt-4">
        <p className="mb-2 text-xs font-semibold text-foreground">Nuevo botón</p>
        {categories.length === 0 ? (
          <p className="text-xs text-muted">
            Primero creá una categoría en Ajustes → Categorías.
          </p>
        ) : (
          <PresetForm
            key={createFormKey}
            categories={categories}
            pending={pending}
            submitLabel="Crear botón"
            autoFocusName={autoFocusName && createFormKey === 0}
            onSubmit={(values) =>
              run(() => upsertExpensePresetAction(values), "Botón creado.", () =>
                setCreateFormKey((key) => key + 1)
              )
            }
          />
        )}
      </div>
    </div>
  );
}

interface PresetFormValues {
  name: string;
  amount: number;
  categoryId: string;
}

function PresetForm({
  initial,
  categories,
  pending,
  submitLabel,
  autoFocusName,
  onSubmit,
  onCancel,
}: {
  initial?: ExpensePresetItem;
  categories: ExpenseCategoryItem[];
  pending: boolean;
  submitLabel: string;
  autoFocusName?: boolean;
  onSubmit: (values: PresetFormValues) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [amount, setAmount] = useState(initial?.amount ?? 0);
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? categories[0]?.id ?? "");

  const chips = useMemo<Chip[]>(
    () => categories.map((category) => ({ id: category.id, label: `${category.emoji} ${category.name}` })),
    [categories]
  );
  const trimmed = name.trim();
  const valid =
    !!trimmed &&
    trimmed.length <= MAX_NAME_LENGTH &&
    amount > 0 &&
    categories.some((category) => category.id === categoryId);

  function submit() {
    if (!valid) return;
    onSubmit({ name: trimmed, amount, categoryId });
  }

  return (
    <div className="space-y-3">
      <Input
        label="Nombre"
        placeholder="Ej. Nafta auto"
        value={name}
        maxLength={MAX_NAME_LENGTH}
        autoFocus={autoFocusName}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
        disabled={pending}
      />
      <AmountInput label="Monto" value={amount} onChange={setAmount} disabled={pending} />
      <div>
        <p className="mb-2 text-xs font-semibold text-foreground">Categoría</p>
        <ChipCarousel
          chips={chips}
          value={categoryId}
          onChange={(value: string | string[]) => setCategoryId(value as string)}
          clearable={false}
        />
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button size="sm" variant="ghost" disabled={pending} onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button
          size="sm"
          fullWidth={!onCancel}
          disabled={!valid}
          loading={pending}
          onClick={submit}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
