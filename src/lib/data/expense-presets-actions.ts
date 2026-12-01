"use server";

import { randomUUID } from "node:crypto";
import { ROUTES } from "@/lib/app-config";
import { requireSession } from "@/lib/auth/dal";
import { adminDb } from "@/lib/firebase/admin";
import { COLLECTIONS, collection, now, type ExpensePresetItem } from "@/lib/firebase/collections";
import { DEFAULT_EXPENSE_CATEGORIES } from "./expense-categories";
import { revalidateExpenseViews } from "./expense-revalidate";

/**
 * ABM de los botones de carga rápida del gestor de gastos ("Nafta auto" →
 * $30.000 en Transporte). Viven en el mismo documento que las categorías
 * (`expenseCategories/{uid}.presets`), con el mismo criterio: pocos ítems,
 * array entero, read-modify-write en transacción. Las acciones devuelven el
 * array completo ya actualizado, igual que las de categorías.
 */

/** Tope del nombre del botón: tiene que entrar en un chip. */
const MAX_NAME_LENGTH = 40;
/** Tope de botones por cuenta: una grilla de accesos, no un catálogo. */
const MAX_PRESETS = 20;

export interface UpsertExpensePresetInput {
  /** Presente = editar ese botón; ausente = crear uno nuevo. */
  id?: string;
  name: string;
  /** Pesos enteros, positivo. */
  amount: number;
  categoryId: string;
}

/** Crea o edita un botón de carga rápida y devuelve la lista completa. */
export async function upsertExpensePresetAction(
  input: UpsertExpensePresetInput
): Promise<ExpensePresetItem[]> {
  const session = await requireSession(ROUTES.inicio);

  const name = input.name.trim();
  if (!name) throw new Error("Ponele un nombre al botón.");
  if (name.length > MAX_NAME_LENGTH) {
    throw new Error(`El nombre puede tener hasta ${MAX_NAME_LENGTH} caracteres.`);
  }
  const amount = Math.round(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("El monto tiene que ser mayor a cero.");
  }

  const ref = collection(COLLECTIONS.expenseCategories).doc(session.sub);

  const next = await adminDb().runTransaction(async (transaction) => {
    const data = (await transaction.get(ref)).data();
    const categories = data?.categories ?? DEFAULT_EXPENSE_CATEGORIES;
    if (!categories.some((category) => category.id === input.categoryId)) {
      throw new Error("Elegí una categoría válida.");
    }

    const current = data?.presets ?? [];
    const values = { name, amount, categoryId: input.categoryId };
    let updated: ExpensePresetItem[];
    if (input.id) {
      if (!current.some((preset) => preset.id === input.id)) {
        throw new Error("El botón ya no existe.");
      }
      updated = current.map((preset) =>
        preset.id === input.id ? { id: preset.id, ...values } : preset
      );
    } else {
      if (current.length >= MAX_PRESETS) {
        throw new Error(`Podés tener hasta ${MAX_PRESETS} botones.`);
      }
      updated = [...current, { id: randomUUID(), ...values }];
    }

    // `merge`: no toca `categories`, y crea el documento si no existía (en ese
    // caso queda sin `categories` y la lectura sigue cayendo al set default).
    transaction.set(ref, { presets: updated, updatedAt: now() }, { merge: true });
    return updated;
  });

  revalidateExpenseViews();
  return next;
}

/**
 * Borra un botón y devuelve la lista completa. Los gastos que ya se cargaron
 * con él no se tocan: conservan su `presetId`, que simplemente deja de
 * coincidir con un botón.
 */
export async function deleteExpensePresetAction(presetId: string): Promise<ExpensePresetItem[]> {
  const session = await requireSession(ROUTES.inicio);
  const ref = collection(COLLECTIONS.expenseCategories).doc(session.sub);

  const next = await adminDb().runTransaction(async (transaction) => {
    const data = (await transaction.get(ref)).data();
    const updated = (data?.presets ?? []).filter((preset) => preset.id !== presetId);
    transaction.set(ref, { presets: updated, updatedAt: now() }, { merge: true });
    return updated;
  });

  revalidateExpenseViews();
  return next;
}
