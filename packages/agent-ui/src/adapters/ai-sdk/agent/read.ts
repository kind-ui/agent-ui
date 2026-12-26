/** `value[key]` when `value` is an object. */
export const field = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;

export const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

export const count = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** `T` whose fields may be `undefined`, for what an event may leave out. */
export type Loose<T> = { [K in keyof T]?: T[K] | undefined };

/** `value` without its `undefined` fields, so a chunk holds only what the agent said. */
export const defined = <T extends object>(value: Loose<T>): T =>
  Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as T;
