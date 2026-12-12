/** Persistence port. Feature modules depend on this, never on a concrete storage library. */
export interface KeyValueStore {
  read<T>(key: string, fallback: T): Promise<T>;
  write<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}
