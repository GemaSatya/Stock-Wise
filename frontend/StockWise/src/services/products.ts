import { apiRequest, isRecord } from '../lib/api-client'
import type {
  Product,
  ProductFilters,
  ProductInput,
  ProductListResponse,
  ProductUpdate,
} from '../types/product'

function isProduct(value: unknown): value is Product {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.store_id === 'string' &&
    typeof value.sku === 'string' &&
    typeof value.name === 'string' &&
    typeof value.category === 'string' &&
    typeof value.cost_price === 'number' &&
    Number.isSafeInteger(value.cost_price) &&
    value.cost_price >= 0 &&
    typeof value.selling_price === 'number' &&
    Number.isSafeInteger(value.selling_price) &&
    value.selling_price >= 0 &&
    typeof value.stock_qty === 'number' &&
    Number.isSafeInteger(value.stock_qty) &&
    value.stock_qty >= 0 &&
    typeof value.min_stock === 'number' &&
    Number.isSafeInteger(value.min_stock) &&
    value.min_stock >= 0 &&
    typeof value.is_archived === 'boolean'
  )
}

function readProduct(value: unknown): Product {
  if (!isRecord(value) || !isProduct(value.product)) {
    throw new Error('Server mengirim data produk yang tidak valid.')
  }
  return value.product
}

export async function listProducts(
  filters: ProductFilters,
  signal?: AbortSignal,
): Promise<ProductListResponse> {
  const params = new URLSearchParams({
    page: String(filters.page),
    page_size: String(filters.page_size),
  })
  if (filters.q) params.set('q', filters.q)
  if (filters.category) params.set('category', filters.category)
  if (filters.stock_status) params.set('stock_status', filters.stock_status)

  const result = await apiRequest(`/api/v1/products?${params}`, { signal })
  if (
    !isRecord(result) ||
    !Array.isArray(result.products) ||
    !result.products.every(isProduct) ||
    !Array.isArray(result.categories) ||
    !result.categories.every((category) => typeof category === 'string') ||
    typeof result.page !== 'number' ||
    typeof result.page_size !== 'number' ||
    typeof result.total !== 'number'
  ) {
    throw new Error('Server mengirim daftar produk yang tidak valid.')
  }
  return {
    products: result.products,
    categories: result.categories,
    page: result.page,
    page_size: result.page_size,
    total: result.total,
  }
}

export async function getProduct(id: string): Promise<Product> {
  return readProduct(await apiRequest(`/api/v1/products/${encodeURIComponent(id)}`))
}

export async function createProduct(product: ProductInput): Promise<Product> {
  return readProduct(await apiRequest('/api/v1/products', {
    method: 'POST',
    body: JSON.stringify(product),
  }))
}

export async function updateProduct(id: string, product: ProductUpdate): Promise<Product> {
  return readProduct(await apiRequest(`/api/v1/products/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(product),
  }))
}

export async function archiveProduct(id: string): Promise<void> {
  await apiRequest(`/api/v1/products/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
  })
}
