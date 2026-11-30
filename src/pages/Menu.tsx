import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { getAllSellableProducts, createProduct, updateProduct, deleteProduct, setProductExtraCategories, getMenuCategories, createMenuCategory, updateMenuCategory, deleteMenuCategory, getIngredients, getUnits, getRecipeComponents, createRecipeComponent, updateRecipeComponent, deleteRecipeComponent, type SellableProduct, type MenuCategoryRow, type Ingredient, type RecipeComponent } from '../lib/dataService'
import { formatUsd } from '../lib/money'
import {
  UtensilsCrossed, Plus, Search, Pencil, Loader2, CheckCircle2,
  LayoutGrid, List, ImagePlus, X, Package, Eye, EyeOff, Tag, Trash2, CheckSquare, Square,
  ChevronUp, ChevronDown, Check, Flame, Zap, Star, CupSoda, Ban,
} from 'lucide-react'
import './Menu.css'
import './MenuV2.css'
import './MenuModals.css'
import { useLiveDataRefresh } from '../lib/liveDataRefresh'
import { PageSkeleton } from '../components/PageSkeleton'
import Toast from '../components/Toast'
import NumberStepper from '../components/NumberStepper'
import { confirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { StyledSelect } from '../components/StyledSelect'
import { LoadingSkeleton } from '../components/LoadingSkeleton'
import { SearchSelect } from '../components/SearchSelect'
import { formatProductTitle, formatSpanishText, normalizeForSearch } from '../lib/textFormat'
import { categoryLabel, classifyMenuCategory, menuItemRank, menuCategoryRank, isKnownCategory, hydrateMenuCategories, slugifyCategory, defaultMenuCategories } from '../lib/menuCategories'

const catLabel = categoryLabel
const EDIT_MODAL_EXIT_MS = 300
// Platos que se muestran al entrar y que suma cada toque de "Ver más platos".
const MENU_BATCH_SIZE = 12

const MENU_LABEL_OPTIONS: Array<{ value: SellableProduct['menuLabel'] | ''; label: string; icon: typeof Flame }> = [
  { value: '', label: 'Sin etiqueta', icon: Ban },
  { value: 'top_sales', label: 'Más vendido', icon: Flame },
  { value: 'new', label: 'Nuevo', icon: Zap },
  { value: 'recommended', label: 'Recomendado', icon: Star },
  { value: 'free_drink', label: 'Refresco gratis', icon: CupSoda },
]

function fileToScaledDataUrl(file: File, max = 500): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Imagen inválida'))
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const w = Math.round(img.width * scale), h = Math.round(img.height * scale)
        const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
        const ctx = canvas.getContext('2d'); if (!ctx) return reject(new Error('Sin canvas'))
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.75))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

interface Form { name: string; description: string; categories: string[]; emoji: string; price: string; cost: string; imageUrl: string | null; isActive: boolean; allowProteinExtras: boolean; menuLabel: SellableProduct['menuLabel'] }
interface RecipeDraft { key: string; id?: string; ingredientId: string | null; quantity: string; unitId: string; portionRecipeId?: string | null; preparationBatchId?: string | null; label?: string }
const emptyForm: Form = { name: '', description: '', categories: ['otros'], emoji: '', price: '', cost: '', imageUrl: null, isActive: true, allowProteinExtras: true, menuLabel: null }

