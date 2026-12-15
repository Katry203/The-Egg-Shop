import type { Product, PurchaseLine, SaleLine } from './types';

export const newSaleLine = (p?: Product): SaleLine => ({
  productId: p?.id ?? '',
  cartons: 0,
  eggs: 0,
  cartonPrice: p?.cartonPrice ?? 0,
  eggPrice: p?.eggPrice ?? 0,
  perCarton: p?.perCarton,
});

export const newPurchaseLine = (p?: Product, lastCost = 0): PurchaseLine => ({
  productId: p?.id ?? '',
  cartons: 0,
  eggs: 0,
  cartonCost: lastCost,
  perCarton: p?.perCarton,
});
