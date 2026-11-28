import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Plus, Minus, Trash2, Search, RefreshCw, ReceiptText, Download,
  ShoppingCart, Package, CheckCircle2, AlertCircle,
  FileText, X
} from 'lucide-react'
import api from './lib/api'

const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)

const errorText = (error) =>
  error?.response?.data?.error ||
  error?.response?.data?.message ||
  error?.message ||
  'Something went wrong. Please try again.'

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none transition focus:border-indigo-500 dark:border-white/10 dark:bg-[#0b1020]'

export default function Billing() {
  const [view, setView] = useState('new')
  const [products, setProducts] = useState([])
  const [customers, setCustomers] = useState([])
  const [sales, setSales] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState('')
  const [cart, setCart] = useState([])
  const [createdSale, setCreatedSale] = useState(null)
  const [showCustomerForm, setShowCustomerForm] = useState(false)
  const [customerForm, setCustomerForm] = useState({
    name: '', phone: '', email: '', billing_address: '',
  })

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [productResponse, customerResponse, salesResponse] = await Promise.all([
        api.get('/products', { params: { page: 1, per_page: 100 } }),
        api.get('/customers', { params: { page: 1, per_page: 100 } }),
        api.get('/sales', { params: { page: 1, per_page: 100 } }),
      ])

      const productData = productResponse.data
      const customerData = customerResponse.data
      const salesData = salesResponse.data

      let productRows = productData?.products || []
      let customerRows = customerData?.customers || []

      // Fetch subsequent pages where the API reports more records.
      const productPages = Number(productData?.pagination?.total_pages || 1)
      const customerPages = Number(customerData?.pagination?.total_pages || 1)

      if (productPages > 1) {
        const pages = await Promise.all(
          Array.from({ length: productPages - 1 }, (_, index) =>
            api.get('/products', { params: { page: index + 2, per_page: 100 } }),
          ),
        )
        productRows = productRows.concat(...pages.map((page) => page.data?.products || []))
      }

      if (customerPages > 1) {
        const pages = await Promise.all(
          Array.from({ length: customerPages - 1 }, (_, index) =>
            api.get('/customers', { params: { page: index + 2, per_page: 100 } }),
          ),
        )
        customerRows = customerRows.concat(...pages.map((page) => page.data?.customers || []))
      }

      setProducts(productRows)
      setCustomers(customerRows)
      setSales(salesData?.sales || [])
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase()
    return products.filter((product) => {
      const matches = !query ||
        `${product.name} ${product.sku}`.toLowerCase().includes(query)
      return matches && Number(product.current_stock) > 0
    })
  }, [products, productSearch])

  const filteredCustomers = useMemo(() => {
    const query = customerSearch.trim().toLowerCase()
    return customers.filter((customer) =>
      !query || `${customer.name} ${customer.phone || ''} ${customer.email || ''}`
        .toLowerCase().includes(query),
    )
  }, [customers, customerSearch])

  const totals = useMemo(() => cart.reduce((result, item) => {
    const taxable = Number(item.price) * item.quantity
    const gst = taxable * Number(item.gst_rate || 0) / 100
    result.subtotal += taxable
    result.gst += gst
    return result
  }, { subtotal: 0, gst: 0 }), [cart])

  const addToCart = (product) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id)
      if (existing) {
        if (existing.quantity >= Number(product.current_stock)) return current
        return current.map((item) => item.id === product.id
          ? { ...item, quantity: item.quantity + 1 } : item)
      }
      return [...current, {
        id: product.id,
        name: product.name,
        sku: product.sku,
        price: Number(product.price),
        gst_rate: Number(product.gst_rate ?? 18),
        stock: Number(product.current_stock),
        quantity: 1,
      }]
    })
  }

  const changeQuantity = (productId, quantity) => {
    const product = cart.find((item) => item.id === productId)
    if (!product) return
    const next = Math.max(1, Math.min(Number(quantity) || 1, product.stock))
    setCart((current) => current.map((item) =>
      item.id === productId ? { ...item, quantity: next } : item,
    ))
  }

  const createCustomer = async (event) => {
    event.preventDefault()
    setError('')
    try {
      const response = await api.post('/customers', customerForm)
      const created = response.data?.customer || response.data
      let customerId = created?.id

      if (!customerId) {
        const refreshed = await api.get('/customers', { params: { page: 1, per_page: 100 } })
        const found = (refreshed.data?.customers || []).find(
          (customer) => customer.email === customerForm.email ||
            customer.phone === customerForm.phone,
        )
        customerId = found?.id
      }

      if (!customerId) throw new Error('Customer was created but its ID was not returned.')

      const customer = { ...created, id: customerId, ...customerForm }
      setCustomers((current) => [customer, ...current.filter((item) => item.id !== customerId)])
      setSelectedCustomer(String(customerId))
      setCustomerForm({ name: '', phone: '', email: '', billing_address: '' })
      setShowCustomerForm(false)
      setNotice('Customer added successfully.')
    } catch (err) {
      setError(errorText(err))
    }
  }

  const createInvoice = async () => {
    setError('')
    setNotice('')
    if (!selectedCustomer) {
      setError('Please select a customer.')
      return
    }
    if (cart.length === 0) {
      setError('Add at least one product to the cart.')
      return
    }

    setSaving(true)
    try {
      const response = await api.post('/sales', {
        customer_id: Number(selectedCustomer),
        place_of_supply: 'Madhya Pradesh',
        items: cart.map((item) => ({
          product_id: item.id,
          quantity: item.quantity,
        })),
      })
      const sale = response.data?.sale
      setCreatedSale(sale)
      setCart([])
      setSelectedCustomer('')
      setView('success')
      await loadData()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  const downloadInvoice = async (sale) => {
    setError('')
    try {
      const response = await api.get(`/sales/${sale.id}/invoice.pdf`, {
        responseType: 'blob',
      })
      const blob = new Blob([response.data], { type: 'application/pdf' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${sale.invoice_number || `invoice-${sale.id}`}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(errorText(err))
    }
  }

  const openNewInvoice = () => {
    setCreatedSale(null)
    setError('')
    setNotice('')
    setView('new')
  }

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500">
        <RefreshCw className="animate-spin text-indigo-500" size={20} />
        Loading billing data...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Sales & invoicing</p>
          <h3 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Billing</h3>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Create GST invoices and review previous sales.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { setView('new'); setCreatedSale(null) }}
            className={`rounded-xl px-4 py-3 text-sm font-semibold ${view === 'new' || view === 'success' ? 'bg-indigo-600 text-white' : 'border border-slate-200 dark:border-white/10'}`}>
            <Plus className="mr-2 inline" size={16} /> New invoice
          </button>
          <button onClick={() => setView('history')}
            className={`rounded-xl px-4 py-3 text-sm font-semibold ${view === 'history' ? 'bg-indigo-600 text-white' : 'border border-slate-200 dark:border-white/10'}`}>
            <FileText className="mr-2 inline" size={16} /> Invoice history
          </button>
          <button onClick={loadData} className="rounded-xl border border-slate-200 p-3 dark:border-white/10" aria-label="Refresh billing">
            <RefreshCw size={17} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 size={18} /> {notice}
        </div>
      )}

      {view === 'success' && createdSale ? (
        <section className="rounded-2xl border border-emerald-200 bg-white p-6 dark:border-emerald-500/20 dark:bg-[#101729]">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="rounded-2xl bg-emerald-100 p-4 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
              <CheckCircle2 size={30} />
            </div>
            <div className="flex-1">
              <h4 className="text-xl font-bold">Invoice created successfully</h4>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {createdSale.invoice_number}
              </p>
            </div>
            <button onClick={() => downloadInvoice(createdSale)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-500">
              <Download size={17} /> Download PDF
            </button>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Summary label="Subtotal" value={money(createdSale.subtotal)} />
            <Summary label="CGST" value={money(createdSale.cgst_amount)} />
            <Summary label="SGST" value={money(createdSale.sgst_amount)} />
            <Summary label="Grand total" value={money(createdSale.grand_total)} highlight />
          </div>
          <button onClick={openNewInvoice} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 dark:text-indigo-400">
            <Plus size={16} /> Create another invoice
          </button>
        </section>
      ) : view === 'history' ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#101729]">
          <div className="border-b border-slate-200 p-5 dark:border-white/10">
            <h4 className="font-bold">Invoice history</h4>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Previously generated sales invoices.</p>
          </div>
          {sales.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center text-center">
              <ReceiptText size={30} className="text-slate-400" />
              <p className="mt-3 font-semibold">No invoices yet</p>
              <p className="mt-1 text-sm text-slate-500">Invoices you create will appear here.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-4">Invoice</th><th className="px-5 py-4">Customer</th>
                    <th className="px-5 py-4">Date</th><th className="px-5 py-4 text-right">Total</th>
                    <th className="px-5 py-4 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {sales.map((sale) => (
                    <tr key={sale.id}>
                      <td className="px-5 py-4 font-semibold">{sale.invoice_number}</td>
                      <td className="px-5 py-4">{sale.customer?.name || `Customer #${sale.customer_id}`}</td>
                      <td className="px-5 py-4 text-slate-500">{sale.created_at ? new Date(sale.created_at).toLocaleDateString('en-IN') : '—'}</td>
                      <td className="px-5 py-4 text-right font-semibold">{money(sale.grand_total)}</td>
                      <td className="px-5 py-4 text-right">
                        <button onClick={() => downloadInvoice(sale)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                          <Download size={14} /> PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729] sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold">Customer details</h4>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Select the customer for this invoice.</p>
                </div>
                <button onClick={() => setShowCustomerForm(!showCustomerForm)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5">
                  {showCustomerForm ? <X size={16} /> : <Plus size={16} />}
                  {showCustomerForm ? 'Cancel' : 'Add customer'}
                </button>
              </div>
              {showCustomerForm && (
                <form onSubmit={createCustomer} className="mb-5 grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 dark:bg-white/[0.03] sm:grid-cols-2">
                  <input className={inputClass} placeholder="Customer name *" required value={customerForm.name} onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })} />
                  <input className={inputClass} placeholder="Phone" value={customerForm.phone} onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })} />
                  <input className={inputClass} type="email" placeholder="Email" value={customerForm.email} onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })} />
                  <input className={inputClass} placeholder="Billing address" value={customerForm.billing_address} onChange={(e) => setCustomerForm({ ...customerForm, billing_address: e.target.value })} />
                  <button disabled={saving} className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2">Save customer</button>
                </form>
              )}
              <input className={inputClass} placeholder="Search customer by name, phone or email..." value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} />
              <select className={`${inputClass} mt-3`} value={selectedCustomer} onChange={(e) => setSelectedCustomer(e.target.value)}>
                <option value="">Select customer</option>
                {filteredCustomers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}{customer.phone ? ` · ${customer.phone}` : ''}
                  </option>
                ))}
              </select>
              {selectedCustomer && (
                <p className="mt-2 text-xs text-slate-500">
                  {customers.find((customer) => String(customer.id) === selectedCustomer)?.billing_address || 'No billing address saved'}
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729] sm:p-6">
              <div className="mb-4">
                <h4 className="font-bold">Add products</h4>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Only products with available stock are shown.</p>
              </div>
              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input className={`${inputClass} pl-10`} placeholder="Search product name or SKU..." value={productSearch} onChange={(e) => setProductSearch(e.target.value)} />
              </div>
              {filteredProducts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-white/10">No matching in-stock products.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredProducts.slice(0, 30).map((product) => (
                    <div key={product.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-white/10">
                      <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><Package size={20} /></div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{product.name}</p>
                        <p className="mt-1 text-xs text-slate-500">{product.sku} · {Number(product.current_stock)} available</p>
                        <p className="mt-1 text-sm font-bold">{money(product.price)} <span className="text-xs font-normal text-slate-500">+ {product.gst_rate ?? 18}% GST</span></p>
                      </div>
                      <button onClick={() => addToCart(product)} disabled={cart.find((item) => item.id === product.id)?.quantity >= Number(product.current_stock)} className="rounded-lg bg-indigo-600 p-2.5 text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40" aria-label={`Add ${product.name}`}><Plus size={17} /></button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#101729] xl:sticky xl:top-24">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold">Current invoice</h4>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{cart.length} product types</p>
              </div>
              <span className="rounded-xl bg-indigo-50 p-3 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"><ShoppingCart size={20} /></span>
            </div>
            {cart.length === 0 ? (
              <div className="my-6 rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-white/10">
                <ShoppingCart className="mx-auto text-slate-400" size={26} />
                <p className="mt-2 text-sm font-medium">Cart is empty</p>
                <p className="mt-1 text-xs text-slate-500">Add products to start billing.</p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {cart.map((item) => (
                  <div key={item.id} className="border-b border-slate-100 pb-4 last:border-0 dark:border-white/5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0"><p className="truncate text-sm font-semibold">{item.name}</p><p className="mt-1 text-xs text-slate-500">{money(item.price)} · GST {item.gst_rate}%</p></div>
                      <button onClick={() => setCart((current) => current.filter((row) => row.id !== item.id))} className="text-slate-400 hover:text-rose-500" aria-label={`Remove ${item.name}`}><Trash2 size={16} /></button>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button onClick={() => changeQuantity(item.id, item.quantity - 1)} className="rounded-lg border border-slate-200 p-1.5 dark:border-white/10"><Minus size={14} /></button>
                        <span className="w-6 text-center text-sm font-semibold">{item.quantity}</span>
                        <button onClick={() => changeQuantity(item.id, item.quantity + 1)} disabled={item.quantity >= item.stock} className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40 dark:border-white/10"><Plus size={14} /></button>
                      </div>
                      <span className="text-sm font-bold">{money(item.price * item.quantity)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-sm dark:border-white/10">
              <div className="flex justify-between text-slate-500"><span>Taxable subtotal</span><span>{money(totals.subtotal)}</span></div>
              <div className="flex justify-between text-slate-500"><span>CGST (estimated)</span><span>{money(totals.gst / 2)}</span></div>
              <div className="flex justify-between text-slate-500"><span>SGST (estimated)</span><span>{money(totals.gst / 2)}</span></div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold dark:border-white/10"><span>Grand total</span><span>{money(totals.subtotal + totals.gst)}</span></div>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">GST is estimated in the cart. The backend calculates and stores the final invoice amounts.</p>
            <button onClick={createInvoice} disabled={saving || cart.length === 0 || !selectedCustomer} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? <RefreshCw className="animate-spin" size={17} /> : <ReceiptText size={17} />}
              {saving ? 'Creating invoice...' : 'Create invoice'}
            </button>
          </aside>
        </div>
      )}
    </div>
  )
}

function Summary({ label, value, highlight = false }) {
  return (
    <div className={`rounded-xl p-4 ${highlight ? 'bg-indigo-50 dark:bg-indigo-500/10' : 'bg-slate-50 dark:bg-white/[0.03]'}`}>
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-2 text-lg font-bold ${highlight ? 'text-indigo-700 dark:text-indigo-300' : ''}`}>{value}</p>
    </div>
  )
}
