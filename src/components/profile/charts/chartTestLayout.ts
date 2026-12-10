const CHART_WIDTH = 400
const CHART_HEIGHT = 220

const sizedRect = (): DOMRect => ({
  width: CHART_WIDTH,
  height: CHART_HEIGHT,
  top: 0,
  left: 0,
  bottom: CHART_HEIGHT,
  right: CHART_WIDTH,
  x: 0,
  y: 0,
  toJSON: () => ({}),
})

const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect
const originalClientWidth = Object.getOwnPropertyDescriptor(
  Element.prototype,
  "clientWidth",
)
const originalClientHeight = Object.getOwnPropertyDescriptor(
  Element.prototype,
  "clientHeight",
)
const OriginalResizeObserver = globalThis.ResizeObserver

const isMeasuredElement = (element: Element): boolean =>
  element.classList.contains("recharts-responsive-container") ||
  element.hasAttribute("data-chart")

class ImmediateResizeObserver implements ResizeObserver {
  readonly #callback: ResizeObserverCallback

  constructor(callback: ResizeObserverCallback) {
    this.#callback = callback
  }

  observe(target: Element): void {
    const rect = target.getBoundingClientRect()
    this.#callback(
      [
        {
          target,
          contentRect: rect,
          borderBoxSize: [],
          contentBoxSize: [],
          devicePixelContentBoxSize: [],
        },
      ],
      this,
    )
  }

  unobserve(): void {}
  disconnect(): void {}
}

/**
 * jsdom reports 0×0 boxes, and Recharts' ResponsiveContainer then refuses to
 * paint. Give ChartContainer a real size so axis ticks exist in tests. Recharts
 * 3.11 measures via `clientWidth/clientHeight` (see `getElementSize`), so both
 * those and `getBoundingClientRect` are stubbed.
 */
export function stubChartLayout(): void {
  Element.prototype.getBoundingClientRect = function getBoundingClientRect() {
    if (isMeasuredElement(this)) {
      return sizedRect()
    }
    return originalGetBoundingClientRect.call(this)
  }
  Object.defineProperty(Element.prototype, "clientWidth", {
    configurable: true,
    get(this: Element) {
      return isMeasuredElement(this) ? CHART_WIDTH : 0
    },
  })
  Object.defineProperty(Element.prototype, "clientHeight", {
    configurable: true,
    get(this: Element) {
      return isMeasuredElement(this) ? CHART_HEIGHT : 0
    },
  })
  globalThis.ResizeObserver = ImmediateResizeObserver
}

export function restoreChartLayout(): void {
  Element.prototype.getBoundingClientRect = originalGetBoundingClientRect
  if (originalClientWidth) {
    Object.defineProperty(Element.prototype, "clientWidth", originalClientWidth)
  }
  if (originalClientHeight) {
    Object.defineProperty(Element.prototype, "clientHeight", originalClientHeight)
  }
  globalThis.ResizeObserver = OriginalResizeObserver
}
