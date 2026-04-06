// In-memory database with file persistence using JSON
// No native dependencies — works on any system
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_FILE = join(__dirname, 'data.json');

function createInitialData() {
  const now = Date.now();
  return {
    requests: [
      {
        id: uuidv4(), title: 'Smartphone under ₹20,000',
        description: 'Need a flagship killer smartphone with good camera, 5G, min 6GB RAM, 128GB storage',
        category: 'electronics', categoryIcon: '📱', budget: '₹20,000', budgetNum: 20000,
        status: 'active', intentScore: 87, groupCount: 24, offersCount: 3,
        expiresAt: now + 22 * 3600000, createdAt: now - 7200000,
      },
      {
        id: uuidv4(), title: 'Gaming Laptop under ₹60,000',
        description: 'Looking for GTX 1650 or better, 16GB RAM, 512GB SSD, good cooling system',
        category: 'gaming', categoryIcon: '🎮', budget: '₹60,000', budgetNum: 60000,
        status: 'active', intentScore: 72, groupCount: 11, offersCount: 2,
        expiresAt: now + 19 * 3600000, createdAt: now - 18000000,
      },
      {
        id: uuidv4(), title: 'Running Shoes under ₹5,000',
        description: 'Need cushioned, breathable running shoes for marathon training, size 10',
        category: 'sports', categoryIcon: '👟', budget: '₹5,000', budgetNum: 5000,
        status: 'new', intentScore: 91, groupCount: 18, offersCount: 1,
        expiresAt: now + 23 * 3600000, createdAt: now - 3600000,
      },
    ],
    offers: [],
    notifications: [
      {
        id: uuidv4(), type: 'new-offer', icon: '🎯', read: false,
        title: 'New Offer Received!', message: 'TechZone Pro submitted an offer for your smartphone',
        createdAt: now - 120000,
      },
      {
        id: uuidv4(), type: 'better-deal', icon: '💰', read: false,
        title: 'Better Deal Found!', message: 'BudgetBuzz beat the current best price by ₹1,500',
        createdAt: now - 900000,
      },
      {
        id: uuidv4(), type: 'group', icon: '👥', read: true,
        title: 'Group Growing!', message: '8 more users joined your running shoes group!',
        createdAt: now - 3600000,
      },
    ],
    groups: [],
    companies: [
      { id: uuidv4(), name: 'TechZone Pro',   logo: '🏪', rating: 4.8, totalOffers: 142 },
      { id: uuidv4(), name: 'Digital Galaxy', logo: '🌟', rating: 4.6, totalOffers: 89 },
      { id: uuidv4(), name: 'BudgetBuzz',     logo: '💰', rating: 4.4, totalOffers: 211 },
      { id: uuidv4(), name: 'GamersHub',      logo: '🎯', rating: 4.7, totalOffers: 65 },
      { id: uuidv4(), name: 'LaptopWorld',    logo: '💻', rating: 4.5, totalOffers: 103 },
      { id: uuidv4(), name: 'SportsPro India',logo: '🏋️', rating: 4.9, totalOffers: 78 },
    ],
    profile: {
      name: 'Hitesh Royal',
      avatar: '👤',
      location: 'Mumbai, Maharashtra',
      intentScore: 87,
      totalSaved: '₹12,400',
      memberSince: 'Jan 2024',
      tier: 'Gold Buyer',
      groups: 3,
      requests: 8,
    },
    orders: [],
    meta: { createdAt: now, version: 1 },
  };
}

// Load or initialise database
let _db;
function getDb() {
  if (_db) return _db;
  if (existsSync(DB_FILE)) {
    try {
      _db = JSON.parse(readFileSync(DB_FILE, 'utf8'));
      return _db;
    } catch { /* corrupt, rebuild */ }
  }
  _db = createInitialData();
  saveDb();
  return _db;
}

function saveDb() {
  writeFileSync(DB_FILE, JSON.stringify(_db, null, 2), 'utf8');
}

// ─── Requests ────────────────────────────────────────────────
export function getAllRequests() {
  return getDb().requests.sort((a, b) => b.createdAt - a.createdAt);
}

export function getRequestById(id) {
  return getDb().requests.find(r => r.id === id) || null;
}

