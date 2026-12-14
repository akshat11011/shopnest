export type Role = 'customer' | 'admin';
export type Category = 'electronics' | 'fashion' | 'home';
export const CATEGORIES: { value: Category; label: string; emoji: string }[] = [
  { value: 'electronics', label: 'Electronics', emoji: '🎧' },
  { value: 'fashion', label: 'Fashion', emoji: '👟' },
  { value: 'home', label: 'Home & Kitchen', emoji: '🪴' },
];

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  readOnly: boolean;
}

export interface ProductImage {
  url: string;
  publicId: string | null;
}

/** Money is always in paise (integer). */
export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: Category;
  brand: string;
  price: number;
  mrp: number | null;
  stock: number;
  images: ProductImage[];
  ratingAvg: number;
  ratingCount: number;
  isActive: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
}

export interface Facets {
  brands: { name: string; count: number }[];
  price: { min: number; max: number };
}

export interface Review {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export type CartProblem = 'unavailable' | 'out_of_stock' | 'low_stock' | null;
export interface Cart {
  items: { product: Product; quantity: number; lineTotal: number; problem: CartProblem }[];
  subtotal: number;
  shippingFee: number;
  total: number;
  canCheckout: boolean;
}

export interface Address {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
}

export type OrderStatus = 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled';
export interface Order {
  id: string;
  items: { productId: string; name: string; image: string; price: number; quantity: number }[];
  shippingAddress: Address;
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  statusHistory: { status: OrderStatus; at: string }[];
  paidAt: string | null;
  createdAt: string;
}
export interface AdminOrder extends Order {
  customer: { name: string; email: string } | null;
}

export interface Checkout {
  provider: 'razorpay' | 'mock';
  providerOrderId: string;
  amount: number;
  currency: 'INR';
  keyId: string | null;
}

export interface Stats {
  days: number;
  revenue: number;
  orders: number;
  avgOrderValue: number;
  customers: number;
  byDay: { date: string; revenue: number; orders: number }[];
  byStatus: Record<OrderStatus, number>;
  topProducts: { productId: string; name: string; units: number; revenue: number }[];
  lowStock: { id: string; name: string; slug: string; stock: number }[];
}
