export type StockStatus = '' | 'out_of_stock' | 'low_stock' | 'healthy'

export type Product = {
  id: string
  store_id: string
  sku: string
  name: string
  category: string
  cost_price: number
  selling_price: number
  stock_qty: number
  min_stock: number
  is_archived: boolean
}

export type ProductInput = Omit<Product, 'id' | 'store_id' | 'is_archived'>

export type ProductUpdate = Partial<
  Pick<Product, 'sku' | 'name' | 'category' | 'cost_price' | 'selling_price' | 'min_stock'>
>

export type ProductFilters = {
  q: string
  category: string
  stock_status: StockStatus
  page: number
  page_size: number
}

export type ProductListResponse = {
  products: Product[]
  categories: string[]
  page: number
  page_size: number
  total: number
}