export function createRequest(data) {
  const db = getDb();
  const req = {
    id: uuidv4(),
    title: data.title || 'Untitled Request',
    description: data.description || '',
    category: data.category || 'general',
    categoryIcon: data.categoryIcon || '🔍',
    budget: data.budget || 'Open',
    budgetNum: data.budgetNum || 0,
    status: 'new',
    intentScore: Math.floor(50 + Math.random() * 30),
    groupCount: 0,
    offersCount: 0,
    expiresAt: Date.now() + 24 * 3600000,
    createdAt: Date.now(),
  };
  db.requests.unshift(req);
  saveDb();
  return req;
}

export function deleteRequest(id) {
  const db = getDb();
  const idx = db.requests.findIndex(r => r.id === id);
  if (idx === -1) return false;
  db.requests.splice(idx, 1);
  // Also remove related offers
  db.offers = db.offers.filter(o => o.requestId !== id);
  saveDb();
  return true;
}

export function updateRequest(id, patch) {
  const db = getDb();
  const req = db.requests.find(r => r.id === id);
  if (!req) return null;
  Object.assign(req, patch, { updatedAt: Date.now() });
  saveDb();
  return req;
}

// ─── Offers ──────────────────────────────────────────────────
export function getOffers(requestId) {
  const offers = getDb().offers;
  return requestId ? offers.filter(o => o.requestId === requestId) : offers;
}

export function getOfferById(id) {
  return getDb().offers.find(o => o.id === id) || null;
}

export function createOffer(data) {
  const db = getDb();
  const offer = {
    id: uuidv4(),
    requestId: data.requestId,
    company: data.company || 'Unknown Company',
    companyLogo: data.companyLogo || '🏢',
    companyRating: data.companyRating || 4.0,
    product: data.product || 'Product',
    price: Number(data.price) || 0,
    originalPrice: Number(data.originalPrice) || Number(data.price) || 0,
    discount: data.discount || Math.round(((data.originalPrice - data.price) / data.originalPrice) * 100) || 0,
    rating: Number(data.rating) || 4.0,
    reviews: Number(data.reviews) || 0,
    deliveryDays: Number(data.deliveryDays) || 3,
    badge: data.badge || 'New Offer',
    badgeType: data.badgeType || 'best-match',
    highlights: data.highlights || [],
    stockLeft: Number(data.stockLeft) || 10,
    createdAt: Date.now(),
  };
  db.offers.unshift(offer);
  // Update request offer count
  const req = db.requests.find(r => r.id === data.requestId);
  if (req) req.offersCount = (req.offersCount || 0) + 1;
  saveDb();
  return offer;
}

export function negotiateOffer(id, payload) {
  const db = getDb();
  const o = db.offers.find(x => x.id === id);
  if (!o) return null;
  if (payload.newPrice) o.price = payload.newPrice;
  o.negotiated = true;
  saveDb();
  return o;
}

// ─── Notifications ───────────────────────────────────────────
export function getNotifications() {
  return getDb().notifications.sort((a, b) => b.createdAt - a.createdAt);
}

export function markNotificationRead(id) {
  const db = getDb();
  const n = db.notifications.find(n => n.id === id);
  if (!n) return null;
  n.read = true;
  saveDb();
  return n;
}

export function markAllRead() {
  const db = getDb();
  db.notifications.forEach(n => n.read = true);
  saveDb();
}

export function createNotification(data) {
  const db = getDb();
  const n = {
    id: uuidv4(),
    type: data.type || 'info',
    icon: data.icon || '🔔',
    title: data.title || 'Notification',
    message: data.message || '',
    read: false,
    createdAt: Date.now(),
  };
  db.notifications.unshift(n);
  if (db.notifications.length > 50) db.notifications = db.notifications.slice(0, 50);
  saveDb();
  return n;
}

// ─── Groups ──────────────────────────────────────────────────
export function joinGroup(requestId, userId = 'anon') {
  const db = getDb();
  let group = db.groups.find(g => g.requestId === requestId);
  if (!group) {
    group = { id: uuidv4(), requestId, members: [], target: 30, discount: '10%', createdAt: Date.now() };
    db.groups.push(group);
  }
  if (!group.members.includes(userId)) group.members.push(userId);
  const req = db.requests.find(r => r.id === requestId);
  if (req) req.groupCount = group.members.length;
  saveDb();
  return { ...group, memberCount: group.members.length };
}

