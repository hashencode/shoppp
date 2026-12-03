// The preview is same-origin. Keep the outline and its label inside its viewport.
export function attachCanvasHover(doc: Document, nameFor: (id: string) => string | undefined) {
  const outline = doc.createElement('div')
  outline.className = 'storefront-editor-hover'
  outline.setAttribute('aria-hidden', 'true')
  const label = doc.createElement('span')
  label.className = 'storefront-editor-hover-label'
  outline.hidden = true
  outline.append(label)
  doc.body.append(outline)
  let point: { x: number; y: number } | null = null
  function clear() {
    outline.hidden = true
  }
  function refresh() {
    const target = point && doc.elementFromPoint(point.x, point.y)
    const region = target?.closest<HTMLElement>('[data-editor-instance]')
    const name = region?.dataset.editorInstance && nameFor(region.dataset.editorInstance)
    if (!target || !region || !name || !region.closest('[data-editor-mode="inspect"]')) {
      clear()
      return
    }
    // Page templates can wrap their editable content in a display:contents element.
    const box = region.classList.contains('storefront-editor-region')
      ? (Array.from(region.children).find((child) => child.contains(target)) ?? region)
      : region
    const rect = box.getBoundingClientRect()
    outline.dataset.regionId = region.dataset.editorInstance
    outline.style.left = rect.left + 'px'
    outline.style.top = rect.top + 'px'
    outline.style.width = rect.width + 'px'
    outline.style.height = rect.height + 'px'
    if (label.textContent !== name) label.textContent = name
    outline.hidden = false
    label.style.left =
      Math.max(0, Math.min(rect.left, doc.documentElement.clientWidth - label.offsetWidth)) + 'px'
    label.style.top =
      Math.max(0, Math.min(rect.top, doc.documentElement.clientHeight - label.offsetHeight)) + 'px'
  }
  function move(event: PointerEvent) {
    point = { x: event.clientX, y: event.clientY }
    refresh()
  }
  function leave() {
    point = null
    clear()
  }
  doc.addEventListener('pointermove', move)
  doc.documentElement.addEventListener('pointerleave', leave)
  doc.addEventListener('scroll', refresh, true)
  doc.defaultView?.addEventListener('resize', refresh)
  return {
    refresh,
    dispose() {
      clear()
      outline.remove()
      doc.removeEventListener('pointermove', move)
      doc.documentElement.removeEventListener('pointerleave', leave)
      doc.removeEventListener('scroll', refresh, true)
      doc.defaultView?.removeEventListener('resize', refresh)
    },
  }
}
