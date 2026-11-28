
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Package,
  X,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Boxes,
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react'
import api from './lib/api'

const initialForm = {
  name: '',
  sku: '',
  description: '',
  price: '',
  low_stock_threshold: '10',
  category_id: '',
}

function getErrorMessage(error) {
  const data = error?.response?.data

  if (typeof data?.message === 'string') return data.message
  if (typeof data?.error === 'string') return data.error
  if (typeof data?.msg === 'string') return data.msg

  if (error?.response?.status === 409) {
    return 'This product has transaction history and cannot be deleted.'
  }

  if (error?.response?.status === 401) {
    return 'Your session may have expired. Please log in again.'
  }

  if (error?.response?.status === 403) {
    return 'You do not have permission to perform this action.'
  }

  return error?.message || 'Something went wrong. Please try again.'
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)
}

function getStockStatus(product) {
  const stock = Number(product.current_stock) || 0
  const threshold = Number(product.low_stock_threshold) || 0

  if (stock === 0) {
    return {
      label: 'Out of stock',
      className: 'bg-red-50 text-red-700 ring-red-200',
    }
  }

  if (stock <= threshold) {
    return {
      label: 'Low stock',
      className: 'bg-amber-50 text-amber-700 ring-amber-200',
    }
  }

  return {
    label: 'In stock',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  }
}

