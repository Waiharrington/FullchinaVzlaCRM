/**
 * Hace que todos los campos de varias líneas crezcan con su contenido, para leer
 * el texto completo. Se instala una sola vez y cubre los que aparezcan después.
 * (Safari de iPhone todavía no permite hacerlo solo con CSS.)
 */
export function installTextareaAutoGrow(root: Document = document) {
  if (typeof MutationObserver === 'undefined') return () => undefined

  const widths = new WeakMap<Element, number>()
  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => {
    // Solo importa el ancho (o pasar de oculto a visible): el alto lo ponemos nosotros.
    for (const { target, contentRect } of entries) {
      if (widths.get(target) === contentRect.width) continue
      widths.set(target, contentRect.width)
      schedule(target as HTMLTextAreaElement)
    }
  })

  const fit = (field: HTMLTextAreaElement) => {
    if (!field.isConnected) return
    const set = (property: string, value: string) => field.style.setProperty(property, value, 'important')
    // Al encoger el campo para medirlo, la pantalla no debe saltar.
    const scrolled: Array<[Element, number]> = []
    for (let parent = field.parentElement; parent; parent = parent.parentElement) {
      if (parent.scrollTop) scrolled.push([parent, parent.scrollTop])
    }
    set('height', 'auto')
    const content = field.scrollHeight
    if (content > 0) {
      set('height', `${content + field.offsetHeight - field.clientHeight}px`)
      set('max-height', 'none')
      set('overflow-y', 'hidden')
      set('resize', 'none')
      set('flex-shrink', '0')
    }
    for (const [parent, top] of scrolled) parent.scrollTop = top
  }

  const pending = new Set<HTMLTextAreaElement>()
  const schedule = (field: HTMLTextAreaElement) => {
    if (pending.size === 0) {
      queueMicrotask(() => {
        const fields = [...pending]
        pending.clear()
        fields.forEach(fit)
      })
    }
    pending.add(field)
  }

  const watched = new WeakSet<HTMLTextAreaElement>()
  const watch = (field: HTMLTextAreaElement) => {
    if (!watched.has(field)) {
      watched.add(field)
      sizes?.observe(field)
    }
    schedule(field)
  }

  const scan = (node: Node) => {
    if (node instanceof HTMLTextAreaElement) watch(node)
    else if (node instanceof Element) node.querySelectorAll('textarea').forEach(watch)
  }

  const onEdit = (event: Event) => {
    if (event.target instanceof HTMLTextAreaElement) watch(event.target)
  }

  const changes = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach(scan)
      // React escribe el valor de un campo cambiando su texto interno.
      const owner = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement
      if (owner instanceof HTMLTextAreaElement) watch(owner)
    }
  })

  changes.observe(root.body, { childList: true, subtree: true, characterData: true })
  root.addEventListener('input', onEdit, true)
  root.addEventListener('focusin', onEdit, true)
  scan(root.body)

  return () => {
    changes.disconnect()
    sizes?.disconnect()
    root.removeEventListener('input', onEdit, true)
    root.removeEventListener('focusin', onEdit, true)
  }
}
