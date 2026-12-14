/** Demo catalog. Brands are fictional. Prices are in rupees here; the seed converts them to paise. */
export interface SeedProduct {
  name: string;
  category: 'electronics' | 'fashion' | 'home';
  brand: string;
  price: number;
  mrp?: number;
  stock: number;
  emoji: string; // drawn into the product's placeholder image
  hue: number; // background colour of that image
  description: string;
}

export const SEED_PRODUCTS: SeedProduct[] = [
  // Electronics
  { name: 'Auralux Wireless Headphones', category: 'electronics', brand: 'Auralux', price: 2999, mrp: 4999, stock: 25, emoji: '🎧', hue: 250, description: 'Over-ear Bluetooth headphones with active noise cancellation, 40-hour battery life and fast charging (10 minutes for 5 hours of playback). Soft memory-foam cushions and a foldable design for travel.' },
  { name: 'Auralux Buds Pro', category: 'electronics', brand: 'Auralux', price: 1799, mrp: 2999, stock: 40, emoji: '🎵', hue: 280, description: 'True wireless earbuds with low-latency gaming mode, IPX5 sweat resistance and a pocket-sized charging case with 30 hours of total playback.' },
  { name: 'Voltix Smartwatch S2', category: 'electronics', brand: 'Voltix', price: 3499, mrp: 5999, stock: 18, emoji: '⌚', hue: 200, description: '1.8-inch AMOLED smartwatch with heart-rate and SpO2 tracking, 100+ sports modes, Bluetooth calling and up to 7 days of battery.' },
  { name: 'Voltix 20000mAh Power Bank', category: 'electronics', brand: 'Voltix', price: 1499, mrp: 2199, stock: 60, emoji: '🔋', hue: 140, description: 'Slim 20000mAh power bank with 22.5W fast charging, USB-C in/out and two USB-A ports. Charges a phone four times over.' },
  { name: 'Pixelon Mechanical Keyboard', category: 'electronics', brand: 'Pixelon', price: 3299, mrp: 4499, stock: 12, emoji: '⌨️', hue: 20, description: 'Compact 75% mechanical keyboard with hot-swappable tactile switches, white backlight and a detachable USB-C cable.' },
  { name: 'Pixelon Wireless Mouse', category: 'electronics', brand: 'Pixelon', price: 899, mrp: 1299, stock: 4, emoji: '🖱️', hue: 330, description: 'Silent-click wireless mouse with adjustable DPI up to 3200, ergonomic shape and 18 months of battery life from one AA cell.' },
  { name: 'Voltix Portable Speaker', category: 'electronics', brand: 'Voltix', price: 2499, mrp: 3499, stock: 0, emoji: '🔊', hue: 180, description: 'Waterproof (IP67) Bluetooth speaker with deep bass, 16 hours of playback and a built-in strap. Pair two for stereo sound.' },
  { name: 'Pixelon 1080p Webcam', category: 'electronics', brand: 'Pixelon', price: 1999, stock: 22, emoji: '📷', hue: 220, description: 'Full HD webcam with dual noise-reducing microphones, auto light correction and a privacy shutter. Plug and play over USB.' },

  // Fashion
  { name: 'Northline Classic Denim Jacket', category: 'fashion', brand: 'Northline', price: 2199, mrp: 3299, stock: 15, emoji: '🧥', hue: 215, description: 'Mid-wash denim jacket in 100% cotton with a regular fit, button front and two chest pockets. Gets better with every wash.' },
  { name: 'Northline Everyday Sneakers', category: 'fashion', brand: 'Northline', price: 2799, mrp: 3999, stock: 30, emoji: '👟', hue: 10, description: 'Lightweight everyday sneakers with a breathable knit upper, cushioned sole and a grippy rubber outsole.' },
  { name: 'Kaira Cotton Kurta', category: 'fashion', brand: 'Kaira', price: 1299, mrp: 1899, stock: 35, emoji: '👘', hue: 35, description: 'Straight-cut kurta in soft breathable cotton with block-printed details. Comfortable for office days and festive evenings.' },
  { name: 'Kaira Silk Blend Saree', category: 'fashion', brand: 'Kaira', price: 3999, mrp: 5999, stock: 8, emoji: '🥻', hue: 320, description: 'Silk blend saree with a woven zari border and an unstitched blouse piece. Length 5.5 m plus 0.8 m blouse.' },
  { name: 'Urbanloom Oversized T-Shirt', category: 'fashion', brand: 'Urbanloom', price: 599, mrp: 999, stock: 80, emoji: '👕', hue: 160, description: 'Heavyweight 240 GSM cotton tee with a relaxed oversized fit and dropped shoulders. Pre-shrunk, so the size stays true.' },
  { name: 'Urbanloom Canvas Backpack', category: 'fashion', brand: 'Urbanloom', price: 1599, mrp: 2299, stock: 20, emoji: '🎒', hue: 45, description: '24 L water-resistant canvas backpack with a padded 15.6-inch laptop sleeve, bottle pocket and hidden anti-theft pocket.' },
  { name: 'Northline Aviator Sunglasses', category: 'fashion', brand: 'Northline', price: 999, mrp: 1599, stock: 3, emoji: '🕶️', hue: 195, description: 'Polarised aviator sunglasses with UV400 protection and a lightweight metal frame. Comes with a hard case.' },
  { name: 'Kaira Leather Wallet', category: 'fashion', brand: 'Kaira', price: 799, stock: 45, emoji: '👛', hue: 25, description: 'Slim bifold wallet in genuine leather with RFID blocking, 6 card slots and a coin pocket.' },

  // Home
  { name: 'Hearth Ceramic Dinner Set (12 pc)', category: 'home', brand: 'Hearth', price: 2499, mrp: 3599, stock: 10, emoji: '🍽️', hue: 30, description: 'Twelve-piece stoneware dinner set for four: dinner plates, quarter plates and bowls. Microwave and dishwasher safe.' },
  { name: 'Hearth Non-stick Cookware Set', category: 'home', brand: 'Hearth', price: 3199, mrp: 4599, stock: 14, emoji: '🍳', hue: 0, description: 'Three-piece induction-friendly non-stick set: fry pan, kadai with lid and tawa. PFOA-free coating.' },
  { name: 'Leafy Indoor Plant Pot Set', category: 'home', brand: 'Leafy', price: 899, mrp: 1299, stock: 26, emoji: '🪴', hue: 120, description: 'Set of three matte ceramic planters (4, 5 and 6 inch) with drainage holes and bamboo saucers.' },
  { name: 'Lumen Warm LED Desk Lamp', category: 'home', brand: 'Lumen', price: 1299, mrp: 1999, stock: 19, emoji: '💡', hue: 50, description: 'Eye-care LED desk lamp with 3 colour temperatures, 5 brightness levels, a flexible arm and a USB charging port.' },
  { name: 'Hearth Insulated Steel Bottle', category: 'home', brand: 'Hearth', price: 699, mrp: 999, stock: 70, emoji: '🥤', hue: 190, description: '1-litre double-wall stainless steel bottle that keeps drinks cold for 24 hours and hot for 12. Leak-proof lid.' },
  { name: 'Lumen Scented Candle Trio', category: 'home', brand: 'Lumen', price: 749, stock: 2, emoji: '🕯️', hue: 300, description: 'Three soy wax candles in sandalwood, jasmine and vanilla, about 25 hours of burn time each.' },
  { name: 'Leafy Cotton Bedsheet (Double)', category: 'home', brand: 'Leafy', price: 1199, mrp: 1799, stock: 33, emoji: '🛏️', hue: 230, description: '210 thread-count cotton double bedsheet with two pillow covers. Soft, breathable and colour-fast.' },
  { name: 'Hearth French Press Coffee Maker', category: 'home', brand: 'Hearth', price: 999, mrp: 1499, stock: 17, emoji: '☕', hue: 15, description: '600 ml borosilicate glass French press with a stainless steel 4-layer filter. Makes coffee or loose-leaf tea.' },
];

export const SEED_REVIEWS = [
  'Really good quality for the price. Would buy again.',
  'Exactly as described, delivery was quick.',
  'Decent, but the packaging could be better.',
  'Love it! Using it every day now.',
  'Works well. Took a day to get used to it.',
  'Great value. My family liked it too.',
];

/** Public demo logins, shown on the login page. */
export const DEMO_PASSWORD = 'ShopNestDemo1';
export const DEMO_CUSTOMER = { name: 'Demo Customer', email: 'demo@shopnest.dev' };
export const DEMO_ADMIN = { name: 'Demo Admin (read-only)', email: 'admin@shopnest.dev' };
