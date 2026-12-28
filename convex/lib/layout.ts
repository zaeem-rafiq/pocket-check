// The two layout faults that code measures. This is the one place that defines them.
// Ran in Revyl's cloud Chrome through webLayout.ts from 2026-12-22. Its unit tests use local test pages.

export const MIN_TARGET_PX = 44
export const VIEWPORT_WIDTH = 390

export interface LayoutMetrics {
  /** How far the page scrolls sideways: scrollWidth - innerWidth, never below 0. */
  sidewaysPx: number
  /** Visible links, buttons, inputs and role="button" elements under 44 px wide or high. */
  smallTargets: number
}

/**
 * Runs inside the measured page, so it must use nothing from this module.
 *
 * Sideways scroll: documentElement.scrollWidth - innerWidth. It is 0 when the page hides
 * sideways overflow, because then it does not scroll.
 *
 * Small tap target: an a[href], button, input (not hidden), select, textarea or [role="button"]
 * that is visible (rendered, not hidden, not transparent, larger than 1 x 1 px, not placed off the
 * top or left of the page) whose box, including what is inside it, is under 44 px in width or
 * height. Links inside running text count too.
 */
export function measureLayoutInPage(minTarget: number): LayoutMetrics {
  const root = document.documentElement
  const rootOverflow = getComputedStyle(root).overflowX
  const overflow = rootOverflow === 'visible' && document.body ? getComputedStyle(document.body).overflowX : rootOverflow
  const clipped = overflow === 'hidden' || overflow === 'clip'
  const sidewaysPx = clipped ? 0 : Math.max(0, root.scrollWidth - window.innerWidth)

  let smallTargets = 0
  const selector = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"]'
  for (const element of document.querySelectorAll(selector)) {
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    for (const part of [element, ...element.querySelectorAll('*')]) {
      const box = part.getBoundingClientRect()
      if (box.width <= 1 || box.height <= 1) continue
      left = Math.min(left, box.left)
      top = Math.min(top, box.top)
      right = Math.max(right, box.right)
      bottom = Math.max(bottom, box.bottom)
    }
    if (right === -Infinity) continue
    if (right + window.scrollX <= 0 || bottom + window.scrollY <= 0) continue
    if (Math.round(right - left) < minTarget || Math.round(bottom - top) < minTarget) smallTargets++
  }
  return { sidewaysPx, smallTargets }
}
