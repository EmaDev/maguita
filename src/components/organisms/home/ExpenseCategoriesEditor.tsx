"use client";

import { useState, useTransition } from "react";
import { Button, Input, useSnackbar } from "lib-kit-components";
import { TrashIcon } from "@/components/atoms/icons";
import { AmountInput } from "@/components/molecules/AmountInput";
import { EmojiPicker } from "@/components/molecules/EmojiPicker";
import {
  deleteExpenseCategoryAction,
  upsertExpenseCategoryAction,
} from "@/lib/data/expense-categories-actions";
import type { ExpenseCategoryItem } from "@/lib/data/expense-categories";
import { formatMoney } from "@/lib/home-model";

/**
 * Sección "Categorías" del panel de ajustes del gestor de gastos: ABM con
 * nombre, emoji y, opcional, tope por período (el que alimenta "Topes por
 * categoría" en `CategoryBudgetsSection`). `initialCategories` es la foto que
 * tenía `MovementsPanel` al abrir el sheet; de ahí en más esta lista vive en estado local y se
 * actualiza con lo que devuelve cada Server Action (que ya trae el array
 * entero recalculado) — evita depender de que el sheet, cuyo contenido no se
 * vuelve a montar solo, reciba props frescas mientras está abierto.
 */
interface ExpenseCategoriesEditorProps {
  initialCategories: ExpenseCategoryItem[];
}

export function ExpenseCategoriesEditor({ initialCategories }: ExpenseCategoriesEditorProps) {
  const { snack } = useSnackbar();
  const [pending, startTransition] = useTransition();
  const [categories, setCategories] = useState(initialCategories);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState("");
  const [newLimit, setNewLimit] = useState(0);

  function create() {
    const name = newName.trim();
    const emoji = newEmoji.trim();
    if (!name || !emoji) return;
    startTransition(async () => {
      setCategories(
        await upsertExpenseCategoryAction({
          name,
          emoji,
          limit: newLimit || null,
        })
      );
      setNewName("");
      setNewEmoji("");
      setNewLimit(0);
      snack({ message: "Categoría creada.", variant: "success" });
    });
  }

  function save(id: string, values: CategoryFormValues) {
    const trimmedName = values.name.trim();
    const trimmedEmoji = values.emoji.trim();
    if (!trimmedName || !trimmedEmoji) return;
    startTransition(async () => {
      setCategories(
        await upsertExpenseCategoryAction({
          id,
          name: trimmedName,
          emoji: trimmedEmoji,
          limit: values.limit || null,
        })
      );
      setEditingId(null);
      snack({ message: "Categoría actualizada.", variant: "success" });
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      setCategories(await deleteExpenseCategoryAction(id));
      snack({ message: "Categoría eliminada.", variant: "neutral" });
    });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {categories.length === 0 && (
          <p className="py-4 text-center text-sm text-muted">
            Todavía no armaste ninguna categoría.
          </p>
        )}
        {categories.map((category) =>
          editingId === category.id ? (
            <CategoryEditRow
              key={category.id}
              category={category}
              pending={pending}
              onSave={(values) => save(category.id, values)}
              onCancel={() => setEditingId(null)}
            />
          ) : (
            <div
              key={category.id}
              className="flex items-center gap-3 rounded-xl border border-border px-3 py-2"
            >
              <span className="text-xl">{category.emoji}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{category.name}</p>
                {category.limit ? (
                  <p className="truncate text-[11px] text-muted">
                    Tope {formatMoney(category.limit)} por período
                  </p>
                ) : null}
              </div>
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => setEditingId(category.id)}
              >
                Editar
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Eliminar ${category.name}`}
                disabled={pending}
                onClick={() => remove(category.id)}
              >
                <TrashIcon />
              </Button>
            </div>
          )
        )}
      </div>

      <div className="border-t border-border pt-4">
        <p className="mb-2 text-xs font-semibold text-foreground">Nueva categoría</p>
        <div className="flex gap-2">
          <EmojiPicker value={newEmoji} onChange={setNewEmoji} disabled={pending} />
          <Input
            value={newName}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewName(e.target.value)}
            placeholder="Nombre"
            disabled={pending}
            className="flex-1"
          />
        </div>
        <LimitInput value={newLimit} onChange={setNewLimit} disabled={pending} />
        <Button
          fullWidth
          className="mt-2"
          onClick={create}
          disabled={!newName.trim() || !newEmoji.trim()}
          loading={pending}
        >
          Agregar categoría
        </Button>
      </div>
    </div>
  );
}

interface CategoryFormValues {
  name: string;
  emoji: string;
  /** `0` = sin tope. */
  limit: number;
}

function LimitInput({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled: boolean;
}) {
  return (
    <AmountInput
      className="mt-2"
      label="Tope por período (opcional)"
      hint="Para ver cuánto te falta en la categoría."
      value={value}
      onChange={onChange}
      disabled={disabled}
    />
  );
}

function CategoryEditRow({
  category,
  pending,
  onSave,
  onCancel,
}: {
  category: ExpenseCategoryItem;
  pending: boolean;
  onSave: (values: CategoryFormValues) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(category.name);
  const [emoji, setEmoji] = useState(category.emoji);
  const [limit, setLimit] = useState(category.limit ?? 0);

  return (
    <div className="space-y-2 rounded-xl border border-primary/40 px-3 py-2.5">
      <div className="flex gap-2">
        <EmojiPicker value={emoji} onChange={setEmoji} disabled={pending} />
        <Input
          value={name}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
          disabled={pending}
          className="flex-1"
        />
      </div>
      <LimitInput value={limit} onChange={setLimit} disabled={pending} />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          size="sm"
          disabled={!name.trim() || !emoji.trim()}
          loading={pending}
          onClick={() => onSave({ name, emoji, limit })}
        >
          Guardar
        </Button>
      </div>
    </div>
  );
}
