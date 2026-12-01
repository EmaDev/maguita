"use server";

import { randomUUID } from "node:crypto";
import { ROUTES } from "@/lib/app-config";
import { requireSession } from "@/lib/auth/dal";
import { adminDb } from "@/lib/firebase/admin";
import { COLLECTIONS, collection, now, type ExpenseCategoryItem } from "@/lib/firebase/collections";
import { DEFAULT_EXPENSE_CATEGORIES } from "./expense-categories";
import { revalidateExpenseViews } from "./expense-revalidate";

/**
 * ABM de categorías del gestor de gastos (nombre, emoji y, opcional, tope por
 * período). Un solo documento por usuario (`expenseCategories/{uid}`) con el
 * array entero, igual que `favorites`: son pocas categorías, así que una
 * lectura gana contra N de una subcolección y el alta/edición/borrado es
 * siempre read-modify-write de todo el array.
 */

export interface UpsertExpenseCategoryInput {
  /** Presente = editar esa categoría; ausente = crear una nueva. */
  id?: string;
  name: string;
  emoji: string;
  /** Tope por período. `null`/`0`/ausente = sin tope. */
  limit?: number | null;
}

/**
 * `null` para "sin definir" (vacío o 0 en el form) y pesos enteros positivos
 * para el resto. Nunca `undefined`: Firestore rechaza los campos `undefined`
 * adentro de un array.
 */
function optionalAmount(value: number | null | undefined): number | null {
  if (value == null || value === 0) return null;
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("El tope de la categoría no es válido.");
  }
  return Math.round(value);
}

/** Crea o edita una categoría y devuelve el array completo ya actualizado. */
export async function upsertExpenseCategoryAction(
  input: UpsertExpenseCategoryInput
): Promise<ExpenseCategoryItem[]> {
  const session = await requireSession(ROUTES.inicio);

  const name = input.name.trim();
  const emoji = input.emoji.trim();
  if (!name) throw new Error("El nombre no puede estar vacío.");
  if (!emoji) throw new Error("Elegí un emoji para la categoría.");
  const limit = optionalAmount(input.limit);

  const ref = collection(COLLECTIONS.expenseCategories).doc(session.sub);

  const next = await adminDb().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const current = snapshot.data()?.categories ?? DEFAULT_EXPENSE_CATEGORIES;

    const updated: ExpenseCategoryItem[] = input.id
      ? current.map((category) =>
          category.id === input.id ? { id: category.id, name, emoji, limit } : category
        )
      : [...current, { id: randomUUID(), name, emoji, limit }];

    // `merge` para que el documento se cree solo la primera vez, y para no
    // pisar los botones de carga rápida (`presets`) que viven al lado.
    transaction.set(ref, { categories: updated, updatedAt: now() }, { merge: true });
    return updated;
  });

  revalidateExpenseViews();
  return next;
}

/**
 * Borra una categoría y devuelve el array completo ya actualizado. Se lleva
 * puestos, en la misma transacción, los botones de carga rápida que cargaban
 * en ella: sin la categoría no tienen dónde cargar (`quickAddExpenseAction`
 * los rechazaría igual), y dejarlos daría botones que fallan al tocarlos.
 */
export async function deleteExpenseCategoryAction(
  categoryId: string
): Promise<ExpenseCategoryItem[]> {
  const session = await requireSession(ROUTES.inicio);
  const ref = collection(COLLECTIONS.expenseCategories).doc(session.sub);

  const next = await adminDb().runTransaction(async (transaction) => {
    const data = (await transaction.get(ref)).data();
    const current = data?.categories ?? DEFAULT_EXPENSE_CATEGORIES;
    const updated = current.filter((category) => category.id !== categoryId);
    const presets = (data?.presets ?? []).filter((preset) => preset.categoryId !== categoryId);

    transaction.set(ref, { categories: updated, presets, updatedAt: now() }, { merge: true });
    return updated;
  });

  revalidateExpenseViews();
  return next;
}
