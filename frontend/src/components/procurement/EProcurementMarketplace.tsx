'use client';

import React, { useState, useEffect } from 'react';
import {
  ShoppingCart, Package, Search, Filter, Star, Heart,
  TrendingUp, DollarSign, Clock, Truck, Shield, Award,
  ChevronRight, ChevronLeft, Grid, List, Plus, Minus,
  Eye, ShoppingBag, Store, Tag, Zap, Globe, BarChart3,
  CheckCircle, XCircle, AlertCircle, Calendar, Download,
  RefreshCw, Settings, Send, FileText, Share2, MapPin
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart as RePieChart, Pie,
  Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar
} from 'recharts';
import { useRouter } from 'next/navigation';
import { procurementPagesService } from '@/services/procurement-pages.service';
import { exportToCsv } from '@/lib/export';
import { MarketplaceCartModal, type CartLine } from './MarketplaceCart';
import { money } from '@/components/ui/LiveTabShell';

interface MarketplaceSupplier {
  id: string;
  name: string;
  catalogItems: number;
  categories: string[];
  rating: number | null;
  memberSince: string | null;
  onTimeDelivery: number | null;
  marketplaceOrders: number;
  inVendorMaster: boolean;
}

/** GET procurement/insights/marketplace (services/marketplace-insights.ts). */
interface MarketplaceInsights {
  summary: { connectedSuppliers: number; catalogItems: number; categories: number; marketplaceOrders: number };
  suppliers: MarketplaceSupplier[];
  suppliersByCategory: { category: string; suppliers: number }[];
  ratingDistribution: { name: string; value: number }[];
  supplierPerformance: { evaluatedSuppliers: number; criteria: { metric: string; value: number | null }[] };
  orderSummary: { ordersThisMonth: number; valueThisMonth: number; awaitingApproval: number; approvedNotOrdered: number; convertedToPo: number; totalOrders: number };
  orderTrend: { month: string; orders: number; value: number }[];
  categoryDistribution: { name: string; value: number }[];
  recentOrders: { id: string; prId: string; date: string; supplier: string; items: number; total: number; status: string; purchaseOrders: { poId: string; poNumber: string }[]; requester: string | null }[];
  trendingProducts: { id: string; name: string; supplier: string; orders: number; quantity: number; growth: number | null }[];
  priceCheck: { sku: string; name: string; supplier: string; catalogPrice: number; lastPaid: number; lastPaidOn: string; lastPaidFrom: string | null; differencePct: number | null }[];
  savings: { alternatives: { sku: string; name: string; boughtFrom: string; cheaperFrom: string; quantity: number; saving: number }[]; alternativeSaving: number; multiSourcedSkus: number };
}

interface EProcurementMarketplaceProps {}

