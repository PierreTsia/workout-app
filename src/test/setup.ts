import "@testing-library/jest-dom/vitest"

// vitest 4's jsdom environment no longer exposes jsdom's localStorage (the
// document origin is opaque), so we provide a minimal in-memory Storage. Keys
// are stored as own enumerable properties (methods live on the prototype, so
// they're non-enumerable) so `Object.keys(localStorage)` behaves like the real
// thing. Drop this once the env exposes a real Storage again.
if (typeof globalThis.localStorage === "undefined") {
  class MemoryStorage implements Storage {
    [key: string]: unknown
    get length(): number {
      return Object.keys(this).length
    }
    clear(): void {
      Object.keys(this).forEach((key) => {
        Reflect.deleteProperty(this, key)
      })
    }
    getItem(key: string): string | null {
      return Object.prototype.hasOwnProperty.call(this, key)
        ? (Reflect.get(this, key) as string)
        : null
    }
    key(index: number): string | null {
      return Object.keys(this)[index] ?? null
    }
    removeItem(key: string): void {
      Reflect.deleteProperty(this, key)
    }
    setItem(key: string, value: string): void {
      Reflect.set(this, key, String(value))
    }
  }
  const memory = new MemoryStorage()
  globalThis.localStorage = memory
  if (typeof globalThis.window !== "undefined") {
    globalThis.window.localStorage = memory
  }
}

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

Element.prototype.scrollIntoView ??= () => {}

// jsdom implements no Pointer Capture API, and vaul (the Drawer) calls
// `setPointerCapture` on pointerdown — without these stubs a real Drawer in a
// test throws an uncaught TypeError and fails the run.
Element.prototype.setPointerCapture ??= () => {}
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.hasPointerCapture ??= () => false

beforeEach(() => {
  localStorage.clear()
})
