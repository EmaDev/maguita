import "server-only";
import { revalidatePath } from "next/cache";
import { ROUTES } from "@/lib/app-config";

/**
 * Revalida las dos pantallas que muestran el gestor de gastos: la tab
 * Movimientos de Inicio y la tab de gastos de la mini-app Billetera (que monta
 * el mismo `MovementsPanel`). `revalidatePath` desde una Server Action sólo
 * refresca en el momento la ruta que se está viendo si es la revalidada —
 * revalidar sólo `/inicio` dejaba la Billetera con números viejos hasta
 * navegar.
 */
export function revalidateExpenseViews(): void {
  revalidatePath(ROUTES.inicio);
  revalidatePath(ROUTES.miniAppBilletera);
}
