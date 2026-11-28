
import { useCallback, useEffect, useState } from 'react'
import {
  LayoutDashboard,
  Package,
  Tags,
  ArrowLeftRight,
  Settings,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  TrendingUp,
  AlertTriangle,
  Boxes,
  IndianRupee,
  LogOut,
  RefreshCw,
  Clock,
  ArrowDownToLine,
  ArrowUpFromLine,
  ReceiptText,
} from 'lucide-react'

import api from './lib/api'
import Login from './login'
import Products from './products'
import Categories from './categories'
import Transactions from './transactions'
import Billing from './billing'

const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Products', icon: Package },
  { label: 'Categories', icon: Tags },
  { label: 'Transactions', icon: ArrowLeftRight },
  { label: 'Billing', icon: ReceiptText },
]

const formatCurrency = (value) =>
  `₹${Number(value ?? 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`

const formatDate = (value) => {
  if (!value) return '—'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return '—'

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function App() {
  const [dark, setDark] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)
  const [active, setActive] = useState('Dashboard')
  const [dashboard, setDashboard] = useState(null)
  const [recentTransactions, setRecentTransactions] = useState([])
  const [lowStockProducts, setLowStockProducts] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [transactionsError, setTransactionsError] = useState('')
  const [lowStockError, setLowStockError] = useState('')
  const [authenticated, setAuthenticated] = useState(
    () => Boolean(localStorage.getItem('access_token')),
  )

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    setTransactionsError('')
    setLowStockError('')

    const [dashboardResult, transactionsResult, lowStockResult] =
      await Promise.allSettled([
        api.get('/dashboard'),
        api.get('/inventory/transactions'),
        api.get('/products/low-stock'),
      ])

    if (dashboardResult.status === 'fulfilled') {
      setDashboard(dashboardResult.value.data)
    } else {
      const status = dashboardResult.reason?.response?.status

      if (status === 401) {
        localStorage.removeItem('access_token')
        setAuthenticated(false)
        setError('Your session expired. Please sign in again.')
      } else {
        setError(
          'Could not load dashboard data. Check that the Flask backend is running.',
        )
      }
    }

    if (transactionsResult.status === 'fulfilled') {
      const data = transactionsResult.value.data
      setRecentTransactions(Array.isArray(data) ? data.slice(0, 5) : [])
    } else {
      const status = transactionsResult.reason?.response?.status

      if (status === 401) {
        localStorage.removeItem('access_token')
        setAuthenticated(false)
      }

      setRecentTransactions([])
      setTransactionsError(
        status === 401
          ? 'Your session expired. Please sign in again.'
          : 'Could not load recent transactions.',
      )
    }

    if (lowStockResult.status === 'fulfilled') {
      const data = lowStockResult.value.data
      setLowStockProducts(Array.isArray(data) ? data : [])
    } else {
      const status = lowStockResult.reason?.response?.status

      if (status === 401) {
        localStorage.removeItem('access_token')
        setAuthenticated(false)
      }

      setLowStockProducts([])
      setLowStockError(
        status === 401
          ? 'Your session expired. Please sign in again.'
          : 'Could not load low-stock products.',
      )
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    if (authenticated) {
      fetchDashboard()
    }
  }, [authenticated, fetchDashboard])

  const handleLogin = () => {
    setAuthenticated(true)
  }

  const handleLogout = () => {
    localStorage.removeItem('access_token')
    setAuthenticated(false)
    setDashboard(null)
    setRecentTransactions([])
    setLowStockProducts([])
    setError('')
    setActive('Dashboard')
  }

  const handleNavigation = (page) => {
    setActive(page)
    setMenuOpen(false)
  }

  if (!authenticated) {
    return <Login onLogin={handleLogin} />
  }

  const stats = [
    {
      label: 'Total Products',
      value: dashboard?.total_products ?? '—',
      note: 'Products in inventory',
      icon: Boxes,
    },
    {
      label: 'Inventory Value',
      value:
        dashboard === null
          ? '—'
          : formatCurrency(dashboard.inventory_value),
      note: 'Current stock valuation',
      icon: IndianRupee,
    },
    {
      label: 'Low Stock Items',
      value: dashboard?.low_stock_count ?? '—',
      note: 'Need your attention',
      icon: AlertTriangle,
    },
    {
      label: 'Categories',
      value: dashboard?.total_categories ?? '—',
      note: 'Product categories',
      icon: Tags,
    },
  ]

  return (
    <div className={dark ? 'dark' : ''}>
      <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#0b1020] dark:text-slate-100">
        <div className="flex min-h-screen">
          {menuOpen && (
            <button
              aria-label="Close menu overlay"
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
            />
          )}

          <aside
            className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform dark:border-white/10 dark:bg-[#101729] lg:static lg:translate-x-0 ${
              menuOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            <div className="flex h-20 items-center justify-between border-b border-slate-200 px-6 dark:border-white/10">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Package size={22} />
                </div>

                <div>
                  <h1 className="font-bold tracking-tight">StockPilot</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Inventory Management
                  </p>
                </div>
              </div>

              <button
                onClick={() => setMenuOpen(false)}
                className="rounded-lg p-2 lg:hidden"
                aria-label="Close sidebar"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-4 pt-7">
              <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-widest text-slate-400">
                Workspace
              </p>

              <nav className="space-y-1">
                {navigation.map(({ label, icon: Icon }) => (
                  <button
                    key={label}
                    onClick={() => handleNavigation(label)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${
                      active === label
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5'
                    }`}
                  >
                    <Icon size={19} />
                    {label}
                  </button>
                ))}
              </nav>
            </div>

            <div className="mt-auto p-4">
              <button
                onClick={() => handleNavigation('Settings')}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm ${
                  active === 'Settings'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5'
                }`}
              >
                <Settings size={19} />
                Settings
              </button>

              <div className="mt-3 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                <p className="text-sm font-semibold">Inventory status</p>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Keep your stock organized and up to date.
                </p>

                <div className="mt-3 h-1.5 rounded-full bg-slate-100 dark:bg-white/10">
                  <div className="h-1.5 w-2/3 rounded-full bg-indigo-500" />
                </div>
              </div>
            </div>
          </aside>

          <main className="min-w-0 flex-1">
            <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md dark:border-white/10 dark:bg-[#0b1020]/90 sm:px-8">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setMenuOpen(true)}
                  className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-white/10 lg:hidden"
                  aria-label="Open menu"
                >
                  <Menu size={21} />
                </button>

                <div>
                  <h2 className="text-lg font-bold">{active}</h2>
                  <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                    Manage your inventory efficiently
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  onClick={() => setDark(!dark)}
                  className="rounded-xl border border-slate-200 p-2.5 hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/10"
                  aria-label="Toggle theme"
                  title="Toggle theme"
                >
                  {dark ? <Sun size={19} /> : <Moon size={19} />}
                </button>

                <button
                  onClick={fetchDashboard}
                  disabled={loading}
                  className="rounded-xl border border-slate-200 p-2.5 hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:hover:bg-white/10"
                  aria-label="Refresh dashboard"
                  title="Refresh dashboard"
                >
                  <RefreshCw
                    size={19}
                    className={loading ? 'animate-spin' : ''}
                  />
                </button>

                <button
                  onClick={handleLogout}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/10"
                  title="Log out"
                >
                  <LogOut size={18} />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            </header>

            <div className="mx-auto max-w-[1500px] p-4 sm:p-8">
              {active === 'Products' ? (
                <Products />
              ) : active === 'Categories' ? (
                <Categories />
              ) : active === 'Transactions' ? (
                <Transactions />
              ) : active === 'Billing' ? (
                <Billing />
              ) : active === 'Dashboard' ? (
                <>
                  <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Overview
                      </p>
                      <h3 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                        Welcome back 👋
                      </h3>
                      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        Here&apos;s what&apos;s happening with your inventory.
                      </p>
                    </div>

                    <button
                      onClick={() => handleNavigation('Products')}
                      className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500"
                    >
                      <Package size={18} />
                      Manage Products
                    </button>
                  </div>

                  {loading && (
                    <p className="mb-4 text-sm text-slate-500">
                      Refreshing inventory data...
                    </p>
                  )}

                  {error && (
                    <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                      {error}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {stats.map(({ label, value, note, icon: Icon }, index) => (
                      <div
                        key={label}
                        className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-lg dark:border-white/10 dark:bg-[#101729]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                              {label}
                            </p>
                            <p className="mt-3 break-words text-2xl font-bold sm:text-3xl">
                              {value}
                            </p>
                          </div>

                          <div
                            className={`rounded-xl p-3 ${
                              index === 2
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400'
                                : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-400'
                            }`}
                          >
                            <Icon size={21} />
                          </div>
                        </div>

                        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                          {note}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
                    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729] sm:p-6 xl:col-span-2">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                          <h4 className="font-bold">Recent Transactions</h4>
                          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Latest stock movements
                          </p>
                        </div>

                        <button
                          onClick={() => handleNavigation('Transactions')}
                          className="self-start rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5 sm:self-auto"
                        >
                          View all →
                        </button>
                      </div>

                      {transactionsError ? (
                        <div className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                          {transactionsError}
                        </div>
                      ) : recentTransactions.length === 0 ? (
                        <div className="mt-5 flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center dark:border-white/10">
                          <Clock className="text-slate-400" size={28} />
                          <p className="mt-3 text-sm font-medium">
                            No transactions yet
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Stock-in and stock-out activity will appear here.
                          </p>
                        </div>
                      ) : (
                        <div className="mt-5 overflow-x-auto">
                          <table className="w-full min-w-[480px] text-left text-sm">
                            <thead>
                              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                                <th className="pb-3 pr-3 font-medium">Product</th>
                                <th className="pb-3 pr-3 font-medium">Type</th>
                                <th className="pb-3 pr-3 text-right font-medium">
                                  Quantity
                                </th>
                                <th className="pb-3 text-right font-medium">
                                  Date
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {recentTransactions.map((transaction) => {
                                const isStockIn = transaction.type === 'IN'

                                return (
                                  <tr
                                    key={transaction.id}
                                    className="border-b border-slate-100 last:border-0 dark:border-white/5"
                                  >
                                    <td className="py-4 pr-3">
                                      <p className="font-medium">
                                        {transaction.product_name ||
                                          `Product #${transaction.product_id}`}
                                      </p>
                                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                        {transaction.user_name ||
                                          `User #${transaction.user_id}`}
                                      </p>
                                    </td>
                                    <td className="py-4 pr-3">
                                      <span
                                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ${
                                          isStockIn
                                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                                            : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400'
                                        }`}
                                      >
                                        {isStockIn ? (
                                          <ArrowDownToLine size={13} />
                                        ) : (
                                          <ArrowUpFromLine size={13} />
                                        )}
                                        {isStockIn ? 'Stock In' : 'Stock Out'}
                                      </span>
                                    </td>
                                    <td
                                      className={`py-4 pr-3 text-right font-semibold ${
                                        isStockIn
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-rose-600 dark:text-rose-400'
                                      }`}
                                    >
                                      {isStockIn ? '+' : '−'}
                                      {transaction.quantity}
                                    </td>
                                    <td className="whitespace-nowrap py-4 text-right text-xs text-slate-500 dark:text-slate-400">
                                      {formatDate(transaction.created_at)}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>

                    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729] sm:p-6">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h4 className="font-bold">Low Stock Alerts</h4>
                          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            Products needing attention
                          </p>
                        </div>

                        <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                          <AlertTriangle size={19} />
                        </div>
                      </div>

                      <div className="mt-5">
                        {lowStockError ? (
                          <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                            {lowStockError}
                          </div>
                        ) : lowStockProducts.length === 0 ? (
                          <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-3 text-center dark:border-white/10">
                            <Package
                              className="text-emerald-500"
                              size={27}
                            />
                            <p className="mt-3 text-sm font-medium">
                              {loading
                                ? 'Checking stock levels...'
                                : 'All stock levels look good'}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              Products at or below their threshold appear here.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {lowStockProducts.slice(0, 6).map((product) => {
                              const threshold = Number(
                                product.low_stock_threshold ?? 0,
                              )
                              const stock = Number(product.current_stock ?? 0)
                              const percentage =
                                threshold > 0
                                  ? Math.min((stock / threshold) * 100, 100)
                                  : 0

                              return (
                                <div
                                  key={product.id}
                                  className="rounded-xl border border-slate-200 p-3 dark:border-white/10"
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-semibold">
                                        {product.name}
                                      </p>
                                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                        SKU: {product.sku}
                                      </p>
                                    </div>

                                    <span className="shrink-0 rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                                      {stock} left
                                    </span>
                                  </div>

                                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                                    <div
                                      className={`h-full rounded-full ${
                                        stock === 0
                                          ? 'bg-rose-500'
                                          : 'bg-amber-500'
                                      }`}
                                      style={{ width: `${percentage}%` }}
                                    />
                                  </div>

                                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                    Alert threshold: {threshold}
                                  </p>
                                </div>
                              )
                            })}

                            {lowStockProducts.length > 6 && (
                              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                                +{lowStockProducts.length - 6} more products
                              </p>
                            )}
                          </div>
                        )}

                        <button
                          onClick={() => handleNavigation('Products')}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
                        >
                          <Package size={17} />
                          Manage Products
                        </button>
                      </div>
                    </section>
                  </div>

                  <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729] sm:p-6">
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                      <div>
                        <h4 className="font-bold">Quick Actions</h4>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                          Jump to a section of your inventory
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {[
                          {
                            label: 'View Products',
                            page: 'Products',
                            icon: Package,
                          },
                          {
                            label: 'Manage Categories',
                            page: 'Categories',
                            icon: Tags,
                          },
                          {
                            label: 'View Transactions',
                            page: 'Transactions',
                            icon: ArrowLeftRight,
                          },
                        ].map(({ label, page, icon: Icon }) => (
                          <button
                            key={page}
                            onClick={() => handleNavigation(page)}
                            className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50 dark:border-white/10 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-500/5"
                          >
                            <span className="flex items-center gap-3 text-sm font-medium">
                              <Icon
                                size={18}
                                className="shrink-0 text-indigo-500"
                              />
                              {label}
                            </span>
                            <span className="text-slate-400">→</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>
                </>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#101729]">
                  <h3 className="text-xl font-bold">{active}</h3>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    This page is coming soon.
                  </p>
                </div>
              )}

              <footer className="mt-8 flex flex-col justify-between gap-2 border-t border-slate-200 py-5 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400 sm:flex-row">
                <span>StockPilot · Inventory Management System</span>
                <span>Powered by your Flask API</span>
              </footer>
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}