const EProcurementMarketplace: React.FC<EProcurementMarketplaceProps> = () => {
  const [activeTab, setActiveTab] = useState('marketplace');
  const [viewMode, setViewMode] = useState('grid');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [cartItems, setCartItems] = useState<CartLine[]>([]);
  const [showFilters, setShowFilters] = useState(true);

  // --- Compare modal state ---
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);

  // --- Product detail modal state ---
  const [isProductDetailModalOpen, setIsProductDetailModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);

  // --- Favorites modal state ---
  const [isFavoritesModalOpen, setIsFavoritesModalOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('eprocurement-favorites') : null;
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // --- Settings modal state ---
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [showOutOfStock, setShowOutOfStock] = useState(true);
  const [defaultSort, setDefaultSort] = useState('relevance');

  // Marketplace products (loaded from backend getMarketplaceInsights().products)
  const [marketplaceProducts, setMarketplaceProducts] = useState<Array<{
    id: string;
    name: string;
    supplier: string;
    category: string;
    price: number;
    unit: string;
    rating: number | null;
    inStock: boolean;
    leadTime: string;
    leadDays: number | null;
    minOrder: number;
    description: string;
    image?: string;
    ordered?: number;
    sku?: string;
    supplierId?: string;
  }>>([]);

  // Categories (loaded from backend getMarketplaceInsights().categories)
  const [categories, setCategories] = useState<Array<{ id: string; name: string; count: number }>>([]);

  // Supplier stores (connected suppliers) loaded from backend
  const [supplierStores, setSupplierStores] = useState<MarketplaceSupplier[]>([]);

  const [insights, setInsights] = useState<MarketplaceInsights | null>(null);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const supplierRating = React.useMemo(
    () => new Map((insights?.suppliers ?? []).map((s) => [s.id, s.rating])),
    [insights],
  );

  const loadMarketplaceInsights = React.useCallback(async () => {
    try {
      const data: MarketplaceInsights = await procurementPagesService.getMarketplaceInsights();
      setInsights(data);
      setSupplierStores(Array.isArray(data?.suppliers) ? data.suppliers : []);
      setInsightsError(null);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Failed to load marketplace figures');
    }
  }, []);

  // Products: active supplier catalogue items (procurement/marketplace/catalog).
  const loadCatalog = React.useCallback(async () => {
    try {
      const items = await procurementPagesService.getMarketplaceCatalog();
      const products = items.map((c) => ({
        id: c.id,
        sku: c.sku,
        name: c.name,
        supplier: c.supplierName,
        supplierId: c.supplierId,
        category: c.category || 'Uncategorised',
        price: Number(c.unitPrice) || 0,
        unit: c.uom || 'EA',
        rating: null,
        inStock: c.status === 'active',
        leadTime: c.leadTimeDays != null ? `${c.leadTimeDays} days` : '—',
        leadDays: c.leadTimeDays != null ? Number(c.leadTimeDays) : null,
        minOrder: 1,
        description: c.description || '',
      }));
      setMarketplaceProducts(products);
      const counts = new Map<string, number>();
      products.forEach((p) => counts.set(p.category, (counts.get(p.category) ?? 0) + 1));
      setCategories([
        { id: 'all', name: 'All', count: products.length },
        ...Array.from(counts.entries()).map(([name, count]) => ({ id: name, name, count })),
      ]);
      setCatalogError(null);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Failed to load the catalogue');
    }
  }, []);

  useEffect(() => {
    void loadMarketplaceInsights();
    void loadCatalog();
  }, [loadMarketplaceInsights, loadCatalog]);

  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [maxPrice, setMaxPrice] = useState('');
  const [fastShip, setFastShip] = useState(false);
  const [minRating, setMinRating] = useState(0);
  const [selectedSupplier, setSelectedSupplier] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const router = useRouter();
  const PAGE_SIZE = 12;

  const filteredProducts = marketplaceProducts.filter((p) => {
    if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
    if (selectedSupplier && p.supplierId !== selectedSupplier) return false;
    if (!showOutOfStock && !p.inStock) return false;
    if (maxPrice !== '' && p.price > Number(maxPrice)) return false;
    if (fastShip && (p.leadDays === null || p.leadDays > 7)) return false;
    if (minRating > 0 && (supplierRating.get(p.supplierId ?? '') ?? 0) < minRating) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return [p.name, p.supplier, p.category, p.sku ?? '', p.description].some((v) => v.toLowerCase().includes(q));
    }
    return true;
  }).sort((a, b) => {
    const ratingOf = (id?: string | null) => supplierRating.get(id ?? '') ?? 0;
    if (defaultSort === 'price_asc') return a.price - b.price;
    if (defaultSort === 'price_desc') return b.price - a.price;
    if (defaultSort === 'rating') return ratingOf(b.supplierId) - ratingOf(a.supplierId);
    return 0;
  });
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pagedProducts = filteredProducts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const addToCart = (product: any) => {
    setCartItems((prev) => {
      const existing = prev.find((l) => l.id === product.id);
      if (existing) {
        return prev.map((l) => (l.id === product.id ? { ...l, quantity: l.quantity + (product.minOrder || 1) } : l));
      }
      return [
        ...prev,
        {
          id: product.id,
          name: product.name,
          supplier: product.supplier,
          price: Number(product.price) || 0,
          unit: product.unit,
          quantity: product.minOrder || 1,
        },
      ];
    });
    setNotice(`${product.name} added to cart.`);
  };

  const renderMarketplace = () => (
    <div className="flex gap-3">
      {/* Filters Sidebar */}
      {showFilters && (
        <div className="w-64 bg-white rounded-lg shadow p-3">
          <h3 className="font-semibold mb-2">Filters</h3>

          {/* Categories */}
          <div className="mb-3">
            <h4 className="text-sm font-medium mb-3">Categories</h4>
            <div className="space-y-2">
              {categories.map((category) => (
                <label key={category.id} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="category"
                    checked={selectedCategory === category.id}
                    onChange={() => setSelectedCategory(category.id)}
                    className="rounded"
                  />
                  <span className="text-sm">{category.name}</span>
                  <span className="text-xs text-gray-500">({category.count})</span>
                </label>
              ))}
            </div>
          </div>

          {/* Price */}
          <div className="mb-3">
            <h4 className="text-sm font-medium mb-3">Maximum Unit Price</h4>
            <input
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => { setMaxPrice(e.target.value); setPage(1); }}
              placeholder="Any"
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
          </div>

          {/* Lead time */}
          <div className="mb-3">
            <h4 className="text-sm font-medium mb-3">Lead Time</h4>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="rounded" checked={fastShip} onChange={(e) => { setFastShip(e.target.checked); setPage(1); }} />
              <span className="text-sm">Ships within 7 days</span>
            </label>
          </div>

          {/* Supplier rating */}
          <div className="mb-3">
            <h4 className="text-sm font-medium mb-3">Minimum Supplier Rating</h4>
            <div className="space-y-2">
              {[0, 4, 3, 2].map((rating) => (
                <label key={rating} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="rating"
                    className="rounded"
                    checked={minRating === rating}
                    onChange={() => { setMinRating(rating); setPage(1); }}
                  />
                  {rating === 0 ? (
                    <span className="text-sm">Any</span>
                  ) : (
                    <div className="flex items-center">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className={`h-4 w-4 ${i < rating ? 'text-yellow-400 fill-current' : 'text-gray-300'}`} />
                      ))}
                      <span className="text-sm ml-1">& up</span>
                    </div>
                  )}
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Products Grid */}
      <div className="flex-1">
        {/* Search and View Controls */}
        <div className="bg-white rounded-lg shadow p-3 mb-3">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowFilters(!showFilters)}
                className="p-2 hover:bg-gray-100 rounded"
                title="Toggle Filters"
              >
                <Filter className="h-5 w-5" />
              </button>
              <div className="flex items-center border rounded-lg px-3 py-2 w-96">
                <Search className="h-4 w-4 text-gray-400 mr-2" />
                <input
                  type="text"
                  placeholder="Search products, suppliers, or categories..."
                  className="outline-none flex-1"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <button
                onClick={handleCompareProducts}
                className="flex items-center space-x-2 px-3 py-2 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 transition-colors"
                title="Compare Products"
              >
                <BarChart3 className="h-4 w-4" />
                <span>Compare</span>
              </button>
              <button
                onClick={handlePlaceOrder}
                className="flex items-center space-x-2 px-3 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
                title="Place Order"
              >
                <CheckCircle className="h-4 w-4" />
                <span>Place Order</span>
              </button>
              <button
                onClick={handleTrackDelivery}
                className="flex items-center space-x-2 px-3 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors"
                title="Track Delivery"
              >
                <Truck className="h-4 w-4" />
                <span>Track</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Sort products"
                value={defaultSort}
                onChange={(e) => setDefaultSort(e.target.value)}
                className="px-3 py-2 border rounded-lg text-sm"
              >
                <option value="relevance">Sort by: Relevance</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="rating">Rating: High to Low</option>
              </select>

              <div className="flex gap-1">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-2 rounded ${viewMode === 'grid' ? 'bg-blue-100 text-blue-600' : 'hover:bg-gray-100'}`}
                  title="Grid View"
                >
                  <Grid className="h-5 w-5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-2 rounded ${viewMode === 'list' ? 'bg-blue-100 text-blue-600' : 'hover:bg-gray-100'}`}
                  title="List View"
                >
                  <List className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Products Display */}
        <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3' : 'space-y-2'}>
          {pagedProducts.length === 0 && (
            <div className="bg-white rounded-lg shadow p-6 text-sm text-gray-500 col-span-full">
              {marketplaceProducts.length === 0
                ? 'No supplier catalogue items yet. Suppliers publish items through the supplier portal catalogue.'
                : 'No catalogue items match the filters.'}
            </div>
          )}
          {pagedProducts.map((product) => (
            <div key={product.id} className={`bg-white rounded-lg shadow hover:shadow-lg transition-shadow ${
              viewMode === 'list' ? 'flex gap-3 p-3' : 'p-6'
            }`}>
              {/* Product Image */}
              <div className={viewMode === 'list' ? 'w-32 h-32' : 'w-full h-48 mb-2'}>
                <div className="bg-gray-200 rounded-lg w-full h-full flex items-center justify-center">
                  <Package className="h-12 w-12 text-gray-400" />
                </div>
              </div>

              <div className={viewMode === 'list' ? 'flex-1' : ''}>
                {/* Product Info */}
                <div className="mb-3">
                  <div className="flex justify-between items-start mb-2">
                    <h4 className="font-semibold text-lg">{product.name}</h4>
                    <button
                      onClick={() => toggleFavorite(product.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 border rounded-lg text-sm transition-colors ${
                        favorites.includes(product.id)
                          ? 'border-red-400 bg-red-50 text-red-600'
                          : 'border-gray-300 hover:bg-gray-50 text-gray-600'
                      }`}
                      title={favorites.includes(product.id) ? 'Remove from Favorites' : 'Add to Favorites'}
                    >
                      <Heart className={`h-5 w-5 ${favorites.includes(product.id) ? 'fill-current text-red-500' : 'text-gray-400'}`} />
                      <span>{favorites.includes(product.id) ? 'Saved' : 'Favorite'}</span>
                    </button>
                  </div>
                  <p className="text-sm text-gray-600 mb-2">{product.supplier}</p>
                  <p className="text-xs text-gray-500">{product.description}</p>
                </div>

                {/* Supplier rating (vendor master) */}
                <div className="flex items-center gap-2 mb-3 text-sm">
                  {supplierRating.get(product.supplierId ?? '') != null ? (
                    <>
                      <Star className="h-4 w-4 text-yellow-400 fill-current" />
                      <span>{supplierRating.get(product.supplierId ?? '')}</span>
                      <span className="text-gray-500">supplier rating</span>
                    </>
                  ) : (
                    <span className="text-gray-400">Supplier not rated</span>
                  )}
                </div>

                {/* Price and Stock */}
                <div className="mb-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold">{money(product.price)}</span>
                    <span className="text-sm text-gray-600">{product.unit}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-2 text-sm">
                    <span className={`flex items-center gap-1 ${product.inStock ? 'text-green-600' : 'text-red-600'}`}>
                      {product.inStock ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                      {product.inStock ? 'In Stock' : 'Out of Stock'}
                    </span>
                    <span className="text-gray-600">Lead: {product.leadTime}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAddToCart(product)}
                    className="flex-1 bg-blue-500 text-white py-2 rounded hover:bg-blue-600 flex items-center justify-center gap-2"
                    disabled={!product.inStock}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    Add to Cart
                  </button>
                  <button
                    onClick={() => handleViewProductDetails(product)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded hover:bg-gray-50"
                    title="View Product Details"
                  >
                    <Eye className="h-4 w-4 text-gray-600" />
                    <span className="text-gray-700">View</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        {pageCount > 1 && (
          <div className="flex justify-center gap-2 mt-8">
            <button
              onClick={() => setPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
              className="inline-flex items-center gap-1.5 px-3 py-2 border rounded hover:bg-gray-50 disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4 text-gray-600" />
              <span className="text-gray-700">Previous</span>
            </button>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                onClick={() => setPage(n)}
                className={`px-4 py-2 border rounded ${n === currentPage ? 'bg-blue-500 text-white' : 'hover:bg-gray-50'}`}
              >
                {n}
              </button>
            ))}
            <button
              onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
              disabled={currentPage === pageCount}
              className="inline-flex items-center gap-1.5 px-3 py-2 border rounded hover:bg-gray-50 disabled:opacity-50"
            >
              <span className="text-gray-700">Next</span>
              <ChevronRight className="h-4 w-4 text-gray-600" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const [supplierSearch, setSupplierSearch] = useState('');
  const [supplierCategory, setSupplierCategory] = useState('all');
  const supplierCategories = React.useMemo(
    () => [...new Set(supplierStores.flatMap((s: MarketplaceSupplier) => s.categories))].sort(),
    [supplierStores],
  );
  const visibleSuppliers = supplierStores.filter(
    (s: MarketplaceSupplier) =>
      (supplierCategory === 'all' || s.categories.includes(supplierCategory)) &&
      (!supplierSearch.trim() || (s.name ?? '').toLowerCase().includes(supplierSearch.trim().toLowerCase())),
  );
  const PIE = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#9CA3AF'];
  const noData = (text: string) => <p className="text-sm text-gray-500 py-10 text-center">{text}</p>;

  const renderSuppliers = () => (
    <div className="space-y-3">
      {insightsError && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{insightsError}</div>}
      <div className="bg-white rounded-lg shadow p-3">
        <div className="flex justify-between items-center mb-3 gap-2 flex-wrap">
          <h3 className="text-lg font-semibold">Supplier Directory</h3>
          <div className="flex gap-2">
            <div className="flex items-center border rounded-lg px-3 py-2">
              <Search className="h-4 w-4 text-gray-400 mr-2" />
              <input
                type="text"
                value={supplierSearch}
                onChange={(e) => setSupplierSearch(e.target.value)}
                placeholder="Search suppliers..."
                className="outline-none"
              />
            </div>
            <select value={supplierCategory} onChange={(e) => setSupplierCategory(e.target.value)} className="px-3 py-2 border rounded-lg">
              <option value="all">All Categories</option>
              {supplierCategories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {visibleSuppliers.length === 0 ? (
          noData(supplierStores.length ? 'No supplier matches the filters.' : 'No supplier has active catalogue items yet.')
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {visibleSuppliers.map((store: MarketplaceSupplier) => (
              <div key={store.id} className="border rounded-lg p-3">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center">
                      <Store className="h-6 w-6 text-gray-400" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-lg">{store.name}</h4>
                      <p className="text-sm text-gray-600">
                        {store.memberSince ? `Vendor since ${store.memberSince}` : store.inVendorMaster ? 'Vendor' : 'Not in the vendor master'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-sm">
                    {store.rating !== null ? (
                      <>
                        <Star className="h-4 w-4 text-yellow-400 fill-current" />
                        {store.rating}
                      </>
                    ) : (
                      <span className="text-gray-400">Not rated</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-2 text-sm">
                  <div>
                    <p className="text-gray-600">Catalogue items</p>
                    <p className="font-semibold">{store.catalogItems}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Marketplace orders</p>
                    <p className="font-semibold">{store.marketplaceOrders}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">On-time delivery</p>
                    <p className="font-semibold">{store.onTimeDelivery === null ? 'No evaluation' : `${store.onTimeDelivery}%`}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Categories</p>
                    <p>{(store.categories ?? []).join(', ') || '—'}</p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setSelectedSupplier(store.id);
                      setPage(1);
                      setActiveTab('marketplace');
                    }}
                    className="flex-1 bg-blue-500 text-white py-2 rounded hover:bg-blue-600"
                  >
                    Browse Items
                  </button>
                  <button
                    onClick={() => router.push('/procurement/supplier-portal')}
                    className="flex-1 border border-gray-300 py-2 rounded hover:bg-gray-50"
                  >
                    Message Supplier
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="bg-white rounded-lg shadow p-3">
          <h4 className="font-semibold mb-2">Suppliers by Category</h4>
          {!insights?.suppliersByCategory.length ? noData('No catalogue items yet.') : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={insights.suppliersByCategory}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="category" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="suppliers" name="Suppliers" fill="#3B82F6" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-lg shadow p-3">
          <h4 className="font-semibold mb-2">Supplier Rating (vendor master)</h4>
          {!insights?.ratingDistribution.length ? noData('No suppliers yet.') : (
            <ResponsiveContainer width="100%" height={250}>
              <RePieChart>
                <Pie data={insights.ratingDistribution} cx="50%" cy="50%" labelLine={false} label={({ name, value }) => `${name}: ${value}`} outerRadius={80} dataKey="value">
                  {(insights.ratingDistribution ?? []).map((d, i) => (
                    <Cell key={d.name} fill={PIE[i % PIE.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </RePieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-lg shadow p-3">
          <h4 className="font-semibold mb-2">Supplier Performance</h4>
          {!insights?.supplierPerformance.evaluatedSuppliers ? noData('No catalogue supplier has a vendor evaluation yet.') : (
            <>
              <ResponsiveContainer width="100%" height={230}>
                <RadarChart data={(insights.supplierPerformance.criteria ?? []).map((c) => ({ ...c, value: c.value ?? 0 }))}>
                  <PolarGrid />
                  <PolarAngleAxis dataKey="metric" />
                  <PolarRadiusAxis angle={90} domain={[0, 100]} />
                  <Radar name="Average score" dataKey="value" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.5} />
                </RadarChart>
              </ResponsiveContainer>
              <p className="text-xs text-gray-500">Latest evaluation of {insights.supplierPerformance.evaluatedSuppliers} catalogue suppliers</p>
            </>
          )}
        </div>
      </div>
    </div>
  );

  const renderOrders = () => {
    const o = insights?.orderSummary;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          {[
            { icon: <ShoppingBag className="h-8 w-8 text-blue-500" />, tag: 'This Month', value: o ? String(o.ordersThisMonth) : '—', label: 'Cart orders' },
            { icon: <Clock className="h-8 w-8 text-amber-500" />, tag: 'Open', value: o ? String(o.awaitingApproval) : '—', label: 'Awaiting approval' },
            { icon: <DollarSign className="h-8 w-8 text-purple-500" />, tag: 'This Month', value: o ? money(o.valueThisMonth) : '—', label: 'Order value' },
            { icon: <Truck className="h-8 w-8 text-green-500" />, tag: 'All time', value: o ? `${o.convertedToPo} / ${o.totalOrders}` : '—', label: 'Turned into POs' },
          ].map((c) => (
            <div key={c.label} className="bg-white rounded-lg shadow p-3">
              <div className="flex items-center justify-between mb-2">
                {c.icon}
                <span className="text-sm text-gray-500">{c.tag}</span>
              </div>
              <p className="text-2xl font-bold">{c.value}</p>
              <p className="text-sm text-gray-600">{c.label}</p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-lg font-semibold">Recent Cart Orders</h3>
            <button onClick={() => router.push('/procurement/purchase-requisition')} className="text-blue-600 hover:text-blue-800">
              All requisitions
            </button>
          </div>
          {!insights?.recentOrders.length ? noData('No order has been placed from the marketplace cart yet.') : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    {['Requisition', 'Date', 'Supplier', 'Lines', 'Total', 'Status', 'Purchase Orders', ''].map((h) => (
                      <th key={h} className="text-left py-2">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(insights.recentOrders ?? []).map((order) => (
                    <tr key={order.prId} className="border-b hover:bg-gray-50">
                      <td className="py-2">{order.id}</td>
                      <td className="py-2">{order.date}</td>
                      <td className="py-2">{order.supplier}</td>
                      <td className="py-2">{order.items}</td>
                      <td className="py-2">{money(order.total)}</td>
                      <td className="py-2">
                        <span className="px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-800">{order.status}</span>
                      </td>
                      <td className="py-2 text-sm">
                        {(order.purchaseOrders ?? []).length === 0 ? '—' : (order.purchaseOrders ?? []).map((p) => (
                          <button key={p.poId} onClick={() => router.push(`/procurement/purchase-orders/view/${p.poId}`)} className="text-blue-600 hover:underline mr-2">
                            {p.poNumber}
                          </button>
                        ))}
                      </td>
                      <td className="py-2">
                        <button
                          onClick={() => router.push(`/procurement/requisitions/view/${order.prId}`)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                        >
                          <Eye className="h-4 w-4 text-gray-600" />
                          <span className="text-gray-700">View</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Cart Orders by Month</h4>
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={insights?.orderTrend ?? []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis yAxisId="left" allowDecimals={false} />
                <YAxis yAxisId="right" orientation="right" tickFormatter={(v) => money(Number(v))} width={80} />
                <Tooltip />
                <Legend />
                <Area yAxisId="left" type="monotone" dataKey="orders" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.3} name="Orders" />
                <Area yAxisId="right" type="monotone" dataKey="value" stroke="#10B981" fill="#10B981" fillOpacity={0.1} name="Value" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Order Value by Category</h4>
            {!insights?.categoryDistribution.length ? noData('No cart orders yet.') : (
              <>
                <ResponsiveContainer width="100%" height={220}>
                  <RePieChart>
                    <Pie data={insights.categoryDistribution} cx="50%" cy="50%" innerRadius={55} outerRadius={80} dataKey="value">
                      {(insights.categoryDistribution ?? []).map((d, i) => (
                        <Cell key={d.name} fill={PIE[i % PIE.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => money(v)} />
                  </RePieChart>
                </ResponsiveContainer>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {(insights.categoryDistribution ?? []).map((d, i) => (
                    <div key={d.name} className="flex items-center gap-2 text-sm">
                      <div className="w-3 h-3 rounded" style={{ backgroundColor: PIE[i % PIE.length] }} />
                      {d.name}: {money(d.value)}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderAnalytics = () => (
    <div className="space-y-3">
      <div className="bg-white rounded-lg shadow p-3">
        <h3 className="text-lg font-semibold mb-2">Most Ordered Items (last 90 days)</h3>
        {!insights?.trendingProducts.length ? noData('Nothing ordered from the cart in the last 90 days.') : (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
            {(insights.trendingProducts ?? []).map((p) => (
              <div key={p.id} className="text-center border rounded-lg p-3">
                <Package className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                <p className="font-medium text-sm">{p.name}</p>
                <p className="text-xs text-gray-600">{p.supplier}</p>
                <p className="text-xs text-gray-600">{p.quantity} units · {p.orders} orders</p>
                <p className="text-xs text-gray-500">
                  {p.growth === null ? 'not ordered in the 90 days before' : `${p.growth > 0 ? '+' : ''}${p.growth}% vs previous 90 days`}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg shadow p-3">
        <h4 className="font-semibold mb-2">Catalogue Price vs Last Price Paid</h4>
        {!insights?.priceCheck.length ? noData('No catalogue SKU has been bought on a purchase order yet.') : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                {['SKU', 'Item', 'Catalogue supplier', 'Catalogue price', 'Last paid', 'Paid on', 'Difference'].map((h) => (
                  <th key={h} className="text-left py-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(insights.priceCheck ?? []).map((p) => (
                <tr key={`${p.sku}-${p.supplier}`} className="border-b">
                  <td className="py-2">{p.sku}</td>
                  <td className="py-2">{p.name}</td>
                  <td className="py-2">{p.supplier}</td>
                  <td className="py-2">{money(p.catalogPrice)}</td>
                  <td className="py-2">{money(p.lastPaid)}{p.lastPaidFrom ? ` (${p.lastPaidFrom})` : ''}</td>
                  <td className="py-2">{p.lastPaidOn}</td>
                  <td className={`py-2 ${p.differencePct !== null && p.differencePct > 0 ? 'text-red-600' : 'text-green-600'}`}>
                    {p.differencePct === null ? '—' : `${p.differencePct > 0 ? '+' : ''}${p.differencePct}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="bg-white rounded-lg shadow p-3">
        <h3 className="text-lg font-semibold mb-2">Cheaper Alternatives</h3>
        <p className="text-sm text-gray-600 mb-2">
          Cart lines in the last 90 days where another supplier lists the same SKU for less.{' '}
          {insights ? `${insights.savings.multiSourcedSkus} SKUs are offered by more than one supplier.` : ''}
        </p>
        {!insights?.savings.alternatives.length ? noData('No cheaper alternative found for recent orders.') : (
          <>
            <p className="text-2xl font-bold text-green-600 mb-2">{money(insights.savings.alternativeSaving)}</p>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  {['SKU', 'Item', 'Bought from', 'Cheaper from', 'Quantity', 'Saving'].map((h) => (
                    <th key={h} className="text-left py-2">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(insights.savings.alternatives ?? []).map((a, i) => (
                  <tr key={i} className="border-b">
                    <td className="py-2">{a.sku}</td>
                    <td className="py-2">{a.name}</td>
                    <td className="py-2">{a.boughtFrom}</td>
                    <td className="py-2">{a.cheaperFrom}</td>
                    <td className="py-2">{a.quantity}</td>
                    <td className="py-2 text-green-600">{money(a.saving)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );

  const Plus = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  );

  // Handler functions
  const handleBrowseCatalog = () => {
    setActiveTab('marketplace');
  };

  const handleAddToCart = (product: any) => {
    addToCart(product);
  };

  const handleCompareProducts = () => {
    setIsCompareModalOpen(true);
  };

  // Checkout happens in the cart, which creates a purchase requisition.
  const handlePlaceOrder = () => {
    setIsCartOpen(true);
  };

  const handleTrackDelivery = () => {
    setActiveTab('orders');
  };

  const handleViewProductDetails = (product: any) => {
    setSelectedProduct(product);
    setIsProductDetailModalOpen(true);
  };

  const handleManageCart = () => {
    setIsCartOpen(true);
  };

  const handleSearchProducts = () => {
    // The search box in the marketplace tab already filters live via searchTerm.
    setActiveTab('marketplace');
  };

  const handleViewSupplierProfile = (supplier: string) => {
    setActiveTab('suppliers');
  };

  const handleManageFavorites = () => {
    setIsFavoritesModalOpen(true);
  };

  const toggleFavorite = (productId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId];
      try {
        localStorage.setItem('eprocurement-favorites', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const removeFavorite = (productId: string) => {
    setFavorites((prev) => {
      const next = prev.filter((id) => id !== productId);
      try {
        localStorage.setItem('eprocurement-favorites', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleViewOrderHistory = () => {
    setActiveTab('orders');
  };

  const handleRefresh = () => {
    void loadMarketplaceInsights();
    void loadCatalog();
  };

  const handleSettings = () => {
    setIsSettingsModalOpen(true);
  };

  return (
    <div className="p-6">
      {catalogError && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{catalogError}</div>
      )}
      {notice && (
        <div className="mb-3 flex justify-between rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-green-700" title="Dismiss">×</button>
        </div>
      )}
      {selectedSupplier && (
        <div className="mb-3 flex justify-between rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
          <span>Showing one supplier&apos;s catalogue.</span>
          <button onClick={() => setSelectedSupplier(null)} className="underline">Show all suppliers</button>
        </div>
      )}
      <MarketplaceCartModal
        open={isCartOpen}
        lines={cartItems}
        onChange={setCartItems}
        onClose={() => setIsCartOpen(false)}
        onCheckedOut={(pr) => {
          setIsCartOpen(false);
          router.push(`/procurement/requisitions/view/${pr.id}`);
        }}
      />
      <div className="mb-3">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold mb-2">E-Procurement Marketplace</h2>
            <p className="text-gray-600">Discover products, connect with suppliers, and manage orders</p>
          </div>
          <div className="flex space-x-2">
            <button
              onClick={handleBrowseCatalog}
              className="flex items-center space-x-2 px-4 py-2 bg-white text-blue-600 border border-blue-600 rounded-lg hover:bg-blue-50 transition-colors"
              title="Browse Catalog"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Browse</span>
            </button>
            <button
              onClick={handleSearchProducts}
              className="flex items-center space-x-2 px-4 py-2 bg-white text-purple-600 border border-purple-600 rounded-lg hover:bg-purple-50 transition-colors"
              title="Search Products"
            >
              <Search className="h-4 w-4" />
              <span>Search</span>
            </button>
            <button
              onClick={handleManageCart}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
              title="Manage Cart"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>Cart ({cartItems.length})</span>
            </button>
            <button
              onClick={handleViewOrderHistory}
              className="flex items-center space-x-2 px-4 py-2 bg-white text-green-600 border border-green-600 rounded-lg hover:bg-green-50 transition-colors"
              title="View Order History"
            >
              <Package className="h-4 w-4" />
              <span>Orders</span>
            </button>
            <button
              onClick={handleManageFavorites}
              className="flex items-center space-x-2 px-4 py-2 bg-white text-red-600 border border-red-600 rounded-lg hover:bg-red-50 transition-colors"
              title="Manage Favorites"
            >
              <Heart className="h-4 w-4" />
              <span>Favorites ({favorites.length})</span>
            </button>
            <button
              onClick={handleRefresh}
              className="flex items-center space-x-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              title="Refresh Marketplace"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Refresh</span>
            </button>
            <button
              onClick={handleSettings}
              className="flex items-center space-x-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              title="Marketplace Settings"
            >
              <Settings className="h-4 w-4" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-1 mb-3 border-b">
        {['marketplace', 'suppliers', 'orders', 'analytics'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 font-medium capitalize transition-colors ${
              activeTab === tab
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'marketplace' && renderMarketplace()}
      {activeTab === 'suppliers' && renderSuppliers()}
      {activeTab === 'orders' && renderOrders()}
      {activeTab === 'analytics' && renderAnalytics()}

      {/* ── Compare Modal ── */}
      {isCompareModalOpen && (() => {
        const compareList = selectedForCompare.length >= 2
          ? marketplaceProducts.filter((p) => selectedForCompare.includes(p.id))
          : marketplaceProducts.slice(0, Math.min(3, marketplaceProducts.length));
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center p-4 border-b">
                <h3 className="text-lg font-semibold">Compare Products</h3>
                <button
                  onClick={() => setIsCompareModalOpen(false)}
                  className="p-1 hover:bg-gray-100 rounded"
                >
                  <XCircle className="h-6 w-6 text-gray-500" />
                </button>
              </div>
              {compareList.length === 0 ? (
                <div className="p-8 text-center text-gray-500">
                  <Package className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                  <p>No products to compare. Add products from the marketplace first.</p>
                </div>
              ) : (
                <div className="p-4 overflow-x-auto">
                  {/* Select products for compare */}
                  {selectedForCompare.length === 0 && (
                    <p className="text-sm text-gray-500 mb-3">
                      Showing first {compareList.length} products. Use checkboxes in the marketplace to select specific products.
                    </p>
                  )}
                  <table className="w-full border-collapse">
                    <thead>
                      <tr>
                        <th className="text-left p-3 bg-gray-50 border font-medium w-40">Attribute</th>
                        {compareList.map((p) => (
                          <th key={p.id} className="p-3 bg-gray-50 border font-medium text-center min-w-[180px]">
                            {p.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { label: 'Supplier', key: 'supplier' },
                        { label: 'SKU', key: 'sku' },
                        { label: 'Price', key: 'price', format: (v: any) => money(Number(v)) },
                        { label: 'Unit', key: 'unit' },
                        { label: 'Supplier rating', key: 'supplierId', format: (v: any) => String(supplierRating.get(v) ?? 'not rated') },
                        { label: 'Lead Time', key: 'leadTime' },
                        { label: 'Category', key: 'category' },
                      ].map(({ label, key, format }) => (
                        <tr key={key} className="hover:bg-gray-50">
                          <td className="p-3 border font-medium text-sm text-gray-600">{label}</td>
                          {compareList.map((p) => {
                            const val = (p as any)[key];
                            return (
                              <td key={p.id} className="p-3 border text-center text-sm">
                                {format ? format(val) : String(val ?? '—')}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex justify-end p-4 border-t gap-2">
                {selectedForCompare.length > 0 && (
                  <button
                    onClick={() => setSelectedForCompare([])}
                    className="px-4 py-2 border rounded-lg hover:bg-gray-50 text-sm"
                  >
                    Clear Selection
                  </button>
                )}
                <button
                  onClick={() => setIsCompareModalOpen(false)}
                  className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 text-sm"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Product Detail Modal ── */}
      {isProductDetailModalOpen && selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center p-4 border-b">
              <h3 className="text-lg font-semibold">Product Details</h3>
              <button
                onClick={() => { setIsProductDetailModalOpen(false); setSelectedProduct(null); }}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <XCircle className="h-6 w-6 text-gray-500" />
              </button>
            </div>
            <div className="p-6">
              {/* Product image placeholder */}
              <div className="w-full h-48 bg-gray-100 rounded-lg flex items-center justify-center mb-4">
                <Package className="h-16 w-16 text-gray-300" />
              </div>

              <h2 className="text-2xl font-bold mb-1">{selectedProduct.name}</h2>
              <p className="text-gray-600 mb-4">{selectedProduct.supplier}</p>

              <p className="text-sm text-gray-600 mb-4">
                Supplier rating: {supplierRating.get(selectedProduct.supplierId) ?? 'not rated'}
                {selectedProduct.sku ? ` · SKU ${selectedProduct.sku}` : ''}
              </p>

              {/* Price */}
              <div className="flex items-baseline gap-3 mb-4">
                <span className="text-3xl font-bold text-blue-600">{money(selectedProduct.price)}</span>
                <span className="text-gray-500">{selectedProduct.unit}</span>
              </div>

              {/* Description */}
              {selectedProduct.description && (
                <div className="mb-4">
                  <h4 className="font-semibold mb-1">Description</h4>
                  <p className="text-gray-600 text-sm">{selectedProduct.description}</p>
                </div>
              )}

              {/* Details grid */}
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500 mb-1">Lead Time</p>
                  <p className="font-semibold flex items-center gap-1">
                    <Clock className="h-4 w-4 text-gray-400" />
                    {selectedProduct.leadTime || '—'}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500 mb-1">Availability</p>
                  <p className={`font-semibold flex items-center gap-1 ${selectedProduct.inStock ? 'text-green-600' : 'text-red-600'}`}>
                    {selectedProduct.inStock ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                    {selectedProduct.inStock ? 'In Stock' : 'Out of Stock'}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500 mb-1">Category</p>
                  <p className="font-semibold">{selectedProduct.category || '—'}</p>
                </div>
              </div>

            </div>
            <div className="flex gap-3 p-4 border-t">
              <button
                onClick={() => { handleAddToCart(selectedProduct); setIsProductDetailModalOpen(false); setSelectedProduct(null); }}
                disabled={!selectedProduct.inStock}
                className="flex-1 bg-blue-500 text-white py-2 rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <ShoppingCart className="h-4 w-4" />
                Add to Cart
              </button>
              <button
                onClick={() => toggleFavorite(selectedProduct.id)}
                className={`px-4 py-2 border rounded-lg flex items-center gap-2 transition-colors ${
                  favorites.includes(selectedProduct.id)
                    ? 'border-red-400 bg-red-50 text-red-600'
                    : 'border-gray-300 hover:bg-gray-50 text-gray-600'
                }`}
              >
                <Heart className={`h-4 w-4 ${favorites.includes(selectedProduct.id) ? 'fill-current text-red-500' : ''}`} />
                {favorites.includes(selectedProduct.id) ? 'Saved' : 'Save'}
              </button>
              <button
                onClick={() => { setIsProductDetailModalOpen(false); setSelectedProduct(null); }}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Favorites Modal ── */}
      {isFavoritesModalOpen && (() => {
        const favoriteProducts = marketplaceProducts.filter((p) => favorites.includes(p.id));
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center p-4 border-b">
                <h3 className="text-lg font-semibold">
                  My Favorites
                  <span className="ml-2 text-sm font-normal text-gray-500">({favoriteProducts.length} items)</span>
                </h3>
                <button
                  onClick={() => setIsFavoritesModalOpen(false)}
                  className="p-1 hover:bg-gray-100 rounded"
                >
                  <XCircle className="h-6 w-6 text-gray-500" />
                </button>
              </div>
              <div className="p-4">
                {favoriteProducts.length === 0 ? (
                  <div className="py-12 text-center text-gray-500">
                    <Heart className="h-12 w-12 mx-auto mb-3 text-gray-200" />
                    <p className="font-medium mb-1">No favorites yet</p>
                    <p className="text-sm">Click the heart icon on any product to save it here.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {favoriteProducts.map((product) => (
                      <div key={product.id} className="flex items-center gap-4 border rounded-lg p-3 hover:bg-gray-50">
                        <div className="w-16 h-16 bg-gray-100 rounded-lg flex-shrink-0 flex items-center justify-center">
                          <Package className="h-8 w-8 text-gray-300" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold truncate">{product.name}</h4>
                          <p className="text-sm text-gray-500">{product.supplier}</p>
                          <div className="flex items-center gap-3 mt-1">
                            <span className="text-blue-600 font-bold">{money(product.price)} {product.unit}</span>
                            <span className={`text-xs ${product.inStock ? 'text-green-600' : 'text-red-600'}`}>
                              {product.inStock ? 'In Stock' : 'Out of Stock'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button
                            onClick={() => { handleAddToCart(product); }}
                            disabled={!product.inStock}
                            className="px-3 py-1.5 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                          >
                            Add to Cart
                          </button>
                          <button
                            onClick={() => removeFavorite(product.id)}
                            className="px-3 py-1.5 border border-red-300 text-red-600 rounded hover:bg-red-50 text-sm"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex justify-end p-4 border-t">
                <button
                  onClick={() => setIsFavoritesModalOpen(false)}
                  className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 text-sm"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Settings Modal ── */}
      {isSettingsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
            <div className="flex justify-between items-center p-4 border-b">
              <h3 className="text-lg font-semibold">Marketplace Settings</h3>
              <button
                onClick={() => setIsSettingsModalOpen(false)}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <XCircle className="h-6 w-6 text-gray-500" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              {/* Show out-of-stock */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Show out-of-stock items</p>
                  <p className="text-sm text-gray-500">Include unavailable products in search results</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOutOfStock}
                    onChange={(e) => setShowOutOfStock(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                </label>
              </div>

              {/* Default sort */}
              <div>
                <label className="block font-medium mb-1">Default sort order</label>
                <p className="text-sm text-gray-500 mb-2">How products are ordered when browsing the marketplace</p>
                <select
                  value={defaultSort}
                  onChange={(e) => setDefaultSort(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
                >
                  <option value="relevance">Relevance</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="rating">Rating: High to Low</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 p-4 border-t">
              <button
                onClick={() => setIsSettingsModalOpen(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={() => setIsSettingsModalOpen(false)}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 text-sm"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EProcurementMarketplace;