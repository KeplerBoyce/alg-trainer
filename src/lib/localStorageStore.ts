import { writable } from "svelte/store";

export function localStorageStore<T>(key: string, initialValue: T, migrate?: (value: unknown) => T) {
  const parseValue = (raw: string): T => {
    const parsed: unknown = JSON.parse(raw);
    return migrate ? migrate(parsed) : (parsed as T);
  };

  let storedValue: T;
  if (typeof window !== 'undefined') {
    const item = localStorage.getItem(key);
    storedValue = item ? parseValue(item) : initialValue;
  } else {
    storedValue = initialValue;
  }

  const store = writable<T>(storedValue);

  if (typeof window !== 'undefined') {
    store.subscribe(value => {
      localStorage.setItem(key, JSON.stringify(value));
    });

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === key && event.newValue !== null) {
        store.set(parseValue(event.newValue));
      }
    };

    window.addEventListener('storage', handleStorageChange);

    return {
      subscribe: store.subscribe,
      set: store.set,
      update: store.update,
      destroy: () => {
        window.removeEventListener('storage', handleStorageChange);
      }
    };
  }

  return store;
}