function Modal({ title, subtitle, onClose, children, wide = false }) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`my-auto w-full rounded-2xl border border-slate-200 bg-white shadow-2xl ${
          wide ? 'max-w-2xl' : 'max-w-md'
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && (
              <p className="mt-1 text-sm leading-5 text-slate-500">
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={19} />
          </button>
        </div>

        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  )
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined

    const timeout = window.setTimeout(onClose, 4500)
    return () => window.clearTimeout(timeout)
  }, [toast, onClose])

  if (!toast) return null

  const isSuccess = toast.type === 'success'

  return (
    <div className="fixed right-4 top-4 z-[70] w-[calc(100%-2rem)] max-w-sm">
      <div
        role="status"
        className={`flex items-start gap-3 rounded-xl border bg-white p-4 shadow-xl ${
          isSuccess ? 'border-emerald-200' : 'border-red-200'
        }`}
      >
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            isSuccess
              ? 'bg-emerald-50 text-emerald-600'
              : 'bg-red-50 text-red-600'
          }`}
        >
          {isSuccess ? (
            <CheckCircle2 size={19} />
          ) : (
            <AlertCircle size={19} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            {isSuccess ? 'Success' : 'Action failed'}
          </p>
          <p className="mt-1 break-words text-sm leading-5 text-slate-600">
            {toast.message}
          </p>
        </div>

        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}

function Products() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [stockSaving, setStockSaving] = useState(false)

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({
    page: 1,
    per_page: 100,
    total: 0,
    total_pages: 1,
  })

  const [productModal, setProductModal] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [form, setForm] = useState(initialForm)
  const [formError, setFormError] = useState('')

  const [deleteProduct, setDeleteProduct] = useState(null)
  const [deleteError, setDeleteError] = useState('')

  const [stockModal, setStockModal] = useState(null)
  const [stockQuantity, setStockQuantity] = useState('')
  const [stockError, setStockError] = useState('')

  const [toast, setToast] = useState(null)

  const showToast = useCallback((type, message) => {
    setToast({ type, message })
  }, [])

  const closeToast = useCallback(() => {
    setToast(null)
  }, [])

  const loadCategories = useCallback(async () => {
    try {
      const response = await api.get('/categories')
      const data = response.data
      setCategories(Array.isArray(data) ? data : data?.categories || [])
    } catch {
      setCategories([])
    }
  }, [])

  const loadProducts = useCallback(async () => {
    setLoading(true)

    try {
      const response = await api.get('/products', {
        params: {
          page,
          per_page: 100,
        },
      })

      const data = response.data
      const productList = Array.isArray(data)
        ? data
        : data?.products || []

      setProducts(productList)

      if (data?.pagination) {
        setPagination(data.pagination)
      } else {
        setPagination({
          page: 1,
          per_page: 100,
          total: productList.length,
          total_pages: 1,
        })
      }
    } catch (error) {
      showToast('error', getErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [page, showToast])

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return products

    return products.filter((product) => {
      const category = categories.find(
        (item) => Number(item.id) === Number(product.category_id),
      )

      return [
        product.name,
        product.sku,
        product.description,
        category?.name,
      ].some((value) => String(value || '').toLowerCase().includes(query))
    })
  }, [products, categories, search])

  const openAddModal = () => {
    setEditingProduct(null)
    setForm(initialForm)
    setFormError('')
    setProductModal(true)
  }

  const openEditModal = (product) => {
    setEditingProduct(product)
    setForm({
      name: product.name || '',
      sku: product.sku || '',
      description: product.description || '',
      price: String(product.price ?? ''),
      low_stock_threshold: String(product.low_stock_threshold ?? 10),
      category_id:
        product.category_id == null ? '' : String(product.category_id),
    })
    setFormError('')
    setProductModal(true)
  }

  const closeProductModal = () => {
    if (saving) return
    setProductModal(false)
    setEditingProduct(null)
    setForm(initialForm)
    setFormError('')
  }

  const handleFormChange = (event) => {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
  }

  const handleProductSubmit = async (event) => {
    event.preventDefault()
    setFormError('')

    const name = form.name.trim()
    const sku = form.sku.trim()
    const price = Number(form.price)
    const threshold = Number(form.low_stock_threshold)

    if (!name || !sku || form.price === '') {
      setFormError('Product name, SKU and price are required.')
      return
    }

    if (!Number.isFinite(price) || price < 0) {
      setFormError('Enter a valid price greater than or equal to zero.')
      return
    }

    if (
      form.low_stock_threshold === '' ||
      !Number.isInteger(threshold) ||
      threshold < 0
    ) {
      setFormError('Low-stock threshold must be a non-negative whole number.')
      return
    }

    const payload = {
      name,
      sku,
      description: form.description.trim(),
      price,
      low_stock_threshold: threshold,
      category_id: form.category_id ? Number(form.category_id) : null,
    }

    setSaving(true)

    try {
      if (editingProduct) {
        await api.put(`/products/${editingProduct.id}`, payload)
        showToast('success', 'Product updated successfully.')
      } else {
        await api.post('/products', payload)
        showToast('success', 'Product added successfully.')
      }

      setProductModal(false)
      setEditingProduct(null)
      setForm(initialForm)
      await loadProducts()
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const openDeleteModal = (product) => {
    setDeleteProduct(product)
    setDeleteError('')
  }

  const closeDeleteModal = () => {
    if (deleting) return
    setDeleteProduct(null)
    setDeleteError('')
  }

  const handleDelete = async () => {
    if (!deleteProduct || deleting) return

    setDeleting(true)
    setDeleteError('')

    try {
      await api.delete(`/products/${deleteProduct.id}`)

      const deletedName = deleteProduct.name
      setDeleteProduct(null)
      setDeleteError('')
      showToast('success', `"${deletedName}" was deleted successfully.`)

      if (products.length === 1 && page > 1) {
        setPage((previous) => Math.max(1, previous - 1))
      } else {
        await loadProducts()
      }
    } catch (error) {
      const status = error?.response?.status
      const message = getErrorMessage(error)

      if (status === 409) {
        setDeleteError(
          'This product has inventory transaction history. It cannot be deleted because doing so could damage your stock records. Keep this product to preserve its history.',
        )
      } else {
        setDeleteError(message)
      }
    } finally {
      setDeleting(false)
    }
  }

  const openStockModal = (product, type) => {
    setStockModal({ product, type })
    setStockQuantity('')
    setStockError('')
  }

  const closeStockModal = () => {
    if (stockSaving) return
    setStockModal(null)
    setStockQuantity('')
    setStockError('')
  }

  const handleStockSubmit = async (event) => {
    event.preventDefault()
    setStockError('')

    const quantity = Number(stockQuantity)

    if (!Number.isInteger(quantity) || quantity <= 0) {
      setStockError('Enter a quantity greater than zero.')
      return
    }

    if (
      stockModal.type === 'out' &&
      quantity > Number(stockModal.product.current_stock)
    ) {
      setStockError('Quantity exceeds the current available stock.')
      return
    }

    setStockSaving(true)

    try {
      const endpoint =
        stockModal.type === 'in' ? 'stock-in' : 'stock-out'

      await api.post(
        `/products/${stockModal.product.id}/${endpoint}`,
        { quantity },
      )

      const message =
        stockModal.type === 'in'
          ? `Added ${quantity} unit(s) to stock.`
          : `Removed ${quantity} unit(s) from stock.`

      setStockModal(null)
      setStockQuantity('')
      showToast('success', message)
      await loadProducts()
    } catch (error) {
      setStockError(getErrorMessage(error))
    } finally {
      setStockSaving(false)
    }
  }

  const totalPages = Math.max(
    1,
    Number(pagination.total_pages) || 1,
  )

  return (
    <div className="min-h-full bg-slate-50/70 p-4 sm:p-6 lg:p-8">
      <Toast toast={toast} onClose={closeToast} />

      <div className="mx-auto max-w-[1500px] space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
              <Boxes size={16} />
              Inventory management
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Products
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage your products, stock levels and pricing.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100"
          >
            <Plus size={18} />
            Add product
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Products on this page
              </p>
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                <Package size={20} />
              </div>
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">
              {pagination.total ?? products.length}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Total products in inventory
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Low stock
              </p>
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
                <AlertTriangle size={20} />
              </div>
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">
              {products.filter(
                (product) =>
                  Number(product.current_stock) <=
                  Number(product.low_stock_threshold),
              ).length}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              On the currently loaded page
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Categories
              </p>
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                <Boxes size={20} />
              </div>
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">
              {categories.length}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Available product categories
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
            <div>
              <h2 className="font-semibold text-slate-900">
                Product inventory
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                View and manage your inventory records.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative sm:w-72">
                <Search
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, SKU, category..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  loadProducts()
                  loadCategories()
                }}
                disabled={loading}
                title="Refresh products"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={loading ? 'animate-spin' : ''}
                />
                Refresh
              </button>
            </div>
          </div>

          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
              <LoaderCircle size={28} className="animate-spin text-indigo-600" />
              <p className="text-sm">Loading products...</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
              <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
                <Package size={28} />
              </div>
              <h3 className="mt-4 font-semibold text-slate-900">
                {search ? 'No matching products' : 'No products found'}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                {search
                  ? 'Try another name, SKU or category.'
                  : 'Add your first product to start managing inventory.'}
              </p>
              {!search && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus size={16} />
                  Add product
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80">
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Product
                      </th>
                      <th className="px-4 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        SKU
                      </th>
                      <th className="px-4 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Category
                      </th>
                      <th className="px-4 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Price
                      </th>
                      <th className="px-4 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Stock
                      </th>
                      <th className="px-4 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Status
                      </th>
                      <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredProducts.map((product) => {
                      const status = getStockStatus(product)
                      const category = categories.find(
                        (item) =>
                          Number(item.id) === Number(product.category_id),
                      )

                      return (
                        <tr
                          key={product.id}
                          className="transition hover:bg-slate-50/70"
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                                <Package size={19} />
                              </div>
                              <div className="min-w-0">
                                <p className="max-w-xs truncate text-sm font-semibold text-slate-900">
                                  {product.name}
                                </p>
                                <p className="mt-1 max-w-xs truncate text-xs text-slate-500">
                                  {product.description || 'No description'}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700">
                              {product.sku}
                            </span>
                          </td>

                          <td className="px-4 py-4 text-sm text-slate-600">
                            {category?.name || 'Uncategorized'}
                          </td>

                          <td className="px-4 py-4 text-sm font-semibold text-slate-900">
                            {formatCurrency(product.price)}
                          </td>

                          <td className="px-4 py-4">
                            <p className="text-sm font-semibold text-slate-900">
                              {product.current_stock ?? 0} units
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Threshold: {product.low_stock_threshold ?? 10}
                            </p>
                          </td>

                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${status.className}`}
                            >
                              {status.label}
                            </span>
                          </td>

                          <td className="px-6 py-4">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openStockModal(product, 'in')}
                                title="Stock in"
                                aria-label={`Stock in for ${product.name}`}
                                className="rounded-lg p-2 text-emerald-600 transition hover:bg-emerald-50"
                              >
                                <ArrowDownToLine size={17} />
                              </button>

                              <button
                                type="button"
                                onClick={() => openStockModal(product, 'out')}
                                title="Stock out"
                                aria-label={`Stock out for ${product.name}`}
                                className="rounded-lg p-2 text-amber-600 transition hover:bg-amber-50"
                              >
                                <ArrowUpFromLine size={17} />
                              </button>

                              <button
                                type="button"
                                onClick={() => openEditModal(product)}
                                title="Edit product"
                                aria-label={`Edit ${product.name}`}
                                className="rounded-lg p-2 text-indigo-600 transition hover:bg-indigo-50"
                              >
                                <Pencil size={17} />
                              </button>

                              <button
                                type="button"
                                onClick={() => openDeleteModal(product)}
                                title="Delete product"
                                aria-label={`Delete ${product.name}`}
                                className="rounded-lg p-2 text-red-600 transition hover:bg-red-50"
                              >
                                <Trash2 size={17} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col justify-between gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:px-6">
                <p className="text-sm text-slate-500">
                  Showing{' '}
                  <span className="font-semibold text-slate-700">
                    {filteredProducts.length}
                  </span>{' '}
                  product(s) on this page
                  {pagination.total != null && (
                    <>
                      {' '}of{' '}
                      <span className="font-semibold text-slate-700">
                        {pagination.total}
                      </span>
                    </>
                  )}
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((previous) => Math.max(1, previous - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>

                  <span className="min-w-20 text-center text-sm text-slate-600">
                    Page {page} of {totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={page >= totalPages || loading}
                    onClick={() => setPage((previous) => Math.min(totalPages, previous + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {productModal && (
        <Modal
          title={editingProduct ? 'Edit product' : 'Add new product'}
          subtitle={
            editingProduct
              ? 'Update the product details below.'
              : 'Enter the details to add a product to your inventory.'
          }
          onClose={closeProductModal}
          wide
        >
          <form onSubmit={handleProductSubmit} className="space-y-5">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <p>{formError}</p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Product name <span className="text-red-500">*</span>
                </label>
                <input
                  name="name"
                  value={form.name}
                  onChange={handleFormChange}
                  required
                  maxLength={150}
                  placeholder="e.g. Wireless Keyboard"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  SKU <span className="text-red-500">*</span>
                </label>
                <input
                  name="sku"
                  value={form.sku}
                  onChange={handleFormChange}
                  required
                  maxLength={100}
                  placeholder="e.g. KEY-001"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Price (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  name="price"
                  value={form.price}
                  onChange={handleFormChange}
                  min="0"
                  step="0.01"
                  required
                  placeholder="0.00"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Category
                </label>
                <select
                  name="category_id"
                  value={form.category_id}
                  onChange={handleFormChange}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Low-stock threshold
                </label>
                <input
                  type="number"
                  name="low_stock_threshold"
                  value={form.low_stock_threshold}
                  onChange={handleFormChange}
                  min="0"
                  step="1"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleFormChange}
                  rows={3}
                  placeholder="Add product details..."
                  className="w-full resize-y rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeProductModal}
                disabled={saving}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving && <LoaderCircle size={16} className="animate-spin" />}
                {saving
                  ? 'Saving...'
                  : editingProduct
                    ? 'Save changes'
                    : 'Add product'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteProduct && (
        <Modal
          title="Delete product?"
          subtitle="Please review this action before continuing."
          onClose={closeDeleteModal}
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
              <Trash2 size={21} />
            </div>
            <div className="min-w-0">
              <p className="text-sm leading-6 text-slate-700">
                Are you sure you want to delete{' '}
                <span className="font-semibold text-slate-900">
                  {deleteProduct.name}
                </span>
                ?
              </p>
              <p className="mt-2 text-sm leading-5 text-slate-500">
                This action may be blocked if the product has inventory
                transaction history.
              </p>
            </div>
          </div>

          {deleteError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5"
            >
              <AlertTriangle
                size={19}
                className="mt-0.5 shrink-0 text-amber-600"
              />
              <div>
                <p className="text-sm font-semibold text-amber-900">
                  Product could not be deleted
                </p>
                <p className="mt-1 text-sm leading-5 text-amber-800">
                  {deleteError}
                </p>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeDeleteModal}
              disabled={deleting}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting || Boolean(deleteError)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deleting ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Trash2 size={16} />
              )}
              {deleting ? 'Deleting...' : 'Delete product'}
            </button>
          </div>
        </Modal>
      )}

      {stockModal && (
        <Modal
          title={stockModal.type === 'in' ? 'Stock in' : 'Stock out'}
          subtitle={`Product: ${stockModal.product.name}`}
          onClose={closeStockModal}
        >
          <form onSubmit={handleStockSubmit} className="space-y-5">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm text-slate-500">Current stock</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {stockModal.product.current_stock ?? 0} units
              </p>
            </div>

            {stockError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
                <p>{stockError}</p>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Quantity
              </label>
              <input
                type="number"
                value={stockQuantity}
                onChange={(event) => setStockQuantity(event.target.value)}
                min="1"
                step="1"
                required
                autoFocus
                placeholder="Enter quantity"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
              />
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeStockModal}
                disabled={stockSaving}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={stockSaving}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50 ${
                  stockModal.type === 'in'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {stockSaving && (
                  <LoaderCircle size={16} className="animate-spin" />
                )}
                {stockSaving
                  ? 'Processing...'
                  : stockModal.type === 'in'
                    ? 'Confirm stock in'
                    : 'Confirm stock out'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

export default Products