export function getGroup(requestId) {
  const db = getDb();
  const g = db.groups.find(g => g.requestId === requestId);
  return g ? { ...g, memberCount: g.members.length } : null;
}

// ─── Orders ─────────────────────────────────────────────────
export function getOrders() { return getDb().orders.sort((a, b) => b.createdAt - a.createdAt); }

export function getOrderById(id) { return getDb().orders.find(o => o.id === id) || null; }

export function createOrder(data) {
  const db = getDb();
  const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`;
  const order = {
    id: uuidv4(), orderId,
    offerId: data.offerId,
    requestId: data.requestId,
    company: data.company, product: data.product,
    price: Number(data.price),
    deliveryDays: Number(data.deliveryDays) || 3,
    // Delivery details
    name: data.name, phone: data.phone, address: data.address,
    pincode: data.pincode, city: data.city,
    // Payment
    paymentMethod: data.paymentMethod,
    paymentId: `PAY-${Date.now().toString(36).toUpperCase()}`,
    paymentStatus: 'success',
    status: 'confirmed',
    estimatedDelivery: new Date(Date.now() + (Number(data.deliveryDays) || 3) * 86400000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    createdAt: Date.now(),
  };
  db.orders.unshift(order);
  saveDb();
  return order;
}

// ─── Companies ───────────────────────────────────────────────
export function getCompanies() { return getDb().companies; }

// ─── Stats ───────────────────────────────────────────────────
export function getStats() {
  const db = getDb();
  const reqs = db.requests;
  const offers = db.offers;
  const allOffers = offers.length + reqs.reduce((s, r) => s + (r.offersCount || 0), 0);
  const totalGroupMembers = reqs.reduce((s, r) => s + (r.groupCount || 0), 0);
  const avgIntent = reqs.length
    ? Math.round(reqs.reduce((s, r) => s + r.intentScore, 0) / reqs.length)
    : 0;

  return {
    totalRequests: reqs.length,
    activeRequests: reqs.filter(r => r.status === 'active').length,
    totalOffers: allOffers,
    avgSavings: '₹3.2K',
    intentScore: avgIntent,
    groupMembers: totalGroupMembers,
    activeBuyers: 1240 + Math.floor(Math.random() * 20),
    timestamp: Date.now(),
  };
}

// ─── AI Insights (computed) ───────────────────────────────────
export function getInsights() {
  return [
    { id: '1', icon: '💡', color: 'blue', confidence: 84, type: 'saving',
      title: 'Smart Saving Alert',
      message: 'You can save ₹2,000 more on your smartphone if you wait 2 days — a flash sale is predicted.' },
    { id: '2', icon: '🔥', color: 'pink', confidence: 91, type: 'trending',
      title: 'Trending In Your Area',
      message: 'Gaming laptops are trending in Mumbai this week. 3x more offers available.' },
    { id: '3', icon: '👥', color: 'purple', confidence: 78, type: 'group',
      title: 'Group Buy Opportunity',
      message: '80% of users in your group chose Redmi Note 13 Pro. Join to unlock bulk discount.' },
    { id: '4', icon: '📉', color: 'green', confidence: 76, type: 'price-drop',
      title: 'Price Drop Predicted',
      message: 'Running shoes historically drop 15-20% in April sports season.' },
  ];
}

// ─── Profile ───────────────────────────────────────────────────
export function getProfile() {
  const db = getDb();
  if (!db.profile) {
    db.profile = {
      name: 'Hitesh Royal',
      avatar: '👤',
      location: 'Mumbai, Maharashtra',
      intentScore: 87,
      totalSaved: '₹12,400',
      memberSince: 'Jan 2024',
      tier: 'Gold Buyer',
      groups: 3,
      requests: 8,
    };
    saveDb();
  }
  return db.profile;
}

export function updateProfile(patch) {
  const db = getDb();
  if (!db.profile) {
    db.profile = { name: 'User' };
  }
  Object.assign(db.profile, patch);
  saveDb();
  return db.profile;
}