export function Menu() {
  const location = useLocation()
  const navigate = useNavigate()
  const pendingProductEditRef = useRef<string | null>(null)
  const requestedProductEditId = (location.state as { editProductId?: unknown } | null)?.editProductId
  const [products, setProducts] = useState<SellableProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [undoRecipe, setUndoRecipe] = useState<{ productId: string; productName: string; components: RecipeComponent[] } | null>(null)
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [visibleCount, setVisibleCount] = useState(MENU_BATCH_SIZE)
  // Al buscar o filtrar, la lista vuelve a empezar.
  const restartList = () => setVisibleCount(MENU_BATCH_SIZE)
  const [isPhone, setIsPhone] = useState(() => window.matchMedia('(max-width: 600px)').matches)

  useEffect(() => {
    const phoneQuery = window.matchMedia('(max-width: 600px)')
    const updatePhoneLayout = () => setIsPhone(phoneQuery.matches)
    phoneQuery.addEventListener('change', updatePhoneLayout)
    return () => phoneQuery.removeEventListener('change', updatePhoneLayout)
  }, [])

  const [editing, setEditing] = useState<SellableProduct | null | 'new'>(null)
  const [editingClosing, setEditingClosing] = useState(false)
  const editCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [form, setForm] = useState<Form>(emptyForm)
  const [photoLibraryOpen, setPhotoLibraryOpen] = useState(false)
  const [photoLibrarySearch, setPhotoLibrarySearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [ingredients, setIngredients] = useState<Ingredient[]>([])
  const [units, setUnits] = useState<Array<{ id: string; name: string; symbol: string }>>([])
  const [recipeRows, setRecipeRows] = useState<RecipeDraft[]>([])
  const [beverageIngredientId, setBeverageIngredientId] = useState('')
  const [recipeLoading, setRecipeLoading] = useState(false)
  const [recipeLoadFailed, setRecipeLoadFailed] = useState(false)

  useEffect(() => {
    void Promise.all([getIngredients(), getUnits()]).then(([list, unitList]) => {
      setIngredients(list)
      setUnits(unitList)
    }).catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar el inventario'))
  }, [])

  useEffect(() => {
    if (editing) document.body.classList.add('modal-open')
    else document.body.classList.remove('modal-open')
    return () => document.body.classList.remove('modal-open')
  }, [editing])

  useEffect(() => () => {
    if (editCloseTimer.current) clearTimeout(editCloseTimer.current)
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
  }, [])

  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const [menuCats, setMenuCats] = useState<MenuCategoryRow[]>([])
  const [catManagerOpen, setCatManagerOpen] = useState(false)

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      const [catalog, fetchedCats] = await Promise.all([
        getAllSellableProducts(),
        getMenuCategories().catch(() => [] as MenuCategoryRow[]),
      ])
      const cats: MenuCategoryRow[] = fetchedCats.length
        ? fetchedCats
        : defaultMenuCategories().map((d) => ({ id: d.key, key: d.key, label: d.label, sortOrder: d.sortOrder, isActive: true }))
      hydrateMenuCategories(cats)
      setMenuCats(cats)
      const resolveCategory = (product: SellableProduct) =>
        product.category !== 'otros' && isKnownCategory(product.category)
          ? product.category
          : classifyMenuCategory(product.name, product.category)
      const resolveAll = (product: SellableProduct) => {
        const primary = resolveCategory(product)
        const extras = product.categories.filter((c) => c !== product.category)
        return { ...product, category: primary, categories: Array.from(new Set([primary, ...extras])) }
      }
      setProducts(catalog.filter(product => !product.isDelivery).map(resolveAll)
        .sort((a, b) => {
          const categoryDelta = menuCategoryRank(a.category) - menuCategoryRank(b.category)
          return categoryDelta || menuItemRank(a.name, a.category) - menuItemRank(b.name, b.category)
        }))
    }
    catch (e) { setError(e instanceof Error ? e.message : 'Error cargando el menú') }
    finally { if (!silent) setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  useLiveDataRefresh('menu', () => load(true))

  const flash = (m: string) => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    setUndoRecipe(null)
    setNotice(m)
    noticeTimerRef.current = setTimeout(() => { setNotice(''); noticeTimerRef.current = null }, 3000)
  }

  const undoRecipeDeletion = async () => {
    const pending = undoRecipe
    if (!pending) return
    try {
      await Promise.all(pending.components.map(component => createRecipeComponent({
        sellableProductId: pending.productId,
        ingredientId: component.ingredientId ?? undefined,
        preparationBatchId: component.preparationBatchId ?? undefined,
        portionRecipeId: component.portionRecipeId ?? undefined,
        quantity: component.quantity,
        unitId: component.unitId,
      })))
      setUndoRecipe(null)
      setNotice(`Receta de “${pending.productName}” restaurada`)
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
      noticeTimerRef.current = setTimeout(() => { setNotice(''); noticeTimerRef.current = null }, 3000)
      await load(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo restaurar la receta')
    }
  }

  // Categorías disponibles para asignar a un plato (todas las de la BD).
  const allCategoryKeys = useMemo(() => menuCats.map((c) => c.key), [menuCats])
  const categories = useMemo(() => allCategoryKeys.filter(category => products.some(product => product.categories.includes(category))), [allCategoryKeys, products])
  const summary = useMemo(() => ({
    total: products.length,
    active: products.filter((p) => p.isActive).length,
    inactive: products.filter((p) => !p.isActive).length,
    cats: categories.length,
  }), [products, categories])

  const filtered = useMemo(() => {
    const q = normalizeForSearch(search)
    return products.filter((p) => {
      if (q && !normalizeForSearch(p.name).includes(q)) return false
      if (catFilter !== 'all' && !p.categories.includes(catFilter)) return false
      if (statusFilter === 'active' && !p.isActive) return false
      if (statusFilter === 'inactive' && p.isActive) return false
      return true
    })
  }, [products, search, catFilter, statusFilter])

  const visibleProducts = filtered.slice(0, visibleCount)

  const prepareEditorOpen = () => {
    if (editCloseTimer.current) clearTimeout(editCloseTimer.current)
    editCloseTimer.current = null
    setEditingClosing(false)
  }
  const closeEditor = () => {
    if (!editing || editingClosing) return
    setEditingClosing(true)
    editCloseTimer.current = setTimeout(() => {
      setEditing(null)
      setEditingClosing(false)
      editCloseTimer.current = null
    }, EDIT_MODAL_EXIT_MS)
  }
  const openNew = () => { prepareEditorOpen(); setForm(emptyForm); setPhotoLibraryOpen(false); setPhotoLibrarySearch(''); setRecipeRows([]); setBeverageIngredientId(''); setRecipeLoadFailed(false); setEditing('new') }
  const openEdit = async (p: SellableProduct) => {
    prepareEditorOpen()
    setForm({ name: p.name, description: p.description ?? '', categories: p.categories.length ? p.categories : [p.category], emoji: p.emoji || '', price: String(p.salePrice), cost: p.cost != null ? String(p.cost) : '', imageUrl: p.imageUrl, isActive: p.isActive, allowProteinExtras: p.allowProteinExtras, menuLabel: p.menuLabel })
    setPhotoLibraryOpen(false)
    setPhotoLibrarySearch('')
    setEditing(p)
    setRecipeLoading(true)
    setRecipeLoadFailed(false)
    try {
      const components = await getRecipeComponents(p.id)
      setBeverageIngredientId(components.find((component) => component.ingredientId)?.ingredientId ?? '')
      setRecipeRows(components.map((component) => ({
        key: component.id, id: component.id, ingredientId: component.ingredientId,
        quantity: String(component.quantity), unitId: component.unitId,
        portionRecipeId: component.portionRecipeId, preparationBatchId: component.preparationBatchId,
        label: component.ingredientName ?? (component.portionRecipeId ? 'Receta de porción existente' : 'Lote preparado existente'),
      })))
    } catch (e) {
      setRecipeRows([])
      setBeverageIngredientId('')
      setRecipeLoadFailed(true)
      setError(e instanceof Error ? e.message : 'No se pudo cargar la receta del producto')
    } finally { setRecipeLoading(false) }
  }
  const openEditRef = useRef(openEdit)
  openEditRef.current = openEdit

  useEffect(() => {
    if (loading || typeof requestedProductEditId !== 'string' || !requestedProductEditId || pendingProductEditRef.current === requestedProductEditId) return
    const product = products.find(item => item.id === requestedProductEditId)
    if (!product) return
    pendingProductEditRef.current = requestedProductEditId
    setSearch(product.name)
    setCatFilter('all')
    setStatusFilter('all')
    setSelectMode(false)
    setSelectedIds(new Set())
    void openEditRef.current(product)
    navigate('/menu', { replace: true, state: null })
  }, [loading, navigate, products, requestedProductEditId])

  const selectedPrimaryCategory = useMemo(() => {
    const chosen = form.categories.length ? form.categories : ['otros']
    return [...chosen].sort((a, b) => menuCategoryRank(a) - menuCategoryRank(b))[0]
  }, [form.categories])
  const isBeverage = selectedPrimaryCategory === 'bebidas'
  const hasBeverageCategory = form.categories.includes('bebidas')
  const photoLibraryProducts = useMemo(() => {
    const query = normalizeForSearch(photoLibrarySearch)
    return products.filter(product => product.imageUrl && (editing === 'new' || !editing || product.id !== editing.id)
      && (!query || normalizeForSearch(product.name).includes(query)))
  }, [editing, photoLibrarySearch, products])
  const trackedIngredients = useMemo(() => ingredients.filter((ingredient) => ingredient.inventoryClass !== 'non_inventory'), [ingredients])
  const addRecipeRow = () => setRecipeRows((rows) => [...rows, {
    key: `new-${Date.now()}-${Math.random()}`, ingredientId: '', quantity: '1', unitId: '',
  }])
  const updateRecipeRow = (key: string, updates: Partial<RecipeDraft>) => setRecipeRows((rows) => rows.map((row) => row.key === key ? { ...row, ...updates } : row))
  const removeRecipeRow = (key: string) => setRecipeRows((rows) => rows.filter((row) => row.key !== key))
  const saveRecipeConfiguration = async (productId: string, beverage: boolean): Promise<RecipeComponent[]> => {
    const oldComponents = editing && editing !== 'new' ? await getRecipeComponents(productId) : []
    if (beverage) {
      const ingredient = trackedIngredients.find((item) => item.id === beverageIngredientId)
      if (!ingredient) throw new Error('Selecciona el artículo de inventario que se descontará por cada bebida vendida')
      const existing = recipeRows.find((row) => row.ingredientId || row.id)
      if (existing?.id) {
        await updateRecipeComponent(existing.id, { ingredientId: ingredient.id, quantity: 1, unitId: ingredient.unitId })
      } else {
        await createRecipeComponent({ sellableProductId: productId, ingredientId: ingredient.id, quantity: 1, unitId: ingredient.unitId })
      }
      const keepId = existing?.id
      const removed = oldComponents.filter(component => component.id !== keepId)
      for (const component of removed) await deleteRecipeComponent(component.id)
      return removed
    }

    const desiredIds = new Set(recipeRows.filter((row) => row.id).map((row) => row.id!))
    for (const row of recipeRows) {
      const quantity = Number.parseFloat(row.quantity.replace(',', '.'))
      if (!row.id && !row.ingredientId) continue
      if (!Number.isFinite(quantity) || quantity <= 0 || !row.unitId) throw new Error('Completa una cantidad y unidad válidas en cada componente de la receta')
      if (row.id) {
        await updateRecipeComponent(row.id, { ingredientId: row.ingredientId || undefined, quantity, unitId: row.unitId })
      } else if (row.ingredientId) {
        await createRecipeComponent({ sellableProductId: productId, ingredientId: row.ingredientId, quantity, unitId: row.unitId })
      }
    }
    const removed = oldComponents.filter(component => !desiredIds.has(component.id))
    for (const component of removed) await deleteRecipeComponent(component.id)
    return removed
  }

  const pickImage = async (file: File | undefined) => {
    if (!file) return
    try { setForm((f) => ({ ...f, imageUrl: '' })); const url = await fileToScaledDataUrl(file); setForm((f) => ({ ...f, imageUrl: url })) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo procesar la imagen') }
  }

  const toggleActive = async (p: SellableProduct) => {
    try { await updateProduct(p.id, { isActive: !p.isActive }); await load() }
    catch (e) { setError(e instanceof Error ? e.message : 'Error al cambiar estado') }
  }

  const handleDelete = async (p: SellableProduct) => {
    const ok = await confirmDialog({ title: 'Eliminar plato', message: `¿Eliminar "${p.name}" del menú de forma permanente?\n\nSi el plato tiene ventas registradas no se podrá eliminar; en ese caso usa "Ocultar".`, confirmText: 'Eliminar', danger: true })
    if (!ok) return
    setError('')
    try { await deleteProduct(p.id); flash(`"${p.name}" eliminado`); await load() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo eliminar el plato') }
  }

  const exitSelectMode = () => { setSelectMode(false); setSelectedIds(new Set()) }
  const toggleSelect = (id: string) => setSelectedIds((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const allFilteredSelected = filtered.length > 0 && filtered.every((p) => selectedIds.has(p.id))
  const toggleSelectAll = () => setSelectedIds((prev) => {
    if (allFilteredSelected) { const next = new Set(prev); filtered.forEach((p) => next.delete(p.id)); return next }
    const next = new Set(prev); filtered.forEach((p) => next.add(p.id)); return next
  })

  const handleBulkDelete = async () => {
    const targets = products.filter((p) => selectedIds.has(p.id))
    if (targets.length === 0) return
    const confirmed = await confirmDialog({ title: 'Eliminar platos', message: `¿Eliminar ${targets.length} plato${targets.length === 1 ? '' : 's'} de forma permanente?\n\nLos platos con ventas registradas no se podrán eliminar; se omitirán.`, confirmText: 'Eliminar', danger: true })
    if (!confirmed) return
    setBulkDeleting(true); setError('')
    let ok = 0; const failed: string[] = []
    for (const p of targets) {
      try { await deleteProduct(p.id); ok++ }
      catch { failed.push(p.name) }
    }
    setBulkDeleting(false); exitSelectMode()
    if (ok > 0) flash(`${ok} plato${ok === 1 ? '' : 's'} eliminado${ok === 1 ? '' : 's'}`)
    if (failed.length > 0) setError(`No se pudieron eliminar (tienen ventas): ${failed.join(', ')}`)
    await load()
  }

  // --- Gestión de categorías --------------------------------------------------
  const reloadCategories = async () => {
    const cats = await getMenuCategories()
    hydrateMenuCategories(cats); setMenuCats(cats)
  }

  const handleAddCategory = async (label: string) => {
    const clean = formatSpanishText(label.trim())
    if (!clean) return
    let key = slugifyCategory(clean)
    const existingKeys = new Set(menuCats.map((c) => c.key))
    if (existingKeys.has(key)) { let n = 2; while (existingKeys.has(`${key}_${n}`)) n++; key = `${key}_${n}` }
    const sortOrder = (menuCats.reduce((max, c) => Math.max(max, c.sortOrder), 0)) + 10
    setError('')
    try { await createMenuCategory({ key, label: clean, sortOrder }); flash(`Categoría "${clean}" creada`); await reloadCategories() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear la categoría') }
  }

  const handleRenameCategory = async (cat: MenuCategoryRow, label: string) => {
    const clean = formatSpanishText(label.trim())
    if (!clean || clean === cat.label) return
    setError('')
    try { await updateMenuCategory(cat.id, { label: clean }); flash('Nombre actualizado'); await reloadCategories() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo renombrar la categoría') }
  }

  const handleMoveCategory = async (index: number, dir: -1 | 1) => {
    const target = index + dir
    if (target < 0 || target >= menuCats.length) return
    const a = menuCats[index], b = menuCats[target]
    setError('')
    try { await Promise.all([updateMenuCategory(a.id, { sortOrder: b.sortOrder }), updateMenuCategory(b.id, { sortOrder: a.sortOrder })]); await reloadCategories() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo reordenar') }
  }

  const handleDeleteCategory = async (cat: MenuCategoryRow) => {
    const inUse = products.filter((p) => p.categories.includes(cat.key)).length
    if (inUse > 0) { setError(`No se puede eliminar "${cat.label}": tiene ${inUse} plato${inUse === 1 ? '' : 's'}. Muévelos a otra categoría primero.`); return }
    const ok = await confirmDialog({ title: 'Eliminar categoría', message: `¿Eliminar la categoría "${cat.label}"?`, confirmText: 'Eliminar', danger: true })
    if (!ok) return
    setError('')
    try { await deleteMenuCategory(cat.id); flash(`Categoría "${cat.label}" eliminada`); await reloadCategories() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo eliminar la categoría') }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !(parseFloat(form.price) >= 0)) { setError('Nombre y precio son obligatorios'); return }
    const chosen = form.categories.length ? form.categories : ['otros']
    const primary = [...chosen].sort((a, b) => menuCategoryRank(a) - menuCategoryRank(b))[0]
    const beverage = primary === 'bebidas'
    if (recipeLoading) { setError('Espera a que termine de cargar el inventario y la receta'); return }
    if (recipeLoadFailed) { setError('No se pudo leer la receta actual. Cierra y vuelve a abrir el producto antes de guardar.'); return }
    if (beverage && !trackedIngredients.some((item) => item.id === beverageIngredientId)) { setError('Selecciona el artículo de inventario que se descontará por cada bebida vendida'); return }
    setSaving(true); setError('')
    let createdProductId: string | null = null
    let removedRecipeComponents: RecipeComponent[] = []
    let successMessage = ''
    try {
      const payload = {
        name: formatProductTitle(form.name), description: formatSpanishText(form.description.trim()) || null,
        price: parseFloat(form.price) || 0, cost: form.cost.trim() ? parseFloat(form.cost) : null,
        category: isKnownCategory(primary) ? primary : classifyMenuCategory(form.name, primary), emoji: form.emoji || '', imageUrl: form.imageUrl, isActive: form.isActive, allowProteinExtras: form.allowProteinExtras && !hasBeverageCategory, menuLabel: form.menuLabel,
      }
      let productId: string
      if (editing === 'new') {
        // Evita que el trigger heredado cree una bebida espejo antes de guardar
        // el vínculo elegido explícitamente por quien administra el menú.
        productId = await createProduct(beverage ? { ...payload, category: 'otros', isActive: false } : payload)
        createdProductId = productId
        removedRecipeComponents = await saveRecipeConfiguration(productId, beverage)
        if (beverage) await updateProduct(productId, { category: payload.category, cost: trackedIngredients.find((item) => item.id === beverageIngredientId)?.pricePerUnit ?? payload.cost, isActive: payload.isActive })
        successMessage = `Plato "${payload.name}" creado`
      }
      else if (editing) {
        productId = editing.id
        removedRecipeComponents = await saveRecipeConfiguration(productId, beverage)
        await updateProduct(editing.id, beverage ? { ...payload, cost: trackedIngredients.find((item) => item.id === beverageIngredientId)?.pricePerUnit ?? payload.cost } : payload)
        successMessage = `"${payload.name}" actualizado`
      }
      else { productId = '' }
      if (productId) await setProductExtraCategories(productId, chosen, payload.category)

      // Optimistic update: add/update product in local state immediately
      if (productId) {
        const updated: SellableProduct = editing === 'new'
          ? { id: productId, isDelivery: false, name: payload.name, description: payload.description ?? '', category: payload.category, categories: chosen, emoji: payload.emoji, salePrice: payload.price, cost: payload.cost, imageUrl: payload.imageUrl, isActive: payload.isActive, allowProteinExtras: payload.allowProteinExtras, menuLabel: payload.menuLabel }
          : { ...(editing as SellableProduct), id: productId, name: payload.name, description: payload.description ?? '', category: payload.category, categories: chosen, emoji: payload.emoji, salePrice: payload.price, cost: payload.cost, imageUrl: payload.imageUrl, isActive: payload.isActive, allowProteinExtras: payload.allowProteinExtras, menuLabel: payload.menuLabel }
        setProducts(prev => editing === 'new' ? [...prev, updated] : prev.map(p => p.id === productId ? updated : p))
      }

      if (removedRecipeComponents.length > 0 && productId) {
        if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
        setUndoRecipe({ productId, productName: payload.name, components: removedRecipeComponents })
        setNotice(`${removedRecipeComponents.length} componente${removedRecipeComponents.length === 1 ? '' : 's'} quitado${removedRecipeComponents.length === 1 ? '' : 's'} de la receta`)
      } else {
        flash(successMessage)
      }

      closeEditor()
      // Silent background refresh to stay in sync (no loading spinner)
      void load(true)
    } catch (e) {
      let message = e instanceof Error ? e.message : 'Error al guardar el plato'
      if (createdProductId) {
        try { await deleteProduct(createdProductId) }
        catch { message += '. No se pudo revertir el producto creado; revisa el menú antes de volver a intentarlo.' }
      }
      setError(message)
    }
    finally { setSaving(false) }
  }

  if (loading) return <PageSkeleton cards={4} rows={6} hasTable={false} />

  const thumb = (p: SellableProduct, cls: string) => p.imageUrl ? <img className={cls} src={p.imageUrl} alt={p.name} loading="lazy" /> : <span className={cls}><UtensilsCrossed size={16} /></span>

  return (
    <div className="page mnu-page menu-v2 animate-fade-in">
      <header className="page-header">
        <div>
          <h1 className="page-title"><UtensilsCrossed size={22} className="page-title-icon" /> Menú</h1>
          <p className="page-subtitle">Organiza todos tus platos.</p>
        </div>
        <span className="menu-art" aria-hidden="true">
          <img src="/optimized/pedir-v2/platos/b65fdd1e.webp" alt="" />
          <img src="/optimized/pedir-v2/platos/a6d1d84a.webp" alt="" />
        </span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="mnu-select-btn" onClick={() => setCatManagerOpen(true)}><Tag size={15} /> Categorías</button>
          <button className="mnu-btn" onClick={openNew}><Plus size={16} /> Nuevo plato</button>
        </div>
      </header>

      {error && <Toast type="error" message={error} onClose={() => setError('')} />}
      {notice && <Toast type={undoRecipe ? 'info' : 'success'} message={notice} duration={undoRecipe ? 5000 : 3000} actionLabel={undoRecipe ? 'Deshacer' : undefined} onAction={undoRecipe ? () => { void undoRecipeDeletion() } : undefined} onClose={() => { setNotice(''); setUndoRecipe(null) }} />}

      <div className="mnu-summary">
        <div className="mnu-sum mnu-sum-primary"><span className="mnu-sum-ic"><Package size={20} /></span><div><div className="mnu-sum-lbl">Total platos</div><div className="mnu-sum-val" key={summary.total}>{summary.total}</div></div></div>
        <div className="mnu-sum mnu-sum-success"><span className="mnu-sum-ic"><Eye size={20} /></span><div><div className="mnu-sum-lbl">Activos (en venta)</div><div className="mnu-sum-val" key={summary.active}>{summary.active}</div></div></div>
        <div className="mnu-sum mnu-sum-muted"><span className="mnu-sum-ic"><EyeOff size={20} /></span><div><div className="mnu-sum-lbl">Inactivos</div><div className="mnu-sum-val" key={summary.inactive}>{summary.inactive}</div></div></div>
        <div className="mnu-sum mnu-sum-gold"><span className="mnu-sum-ic"><Tag size={20} /></span><div><div className="mnu-sum-lbl">Categorías</div><div className="mnu-sum-val" key={summary.cats}>{summary.cats}</div></div></div>
      </div>

      <div className="mnu-tools">
        <div className="mnu-search">
          <Search size={15} className="ic" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); restartList() }} placeholder="Buscar plato..." />
          {search && <button type="button" className="search-clear-btn search-clear-btn--floating" onClick={() => { setSearch(''); restartList() }} aria-label="Borrar búsqueda"><X size={13} /></button>}
        </div>
        <StyledSelect value={catFilter} onChange={(e) => { setCatFilter(e.target.value); restartList() }}><option value="all">Categoría: Todas</option>{categories.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}</StyledSelect>
        <StyledSelect value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as 'all' | 'active' | 'inactive'); restartList() }}><option value="all">Estado: Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option></StyledSelect>
        <div className="mnu-tools-actions">
          {selectMode
            ? <button className="mnu-select-btn active" onClick={exitSelectMode}><X size={15} /> Salir de selección</button>
            : <button className="mnu-select-btn" onClick={() => setSelectMode(true)}><CheckSquare size={15} /> Seleccionar</button>}
          <div className="mnu-view">
            <button className={!isPhone && view === 'grid' ? 'active' : ''} onClick={() => setView('grid')} aria-label="Cuadrícula"><LayoutGrid size={16} /></button>
            <button className={!isPhone && view === 'list' ? 'active' : ''} onClick={() => setView('list')} aria-label="Lista"><List size={16} /></button>
          </div>
        </div>
      </div>

      {selectMode && (
        <div className="mnu-bulk-bar">
          <button className="mnu-bulk-check" onClick={toggleSelectAll}>{allFilteredSelected ? <CheckSquare size={16} /> : <Square size={16} />} {allFilteredSelected ? 'Quitar todos' : 'Seleccionar todos'}</button>
          <span className="mnu-bulk-count">{selectedIds.size} seleccionado{selectedIds.size === 1 ? '' : 's'}</span>
          <button className="mnu-bulk-delete" onClick={handleBulkDelete} disabled={selectedIds.size === 0 || bulkDeleting}>{bulkDeleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Eliminar seleccionados</button>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title="No hay platos que coincidan"
          description="Prueba otro nombre o filtro."
          actionLabel="Nuevo plato"
          onAction={openNew}
        />
      ) : isPhone || view === 'grid' ? (
        <div className="mnu-grid">
          {visibleProducts.map((p, i) => {
            const selected = selectedIds.has(p.id)
            return (
            <div key={p.id} className={`mnu-card${p.isActive ? '' : ' off'}${selectMode ? ' selectable' : ''}${selected ? ' selected' : ''}`} style={{ animationDelay: `${(i % MENU_BATCH_SIZE) * 40}ms` }} onClick={selectMode ? () => toggleSelect(p.id) : () => openEdit(p)}>
              {selectMode && <span className="mnu-check" aria-hidden>{selected ? <CheckSquare size={20} /> : <Square size={20} />}</span>}
              {thumb(p, 'mnu-thumb')}
              <div className="mnu-card-body">
                <span className="mnu-card-name">{formatProductTitle(p.name)}</span>
                <span className="mnu-card-cat">{p.categories.map(catLabel).join(' · ')}</span>
                <div className="mnu-card-row">
                  <span className="mnu-price">{formatUsd(p.salePrice)}</span>
                  <span className={`mnu-badge ${p.isActive ? 'on' : 'off'}`}>{p.isActive ? 'Activo' : 'Inactivo'}</span>
                </div>
              </div>
              {!selectMode && (
              <div className="mnu-card-actions">
                <button className="mnu-act" onClick={(e) => { e.stopPropagation(); openEdit(p) }}><Pencil size={14} /> Editar</button>
                <button className="mnu-act" onClick={(e) => { e.stopPropagation(); toggleActive(p) }}>{p.isActive ? <><EyeOff size={14} /> Ocultar</> : <><Eye size={14} /> Activar</>}</button>
                <button className="mnu-act mnu-act-danger" onClick={(e) => { e.stopPropagation(); handleDelete(p) }} title="Eliminar plato" aria-label={`Eliminar ${p.name}`}><Trash2 size={14} /></button>
              </div>
              )}
            </div>
          )})}
        </div>
      ) : (
        <div className="mnu-table-wrap">
          <table className="mnu-table">
            <thead><tr>{selectMode && <th style={{ width: 40 }}><button className="mnu-icon-btn" onClick={toggleSelectAll} title="Seleccionar todos">{allFilteredSelected ? <CheckSquare size={16} /> : <Square size={16} />}</button></th>}<th>Plato</th><th>Categoría</th><th>Precio</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              {visibleProducts.map((p) => (
                <tr key={p.id} className={selectMode ? 'selectable' : 'mnu-row-clickable'} onClick={selectMode ? () => toggleSelect(p.id) : () => openEdit(p)}>
                  {selectMode && <td><span className="mnu-check-cell">{selectedIds.has(p.id) ? <CheckSquare size={18} /> : <Square size={18} />}</span></td>}
                  <td><div className="mnu-row-name">{thumb(p, 'mnu-row-thumb')}<div><strong>{formatProductTitle(p.name)}</strong>{p.description && <><br /><small style={{ color: '#71717a', display: 'block', maxWidth: 280, lineHeight: 1.35 }}>{p.description}</small></>}</div></div></td>
                  <td style={{ textTransform: 'capitalize', color: '#a1a1aa' }}>{p.categories.map(catLabel).join(' · ')}</td>
                  <td className="mnu-price" style={{ fontSize: 15 }}>{formatUsd(p.salePrice)}</td>
                  <td><button className={`mnu-switch ${p.isActive ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); toggleActive(p) }} title={p.isActive ? 'Activo' : 'Inactivo'} /></td>
                  <td><button className="mnu-icon-btn" onClick={(e) => { e.stopPropagation(); openEdit(p) }} title="Editar"><Pencil size={16} /></button>
                    <button className="mnu-icon-btn mnu-icon-danger" onClick={(e) => { e.stopPropagation(); handleDelete(p) }} title="Eliminar" aria-label={`Eliminar ${p.name}`}><Trash2 size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > MENU_BATCH_SIZE && (
        <div className="mnu-more">
          <span role="status">Mostrando {visibleProducts.length} de {filtered.length} platos</span>
          <i aria-hidden="true"><b style={{ width: `${(visibleProducts.length / filtered.length) * 100}%` }} /></i>
          {visibleProducts.length < filtered.length && (
            <button type="button" onClick={() => setVisibleCount((count) => count + MENU_BATCH_SIZE)}><ChevronDown size={18} /> Ver más platos</button>
          )}
        </div>
      )}

      {editing && createPortal(
        <div className={`mnu-modal-overlay ${editingClosing ? 'closing' : ''}`} onClick={closeEditor}>
          <form className={`mnu-modal mnu-product-modal fc-skin ${photoLibraryOpen ? 'mnu-product-modal-gallery-open' : ''}`} onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
            <div className="mnu-modal-header">
              <h3><UtensilsCrossed size={20} style={{ color: '#e11d2a' }} />{editing === 'new' ? 'Nuevo plato' : 'Editar plato'}</h3>
            </div>

            <div className="mnu-modal-body mnu-product-body">
              <aside className="mnu-product-aside">
                <div className="mnu-field mnu-photo-field">
                  <label>Foto del plato</label>
                  {form.imageUrl ? (
                    <div className="mnu-photo-card mnu-photo-card-filled">
                      <label className="mnu-photo-preview" title="Cambiar foto">
                        <img src={form.imageUrl} alt="Vista previa del plato" />
                        <span>Cambiar foto</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pickImage(e.target.files?.[0])} />
                      </label>
                      <div className="mnu-photo-info">
                        <small>JPG, PNG o WebP</small>
                        <label className="mnu-photo-change"><ImagePlus size={15} /> Cambiar foto<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pickImage(e.target.files?.[0])} /></label>
                      </div>
                      <button type="button" className="mnu-photo-delete" title="Quitar foto" aria-label="Quitar foto" onClick={() => setForm((f) => ({ ...f, imageUrl: null }))}><Trash2 size={16} /></button>
                    </div>
                  ) : (
                    <label className="mnu-photo-card mnu-photo-empty">
                      <span className="mnu-photo-empty-icon"><ImagePlus size={22} /></span>
                      <span className="mnu-photo-empty-copy"><strong>Selecciona una foto</strong><small>JPG, PNG o WebP</small></span>
                      <span className="mnu-photo-select">Subir foto</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pickImage(e.target.files?.[0])} />
                    </label>
                  )}
                  <button type="button" className="mnu-photo-library-toggle" aria-expanded={photoLibraryOpen} onClick={() => setPhotoLibraryOpen(open => !open)}>
                    <ImagePlus size={15} /> {photoLibraryOpen ? 'Cerrar galería' : 'Elegir foto de otro producto'}
                  </button>
                  {photoLibraryOpen && <div className="mnu-photo-library">
                    <input type="search" value={photoLibrarySearch} onChange={event => setPhotoLibrarySearch(event.target.value)} placeholder="Buscar producto con foto…" aria-label="Buscar producto con foto" />
                    <div className="mnu-photo-library-grid">
                      {photoLibraryProducts.map(product => <button type="button" key={product.id} className="mnu-photo-library-item" title={`Usar la foto de ${product.name}`} onClick={() => { setForm(current => ({ ...current, imageUrl: product.imageUrl })); setPhotoLibraryOpen(false); setPhotoLibrarySearch('') }}>
                        <img src={product.imageUrl!} alt="" loading="lazy" />
                        <span>{formatProductTitle(product.name)}</span>
                      </button>)}
                      {!photoLibraryProducts.length && <p className="mnu-photo-library-empty">No hay otros productos con foto que coincidan.</p>}
                    </div>
                  </div>}
                </div>

                <div className="mnu-product-status">
                  <div><strong>Disponible en el menú</strong><small>{form.isActive ? 'Los clientes pueden verlo y pedirlo.' : 'El plato permanecerá oculto.'}</small></div>
                  <button type="button" className={`mnu-switch ${form.isActive ? 'on' : ''}`} aria-label={form.isActive ? 'Desactivar plato' : 'Activar plato'} onClick={() => setForm((f) => ({ ...f, isActive: !f.isActive }))} />
                </div>
                {!hasBeverageCategory && <div className="mnu-product-status mnu-protein-extras-status">
                  <div><strong>Permitir extra de proteína</strong><small>{form.allowProteinExtras ? 'El cliente podrá añadir proteína adicional a este plato.' : 'Este plato se ofrecerá sin proteína adicional.'}</small></div>
                  <button type="button" className={`mnu-switch ${form.allowProteinExtras ? 'on' : ''}`} aria-label={form.allowProteinExtras ? 'Desactivar extra de proteína' : 'Activar extra de proteína'} aria-pressed={form.allowProteinExtras} onClick={() => setForm((f) => ({ ...f, allowProteinExtras: !f.allowProteinExtras }))} />
                </div>}
              </aside>

              <section className="mnu-product-main">
                <div className="mnu-product-section mnu-info-section">
                  <div className="mnu-product-section-title">Información del plato</div>
                  <div className="mnu-field"><label>Nombre del plato *</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Arroz Frito Especial" required /></div>
                  <div className="mnu-field"><label>Descripción</label><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe los ingredientes o qué incluye" /></div>
                </div>

                <div className="mnu-product-section mnu-price-section">
                  <div className="mnu-product-section-title">Precio</div>
                  <div className="mnu-row2">
                    <div className="mnu-field"><label>Precio de venta *</label><NumberStepper prefix="$" step={0.01} min={0} value={form.price} onChange={(v) => setForm({ ...form, price: v })} placeholder="0.00" required /></div>
                    <div className="mnu-field"><label>Costo estimado</label><NumberStepper prefix="$" step={0.01} min={0} value={form.cost} onChange={(v) => setForm({ ...form, cost: v })} placeholder="Opcional" /></div>
                  </div>
                </div>

                <div className="mnu-product-section mnu-category-section">
                  <div className="mnu-product-section-title">Categorías <small>Elige una o varias</small></div>
                  <div className="mnu-cat-chips">
                    {menuCats.map((c) => {
                      const on = form.categories.includes(c.key)
                      return (
                        <button type="button" key={c.key} className={`mnu-cat-chip ${on ? 'on' : ''}`}
                          onClick={() => setForm((f) => {
                            const categories = on ? f.categories.filter((k) => k !== c.key) : [...f.categories, c.key]
                            const hasBeverage = categories.includes('bebidas')
                            return { ...f, categories, allowProteinExtras: hasBeverage ? false : f.allowProteinExtras || f.categories.includes('bebidas') }
                          })}>
                          {on && <Check size={13} />}{c.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
                {isBeverage ? (
                  <div className="mnu-product-section mnu-recipe-section">
                    <div className="mnu-product-section-title">Descuento de inventario <small>Vincula la bebida existente</small></div>
                    <p className="mnu-recipe-help">Cada venta descontará 1 {trackedIngredients.find((item) => item.id === beverageIngredientId)?.unitSymbol || 'unidad'} del artículo seleccionado. No se creará otro producto en inventario.</p>
                    <SearchSelect
                      options={trackedIngredients.map((item) => ({ value: item.id, label: `${item.name} · ${item.currentStock} ${item.unitSymbol} disponibles` }))}
                      value={beverageIngredientId}
                      onChange={(id) => {
                        setBeverageIngredientId(id)
                        const selectedIngredient = trackedIngredients.find((item) => item.id === id)
                        if (selectedIngredient?.pricePerUnit != null) setForm((current) => ({ ...current, cost: String(selectedIngredient.pricePerUnit) }))
                      }}
                      placeholder="Buscar bebida en inventario..."
                      emptyText="No hay artículos activos en inventario"
                      disabled={recipeLoading || saving}
                    />
                    {trackedIngredients.length === 0 && <small className="mnu-recipe-warning">Crea primero la bebida en Inventario para poder enlazarla.</small>}
                  </div>
                ) : (
                  <div className="mnu-product-section mnu-recipe-section">
                    <div className="mnu-product-section-title">Receta e inventario <small>Descuenta ingredientes al vender</small></div>
                    <p className="mnu-recipe-help">Añade los ingredientes y cantidades que consume una porción. Si no configuras componentes, este plato no descontará inventario.</p>
                    {recipeLoading ? <LoadingSkeleton label="Cargando receta" count={3} /> : (
                      <>
                        {recipeRows.map((row) => {
                          const ingredient = trackedIngredients.find((item) => item.id === row.ingredientId)
                          const unitOptions = units.length ? units : (ingredient ? [{ id: ingredient.unitId, name: ingredient.unitName, symbol: ingredient.unitSymbol }] : [])
                          return (
                            <div className="mnu-recipe-row" key={row.key}>
                              <div className="mnu-recipe-ingredient">
                                {ingredient && <span className="mnu-recipe-name">{ingredient.name} · {ingredient.currentStock} {ingredient.unitSymbol}</span>}
                                {row.ingredientId ? <SearchSelect mobileLabel="Cambiar ingrediente" options={trackedIngredients.map((item) => ({ value: item.id, label: `${item.name} · ${item.currentStock} ${item.unitSymbol}` }))} value={row.ingredientId} onChange={(id) => {
                                  const selectedIngredient = trackedIngredients.find((item) => item.id === id)
                                  updateRecipeRow(row.key, { ingredientId: id, unitId: selectedIngredient?.unitId ?? row.unitId })
                                }} placeholder="Buscar ingrediente…" emptyText="Sin ingredientes" disabled={saving} /> : row.id ? <span className="mnu-recipe-legacy">{row.label || 'Componente de receta existente'}</span> : <SearchSelect options={trackedIngredients.map((item) => ({ value: item.id, label: `${item.name} · ${item.currentStock} ${item.unitSymbol}` }))} value="" onChange={(id) => {
                                  const selectedIngredient = trackedIngredients.find((item) => item.id === id)
                                  updateRecipeRow(row.key, { ingredientId: id, unitId: selectedIngredient?.unitId ?? '' })
                                }} placeholder="Buscar ingrediente…" emptyText="Sin ingredientes" disabled={saving} />}
                              </div>
                              <input className="mnu-recipe-quantity" aria-label="Cantidad por porción" inputMode="decimal" value={row.quantity} onChange={(event) => updateRecipeRow(row.key, { quantity: event.target.value })} disabled={saving} />
                              <StyledSelect className="mnu-recipe-unit" aria-label="Unidad" value={row.unitId} onChange={(event) => updateRecipeRow(row.key, { unitId: event.target.value })} disabled={saving || Boolean(row.id && !row.ingredientId && !row.portionRecipeId && !row.preparationBatchId)}>
                                <option value="">Unidad</option>{unitOptions.map((unit) => <option key={unit.id} value={unit.id}>{unit.symbol}</option>)}
                              </StyledSelect>
                              <button type="button" className="mnu-recipe-remove" onClick={() => removeRecipeRow(row.key)} aria-label="Quitar ingrediente" title="Quitar ingrediente" disabled={saving}><Trash2 size={15} /></button>
                            </div>
                          )
                        })}
                        <button type="button" className="mnu-recipe-add" onClick={addRecipeRow} disabled={saving || trackedIngredients.length === 0}><Plus size={14} /> Agregar ingrediente</button>
                      </>
                    )}
                  </div>
                )}
                <div className="mnu-product-section">
                  <div className="mnu-product-section-title">Etiqueta del plato <small>Visible para los clientes</small></div>
                  <div className="mnu-cat-chips mnu-label-chips" role="radiogroup" aria-label="Etiqueta del plato">
                    {MENU_LABEL_OPTIONS.map(opt => {
                      const on = (form.menuLabel ?? '') === opt.value
                      const Icon = opt.icon
                      return (
                        <button
                          type="button"
                          key={opt.value || 'none'}
                          role="radio"
                          aria-checked={on}
                          className={`mnu-cat-chip mnu-label-chip ${on ? 'on' : ''}`}
                          onClick={() => setForm({ ...form, menuLabel: (opt.value || null) as SellableProduct['menuLabel'] })}
                        >
                          <Icon size={13} />{opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>
            </div>

            <div className="mnu-modal-actions">
              <button type="button" className="mnu-cancel" onClick={closeEditor}>Cancelar</button>
              <button type="submit" className="mnu-btn" disabled={saving}>{saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} {editing === 'new' ? 'Crear plato' : 'Guardar cambios'}</button>
            </div>
          </form>
        </div>,
        document.body,
      )}

      {catManagerOpen && (
        <CategoryManager
          cats={menuCats}
          products={products}
          onClose={() => setCatManagerOpen(false)}
          onAdd={handleAddCategory}
          onRename={handleRenameCategory}
          onMove={handleMoveCategory}
          onDelete={handleDeleteCategory}
        />
      )}
    </div>
  )
}

interface CategoryManagerProps {
  cats: MenuCategoryRow[]
  products: SellableProduct[]
  onClose: () => void
  onAdd: (label: string) => Promise<void>
  onRename: (cat: MenuCategoryRow, label: string) => Promise<void>
  onMove: (index: number, dir: -1 | 1) => Promise<void>
  onDelete: (cat: MenuCategoryRow) => Promise<void>
}

function CategoryManager({ cats, products, onClose, onAdd, onRename, onMove, onDelete }: CategoryManagerProps) {
  const [newLabel, setNewLabel] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [closing, setClosing] = useState(false)

  const requestClose = () => {
    if (closing) return
    setClosing(true)
    window.setTimeout(() => {
      onClose()
    }, 200)
  }

  const countFor = (key: string) => products.filter((p) => p.category === key).length

  const submitNew = async () => {
    if (!newLabel.trim() || busy) return
    setBusy(true); await onAdd(newLabel); setNewLabel(''); setBusy(false)
  }
  const submitRename = async (cat: MenuCategoryRow) => {
    if (busy) return
    setBusy(true); await onRename(cat, editLabel); setEditingId(null); setBusy(false)
  }

  return createPortal(
    <div className={`mnu-modal-overlay ${closing ? 'closing' : ''}`} onClick={requestClose}>
      <div className="mnu-modal mnu-cat-modal fc-skin" onClick={(e) => e.stopPropagation()}>
        <div className="mnu-modal-header">
          <h3><Tag size={18} style={{ color: '#e11d2a' }} />Categorías del menú</h3>
        </div>

        <div className="mnu-modal-body">
          <p className="page-subtitle" style={{ margin: '4px 0 12px', whiteSpace: 'nowrap' }}>Crea, renombra y reordena tus categorías.</p>

          <div className="mnu-cat-add">
            <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void submitNew() }} placeholder="Nueva categoría (ej. Postres)" />
            <button className="mnu-btn" onClick={() => void submitNew()} disabled={!newLabel.trim() || busy}><Plus size={15} /> Agregar</button>
          </div>

          <div className="mnu-cat-list">
            {cats.map((cat, index) => (
              <div key={cat.id} className="mnu-cat-row">
                <div className="mnu-cat-order">
                  <button className="mnu-icon-btn" onClick={() => void onMove(index, -1)} disabled={index === 0 || busy} title="Subir"><ChevronUp size={15} /></button>
                  <button className="mnu-icon-btn" onClick={() => void onMove(index, 1)} disabled={index === cats.length - 1 || busy} title="Bajar"><ChevronDown size={15} /></button>
                </div>
                {editingId === cat.id ? (
                  <input className="mnu-cat-edit" autoFocus value={editLabel} onChange={(e) => setEditLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void submitRename(cat); if (e.key === 'Escape') setEditingId(null) }} />
                ) : (
                  <div className="mnu-cat-name"><strong>{cat.label}</strong><span>{countFor(cat.key)} plato{countFor(cat.key) === 1 ? '' : 's'}</span></div>
                )}
                <div className="mnu-cat-actions">
                  {editingId === cat.id ? (
                    <>
                      <button className="mnu-icon-btn" onClick={() => void submitRename(cat)} title="Guardar"><Check size={16} /></button>
                      <button className="mnu-icon-btn" onClick={() => setEditingId(null)} title="Cancelar"><X size={16} /></button>
                    </>
                  ) : (
                    <>
                      <button className="mnu-icon-btn" onClick={() => { setEditingId(cat.id); setEditLabel(cat.label) }} title="Renombrar"><Pencil size={16} /></button>
                      <button className="mnu-icon-btn mnu-icon-danger" onClick={() => void onDelete(cat)} title="Eliminar"><Trash2 size={16} /></button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mnu-modal-actions">
          <button type="button" className="mnu-btn" onClick={requestClose}>Listo</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
