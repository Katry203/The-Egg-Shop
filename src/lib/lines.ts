import type { Product, PurchaseLine, SaleLine } from './types';
import { hasCartons, isPiece } from './utils';

export const newSaleLine = (p?: Product): SaleLine => ({
  productId: p?.id ?? '',
  cartons: 0,
  eggs: 0,
  cartonPrice: p?.cartonPrice ?? 0,
  eggPrice: p?.eggPrice ?? 0,
  perCarton: p?.perCarton,
});

/** سعر الكرتونة من سعر القطعة */
export const cartonCostOf = (pieceCost: number, perCarton: number) => Math.round(pieceCost * perCarton * 1e4) / 1e4;

/** آخر سعر شراء للصنف — البضاعة اللي ليها كرتونة سعرها بيتكتب بالقطعة */
export const purchaseCost = (p?: Product, lastCost = 0): Pick<PurchaseLine, 'cartonCost' | 'pieceCost'> => ({
  cartonCost: lastCost,
  pieceCost: p && isPiece(p) && hasCartons(p) && lastCost > 0 ? lastCost / p.perCarton : undefined,
});

export const newPurchaseLine = (p?: Product, lastCost = 0): PurchaseLine => ({
  productId: p?.id ?? '',
  cartons: 0,
  eggs: 0,
  ...purchaseCost(p, lastCost),
  perCarton: p?.perCarton,
});
