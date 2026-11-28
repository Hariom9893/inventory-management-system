
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  RefreshCw,
  Search,
  Filter,
  X,
  Clock3,
  Package,
  UserRound,
  AlertCircle,
} from 'lucide-react'
import api from './lib/api'

function formatDate(value) {
  if (!value) return '—'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return value

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getErrorMessage(error) {
  return (
    error.response?.data?.error ||
    error.response?.data?.message ||
    'Could not load transactions. Please try again.'
  )
}

export default function Transactions() {
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [productId, setProductId] = useState('')
  const [appliedProductId, setAppliedProductId] = useState('')

  const fetchTransactions = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = {}

      if (typeFilter !== 'ALL') {
        params.type = typeFilter
      }

      if (appliedProductId) {
        params.product_id = appliedProductId
      }

      const response = await api.get('/inventory/transactions', {
        params,
      })

      setTransactions(
        Array.isArray(response.data) ? response.data : [],
      )
    } catch (err) {
      setError(getErrorMessage(err))
      setTransactions([])
    } finally {
      setLoading(false)
    }
  }, [typeFilter, appliedProductId])

  useEffect(() => {
    fetchTransactions()
  }, [fetchTransactions])

  const filteredTransactions = useMemo(() => {
    const term = search.trim().toLowerCase()

    if (!term) return transactions

    return transactions.filter((transaction) => {
      const searchableValues = [
        transaction.id,
        transaction.product_id,
        transaction.product_name,
        transaction.user_name,
        transaction.type,
        transaction.quantity,
      ]

      return searchableValues.some((value) =>
        String(value ?? '').toLowerCase().includes(term),
      )
    })
  }, [transactions, search])

  const summary = useMemo(() => {
    return filteredTransactions.reduce(
      (totals, transaction) => {
        const quantity = Number(transaction.quantity) || 0

        if (transaction.type === 'IN') {
          totals.stockIn += quantity
          totals.inCount += 1
        } else if (transaction.type === 'OUT') {
          totals.stockOut += quantity
          totals.outCount += 1
        }

        return totals
      },
      {
        stockIn: 0,
        stockOut: 0,
        inCount: 0,
        outCount: 0,
      },
    )
  }, [filteredTransactions])

  const applyProductFilter = (event) => {
    event.preventDefault()

    const value = productId.trim()

    if (value && (!/^\d+$/.test(value) || Number(value) <= 0)) {
      setError('Product ID must be a positive integer.')
      return
    }

    setError('')
    setAppliedProductId(value)
  }

  const clearFilters = () => {
    setSearch('')
    setTypeFilter('ALL')
    setProductId('')
    setAppliedProductId('')
    setError('')
  }

  const hasFilters =
    search.trim() !== '' ||
    typeFilter !== 'ALL' ||
    appliedProductId !== ''

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Inventory activity
          </p>
          <h3 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Transaction History
          </h3>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Track every recorded stock-in and stock-out operation.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchTransactions}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            size={17}
            className={loading ? 'animate-spin' : ''}
          />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div className="flex-1">{error}</div>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
          >
            <X size={17} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729]">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              Total transactions
            </span>
            <span className="rounded-xl bg-indigo-100 p-3 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
              <ArrowLeftRight size={20} />
            </span>
          </div>
          <p className="mt-4 text-3xl font-bold">
            {filteredTransactions.length}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Matching records
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729]">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              Stock received
            </span>
            <span className="rounded-xl bg-emerald-100 p-3 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
              <ArrowDownToLine size={20} />
            </span>
          </div>
          <p className="mt-4 text-3xl font-bold">
            {summary.stockIn.toLocaleString('en-IN')}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {summary.inCount} stock-in records
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729]">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              Stock dispatched
            </span>
            <span className="rounded-xl bg-amber-100 p-3 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
              <ArrowUpFromLine size={20} />
            </span>
          </div>
          <p className="mt-4 text-3xl font-bold">
            {summary.stockOut.toLocaleString('en-IN')}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {summary.outCount} stock-out records
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729]">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              Net quantity
            </span>
            <span className="rounded-xl bg-sky-100 p-3 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400">
              <Package size={20} />
            </span>
          </div>
          <p className="mt-4 text-3xl font-bold">
            {(summary.stockIn - summary.stockOut).toLocaleString('en-IN')}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            In minus out, for these records
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729] sm:p-6">
        <div className="mb-5 flex items-center gap-2">
          <Filter
            size={19}
            className="text-indigo-500"
          />
          <h4 className="font-bold">Filter transactions</h4>
        </div>

        <form
          onSubmit={applyProductFilter}
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
        >
          <div className="xl:col-span-2">
            <label
              htmlFor="transaction-search"
              className="mb-2 block text-sm font-medium"
            >
              Search records
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 dark:border-white/10">
              <Search
                size={18}
                className="shrink-0 text-slate-400"
              />
              <input
                id="transaction-search"
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Product, user, type or transaction ID..."
                className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="transaction-type"
              className="mb-2 block text-sm font-medium"
            >
              Transaction type
            </label>
            <select
              id="transaction-type"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-indigo-500 dark:border-white/10 dark:bg-[#0b1020]"
            >
              <option value="ALL">All types</option>
              <option value="IN">Stock In</option>
              <option value="OUT">Stock Out</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="transaction-product-id"
              className="mb-2 block text-sm font-medium"
            >
              Product ID
            </label>
            <input
              id="transaction-product-id"
              type="number"
              min="1"
              step="1"
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              placeholder="e.g. 1"
              className="w-full rounded-xl border border-slate-200 bg-transparent px-3 py-3 text-sm outline-none focus:border-indigo-500 dark:border-white/10"
            />
          </div>

          <div className="flex flex-wrap items-end gap-2 md:col-span-2 xl:col-span-4">
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Apply product filter
            </button>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium transition hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
              >
                <X size={16} />
                Clear filters
              </button>
            )}

            {appliedProductId && (
              <span className="pb-3 text-xs text-slate-500 dark:text-slate-400">
                Filtering product ID: {appliedProductId}
              </span>
            )}
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#101729]">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-200 p-5 dark:border-white/10 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h4 className="font-bold">All transactions</h4>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Newest transactions appear first.
            </p>
          </div>

          <span className="w-fit rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:bg-white/5 dark:text-slate-300">
            {filteredTransactions.length} records
          </span>
        </div>

        {loading ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
            <RefreshCw size={24} className="animate-spin text-indigo-500" />
            <p className="text-sm">Loading transaction history...</p>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400">
              <ArrowLeftRight size={25} />
            </div>
            <h5 className="mt-4 font-semibold">No transactions found</h5>
            <p className="mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">
              Transactions will appear here after stock-in or stock-out
              operations are recorded.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 text-sm font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                <tr>
                  <th className="px-6 py-4 font-semibold">Transaction</th>
                  <th className="px-6 py-4 font-semibold">Product</th>
                  <th className="px-6 py-4 font-semibold">Type</th>
                  <th className="px-6 py-4 font-semibold">Quantity</th>
                  <th className="px-6 py-4 font-semibold">Performed by</th>
                  <th className="px-6 py-4 font-semibold">Date & time</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filteredTransactions.map((transaction) => {
                  const isStockIn = transaction.type === 'IN'

                  return (
                    <tr
                      key={transaction.id}
                      className="transition hover:bg-slate-50 dark:hover:bg-white/[0.025]"
                    >
                      <td className="px-6 py-4">
                        <span className="font-semibold">
                          #{transaction.id}
                        </span>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Product ID: {transaction.product_id ?? '—'}
                        </p>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                            <Package size={18} />
                          </div>
                          <div>
                            <p className="font-medium">
                              {transaction.product_name || 'Unknown product'}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              ID: {transaction.product_id ?? '—'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            isStockIn
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400'
                          }`}
                        >
                          {isStockIn ? (
                            <ArrowDownToLine size={14} />
                          ) : (
                            <ArrowUpFromLine size={14} />
                          )}
                          {isStockIn ? 'Stock In' : 'Stock Out'}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`font-bold ${
                            isStockIn
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {isStockIn ? '+' : '−'}
                          {Number(transaction.quantity).toLocaleString('en-IN')}
                        </span>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          units
                        </p>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <UserRound
                            size={17}
                            className="shrink-0 text-slate-400"
                          />
                          <div>
                            <p className="font-medium">
                              {transaction.user_name || 'Unknown user'}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              User ID: {transaction.user_id ?? '—'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-start gap-2">
                          <Clock3
                            size={16}
                            className="mt-0.5 shrink-0 text-slate-400"
                          />
                          <span className="whitespace-nowrap text-slate-600 dark:text-slate-300">
                            {formatDate(transaction.created_at)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
