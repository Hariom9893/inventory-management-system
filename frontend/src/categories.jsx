
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Tags,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  LoaderCircle,
  RefreshCw,
  Package,
  CalendarDays,
} from 'lucide-react'
import api from './lib/api'

function getErrorMessage(error) {
  const data = error?.response?.data

  if (typeof data?.error === 'string') return data.error
  if (typeof data?.message === 'string') return data.message
  if (typeof data?.msg === 'string') return data.msg

  if (error?.response?.status === 409) {
    return 'This category cannot be changed because it conflicts with existing records.'
  }

  if (error?.response?.status === 401) {
    return 'Your session may have expired. Please log in again.'
  }

  if (error?.response?.status === 403) {
    return 'You do not have permission to perform this action.'
  }

  return error?.message || 'Something went wrong. Please try again.'
}

function formatDate(value) {
  if (!value) return '—'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function Modal({ title, subtitle, onClose, children }) {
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
        className="my-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl"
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
          onClick={onClose}
          aria-label="Dismiss notification"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}

function Categories() {
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [search, setSearch] = useState('')
  const [categoryModal, setCategoryModal] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [categoryName, setCategoryName] = useState('')
  const [formError, setFormError] = useState('')

  const [deleteCategory, setDeleteCategory] = useState(null)
  const [deleteError, setDeleteError] = useState('')

  const [toast, setToast] = useState(null)

  const showToast = useCallback((type, message) => {
    setToast({ type, message })
  }, [])

  const closeToast = useCallback(() => {
    setToast(null)
  }, [])

  const loadCategories = useCallback(async () => {
    setLoading(true)

    try {
      const response = await api.get('/categories')
      const data = response.data

      setCategories(Array.isArray(data) ? data : data?.categories || [])
    } catch (error) {
      showToast('error', getErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase()

    if (!query) return categories

    return categories.filter((category) =>
      String(category.name || '').toLowerCase().includes(query),
    )
  }, [categories, search])

  const openAddModal = () => {
    setEditingCategory(null)
    setCategoryName('')
    setFormError('')
    setCategoryModal(true)
  }

  const openEditModal = (category) => {
    setEditingCategory(category)
    setCategoryName(category.name || '')
    setFormError('')
    setCategoryModal(true)
  }

  const closeCategoryModal = () => {
    if (saving) return

    setCategoryModal(false)
    setEditingCategory(null)
    setCategoryName('')
    setFormError('')
  }

  const handleCategorySubmit = async (event) => {
    event.preventDefault()
    setFormError('')

    const name = categoryName.trim()

    if (!name) {
      setFormError('Category name is required.')
      return
    }

    if (name.length > 100) {
      setFormError('Category name cannot exceed 100 characters.')
      return
    }

    setSaving(true)

    try {
      if (editingCategory) {
        await api.put(`/categories/${editingCategory.id}`, { name })
        showToast('success', 'Category updated successfully.')
      } else {
        await api.post('/categories', { name })
        showToast('success', 'Category created successfully.')
      }

      setCategoryModal(false)
      setEditingCategory(null)
      setCategoryName('')
      setFormError('')

      await loadCategories()
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const openDeleteModal = (category) => {
    setDeleteCategory(category)
    setDeleteError('')
  }

  const closeDeleteModal = () => {
    if (deleting) return

    setDeleteCategory(null)
    setDeleteError('')
  }

  const handleDelete = async () => {
    if (!deleteCategory || deleting) return

    setDeleting(true)
    setDeleteError('')

    try {
      await api.delete(`/categories/${deleteCategory.id}`)

      const deletedName = deleteCategory.name

      setDeleteCategory(null)
      setDeleteError('')

      showToast('success', `"${deletedName}" deleted successfully.`)
      await loadCategories()
    } catch (error) {
      if (error?.response?.status === 409) {
        setDeleteError(
          'This category contains linked products. Move those products to another category or remove their category assignment before deleting this category.',
        )
      } else {
        setDeleteError(getErrorMessage(error))
      }
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="min-h-full bg-slate-50/70 p-4 sm:p-6 lg:p-8">
      <Toast toast={toast} onClose={closeToast} />

      <div className="mx-auto max-w-[1500px] space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
              <Tags size={16} />
              Inventory management
            </div>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Categories
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Organize products into categories and keep your inventory structured.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100"
          >
            <Plus size={18} />
            Add category
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Total categories
              </p>
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                <Tags size={20} />
              </div>
            </div>

            <p className="mt-4 text-3xl font-bold text-slate-900">
              {categories.length}
            </p>

            <p className="mt-1 text-xs text-slate-400">
              Categories available in your inventory
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Search results
              </p>
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                <Search size={20} />
              </div>
            </div>

            <p className="mt-4 text-3xl font-bold text-slate-900">
              {filteredCategories.length}
            </p>

            <p className="mt-1 text-xs text-slate-400">
              Categories matching your search
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
            <div>
              <h2 className="font-semibold text-slate-900">
                All categories
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Create, update and manage product categories.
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
                  placeholder="Search categories..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                />
              </div>

              <button
                type="button"
                onClick={loadCategories}
                disabled={loading}
                title="Refresh categories"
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
              <LoaderCircle
                size={28}
                className="animate-spin text-indigo-600"
              />
              <p className="text-sm">Loading categories...</p>
            </div>
          ) : filteredCategories.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
              <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
                <Tags size={28} />
              </div>

              <h3 className="mt-4 font-semibold text-slate-900">
                {search ? 'No matching categories' : 'No categories yet'}
              </h3>

              <p className="mt-1 max-w-sm text-sm text-slate-500">
                {search
                  ? 'Try searching with a different category name.'
                  : 'Create your first category to organize your products.'}
              </p>

              {!search && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
                >
                  <Plus size={16} />
                  Add category
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80">
                    <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Category
                    </th>

                    <th className="px-4 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Category ID
                    </th>

                    <th className="px-4 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Created on
                    </th>

                    <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredCategories.map((category) => (
                    <tr
                      key={category.id}
                      className="transition hover:bg-slate-50/70"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                            <Tags size={19} />
                          </div>

                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {category.name}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Product category
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700">
                          CAT-{String(category.id).padStart(3, '0')}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2 text-sm text-slate-600">
                          <CalendarDays size={15} className="text-slate-400" />
                          {formatDate(category.created_at)}
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(category)}
                            title="Edit category"
                            aria-label={`Edit ${category.name}`}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                          >
                            <Pencil size={15} />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => openDeleteModal(category)}
                            title="Delete category"
                            aria-label={`Delete ${category.name}`}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-red-600 transition hover:border-red-200 hover:bg-red-50"
                          >
                            <Trash2 size={15} />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!loading && filteredCategories.length > 0 && (
            <div className="border-t border-slate-100 px-4 py-4 sm:px-6">
              <p className="text-sm text-slate-500">
                Showing{' '}
                <span className="font-semibold text-slate-700">
                  {filteredCategories.length}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-slate-700">
                  {categories.length}
                </span>{' '}
                categories
              </p>
            </div>
          )}
        </div>
      </div>

      {categoryModal && (
        <Modal
          title={editingCategory ? 'Edit category' : 'Add new category'}
          subtitle={
            editingCategory
              ? 'Update the category name below.'
              : 'Create a category to organize your products.'
          }
          onClose={closeCategoryModal}
        >
          <form onSubmit={handleCategorySubmit} className="space-y-5">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <p>{formError}</p>
              </div>
            )}

            <div>
              <label
                htmlFor="category-name"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Category name <span className="text-red-500">*</span>
              </label>

              <input
                id="category-name"
                type="text"
                value={categoryName}
                onChange={(event) => setCategoryName(event.target.value)}
                required
                maxLength={100}
                autoFocus
                placeholder="e.g. Electronics"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
              />

              <p className="mt-1.5 text-xs text-slate-400">
                Use a clear name that describes the products in this category.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeCategoryModal}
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
                {saving && (
                  <LoaderCircle size={16} className="animate-spin" />
                )}
                {saving
                  ? 'Saving...'
                  : editingCategory
                    ? 'Save changes'
                    : 'Create category'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteCategory && (
        <Modal
          title="Delete category?"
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
                  {deleteCategory.name}
                </span>
                ?
              </p>

              <p className="mt-2 text-sm leading-5 text-slate-500">
                Categories linked to products cannot be deleted until those
                product references are changed.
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
                  Category could not be deleted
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

              {deleting ? 'Deleting...' : 'Delete category'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

export default Categories
