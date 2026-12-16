import type { StockLock } from './types';

/** باسورد الجرد: بيتحفظ متشفّر (مش الباسورد نفسه) مع إعدادات المحل */

/** الباسورد قبل ما صاحب المحل يغيّره */
const DEFAULT_PASSWORD = '123';

/** عشان ١٢٣ و 123 يبقوا نفس الباسورد */
const latinDigits = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function hashOf(password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(latinDigits(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 300_000 }, key, 256);
  return toB64(new Uint8Array(bits));
}

export async function makeStockLock(password: string): Promise<StockLock> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: toB64(salt), hash: await hashOf(password, salt) };
}

export const checkStockLock = async (lock: StockLock | undefined, password: string) =>
  lock ? (await hashOf(password, fromB64(lock.salt))) === lock.hash : latinDigits(password) === DEFAULT_PASSWORD;
