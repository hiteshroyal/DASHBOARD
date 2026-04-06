import express from 'express';
import { createServer } from 'http';
import { Server as SocketIO } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Offer from './models/Offer.js';

dotenv.config();
import {
  getAllRequests, getRequestById, createRequest, deleteRequest, updateRequest,
  getOffers, getOfferById, createOffer,
  getNotifications, markNotificationRead, markAllRead, createNotification,
  joinGroup, getGroup, getCompanies,
  getStats, getInsights,
  getOrders, getOrderById, createOrder,
  negotiateOffer,
  getProfile, updateProfile,
} from './db.js';

const app = express();
const httpServer = createServer(app);

// ─── Socket.IO ───────────────────────────────────────────────
const io = new SocketIO(httpServer, {
  cors: { origin: ['http://localhost:5173', 'http://127.0.0.1:5173'], methods: ['GET', 'POST'] }
});

// Attach io to app so routes can emit
app.set('io', io);

// ─── Middleware ───────────────────────────────────────────────
app.use(cors({ origin: ['http://localhost:5173', 'http://127.0.0.1:5173'] }));
app.use(express.json());

// Request logger
app.use((req, _res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
  next();
});

// ─── Requests ────────────────────────────────────────────────
app.get('/api/requests', (_req, res) => {
  res.json(getAllRequests());
});

app.get('/api/requests/:id', (req, res) => {
  const r = getRequestById(req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  res.json(r);
});

app.post('/api/requests', (req, res) => {
  const { title, description, category, categoryIcon, budget, budgetNum } = req.body;
  if (!title) return res.status(400).json({ error: 'title is required' });
  const newReq = createRequest({ title, description, category, categoryIcon, budget, budgetNum });

  // Create notification
  const notif = createNotification({
    type: 'new-request', icon: '📋',
    title: 'New Request Posted!',
    message: `Your request "${title}" is now live. AI is matching sellers…`,
  });

  // Broadcast to all clients
  io.emit('request:new', newReq);
  io.emit('notification:new', notif);
  io.emit('stats:update', getStats());

  res.status(201).json(newReq);
});

app.patch('/api/requests/:id', (req, res) => {
  const updated = updateRequest(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Not found' });
  io.emit('request:updated', updated);
  res.json(updated);
});

app.delete('/api/requests/:id', (req, res) => {
  const ok = deleteRequest(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Not found' });
  io.emit('request:deleted', { id: req.params.id });
  io.emit('stats:update', getStats());
  res.json({ success: true });
});

// ─── Offers ──────────────────────────────────────────────────
app.get('/api/offers', async (req, res) => {
  try {
    const { lat, lng, radius, category, sort } = req.query;
    
    // Default radius to 50km if not provided
    const maxDistanceParam = parseInt(radius) || 50000;
    
    let pipeline = [];
    
    // 1. $geoNear filter (must be the first stage if we are using it)
    if (lat && lng) {
      pipeline.push({
        $geoNear: {
          near: { type: 'Point', coordinates: [parseFloat(lng), parseFloat(lat)] },
          distanceField: 'calculatedDistanceKm',
          maxDistance: maxDistanceParam, // in meters
          spherical: true,
          distanceMultiplier: 0.001 // Convert meters to km
        }
      });
    }

    // 2. $match for category
    if (category) {
      pipeline.push({
        $match: { category }
      });
    }

    // 3. Optional fallback sort if no lat/lng, otherwise geoNear already sorts by distance
    if (!lat || !lng) {
      pipeline.push({ $sort: { createdAt: -1 } });
    }

    const offers = await Offer.aggregate(pipeline.length > 0 ? pipeline : [{ $match: {} }]);

    // Calculate dynamic dealScore
    const scoredOffers = offers.map(offer => {
      const distance = offer.calculatedDistanceKm || 0;
      // Heuristic score: lower price is better, shorter distance is better, newer is better
      // Normalizing: base 100, - (price/1000) - (distance * 2)
      let dealScore = 1000 - (offer.price * 0.01) - (distance * 5);
      
      return {
        ...offer,
        distanceKm: Number(distance.toFixed(1)),
        dealScore: Number(dealScore.toFixed(0)),
        isBestDeal: false // will calculate below
      };
    });

    // Tag the best deal
    if (scoredOffers.length > 0) {
      const best = scoredOffers.reduce((prev, curr) => (prev.dealScore > curr.dealScore) ? prev : curr);
      const bestIndex = scoredOffers.findIndex(o => o._id === best._id);
      if (bestIndex !== -1) scoredOffers[bestIndex].isBestDeal = true;
    }

    // Optional price sorting if requested
    if (sort === 'price-low') {
      scoredOffers.sort((a, b) => a.price - b.price);
    } else if (sort === 'price-high') {
      scoredOffers.sort((a, b) => b.price - a.price);
    } else {
      // Default: sort by dealScore
      scoredOffers.sort((a, b) => b.dealScore - a.dealScore);
    }

    res.json(scoredOffers);
  } catch (error) {
    console.error('Error fetching offers:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/offers/:id', async (req, res) => {
  try {
    const o = await Offer.findById(req.params.id);
    if (!o) return res.status(404).json({ error: 'Not found' });
    res.json(o);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/offers', async (req, res) => {
  const { productName, price, category, lat, lng, company } = req.body;
  if (!productName || !price || !category || lat === undefined || lng === undefined) {
    return res.status(400).json({ error: 'Missing required fields or location parameters' });
  }

  try {
    const offer = new Offer({
      ...req.body,
      location: {
        type: 'Point',
        coordinates: [parseFloat(lng), parseFloat(lat)]
      }
    });

    await offer.save();

    // Broadcast
    io.emit('offer:new', offer);
    io.emit('stats:update', getStats());

    res.status(201).json(offer);
  } catch (err) {
    console.error('Save offer error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/offers/:id/negotiate', (req, res) => {
  const o = negotiateOffer(req.params.id, req.body);
  if (!o) return res.status(404).json({ error: 'Not found' });
  io.emit('offer:updated', o);
  io.emit('stats:update', getStats());
  res.json(o);
});

// ─── Notifications ───────────────────────────────────────────
app.get('/api/notifications', (_req, res) => {
  res.json(getNotifications());
});

app.patch('/api/notifications/read-all', (_req, res) => {
  markAllRead();
  res.json({ success: true });
});

app.patch('/api/notifications/:id/read', (req, res) => {
  const n = markNotificationRead(req.params.id);
  if (!n) return res.status(404).json({ error: 'Not found' });
  io.emit('notification:read', { id: req.params.id });
  res.json(n);
});

// ─── Groups ──────────────────────────────────────────────────
app.post('/api/groups/:requestId/join', (req, res) => {
  const group = joinGroup(req.params.requestId, req.body.userId || `user-${Date.now()}`);
  const notif = createNotification({
    type: 'group', icon: '👥',
    title: 'Group Growing!',
    message: `${group.memberCount} users are now in this group. ${group.memberCount >= 20 ? '🎉 Bulk discount unlocked!' : `${30 - group.memberCount} more to unlock bulk discount.`}`,
  });
  io.emit('group:updated', group);
  io.emit('notification:new', notif);
  io.emit('request:updated', { id: req.params.requestId, groupCount: group.memberCount });
  res.json(group);
});

app.get('/api/groups/:requestId', (req, res) => {
  const g = getGroup(req.params.requestId);
  res.json(g || { requestId: req.params.requestId, memberCount: 0, target: 30 });
});

// ─── Orders ─────────────────────────────────────────────────
app.get('/api/orders', (_req, res) => {
  res.json(getOrders());
});

app.get('/api/orders/:id', (req, res) => {
  const o = getOrderById(req.params.id);
  if (!o) return res.status(404).json({ error: 'Not found' });
  res.json(o);
});

app.post('/api/orders', (req, res) => {
  const { offerId, requestId, company, product, price, deliveryDays,
    name, phone, address, pincode, city, paymentMethod } = req.body;

  if (!offerId || !product || !price || !paymentMethod) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  // Simulate a 2-second payment processing delay via async
  setTimeout(() => {
    const order = createOrder(req.body);

    const notif = createNotification({
      type: 'order-confirmed', icon: '🎉',
      title: 'Order Confirmed!',
      message: `Your order for ${product} from ${company} is confirmed. Order ID: ${order.orderId}`,
    });

    io.emit('order:placed', order);
    io.emit('notification:new', notif);
    io.emit('stats:update', getStats());

    res.status(201).json(order);
  }, 1500); // simulate payment processing
});

// ─── Companies ─────────────────────────────────────────────────
app.get('/api/companies', (_req, res) => {
  res.json(getCompanies());
});

// ─── Stats ───────────────────────────────────────────────────
app.get('/api/stats', (_req, res) => {
  res.json(getStats());
});

// ─── Insights ────────────────────────────────────────────────
app.get('/api/insights', (_req, res) => {
  res.json(getInsights());
});

// ─── Profile ──────────────────────────────────────────────────
app.get('/api/profile', (_req, res) => {
  res.json(getProfile());
});

app.patch('/api/profile', (req, res) => {
  const profile = updateProfile(req.body);
  io.emit('profile:updated', profile);
  res.json(profile);
});

// ─── Health ──────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now(), uptime: process.uptime() });
});

// ─── Socket.IO events ────────────────────────────────────────
io.on('connection', (socket) => {
  const clientId = socket.id.slice(0, 8);
  console.log(`[Socket] Client connected: ${clientId}`);

  // Send current state on connect
  socket.emit('init', {
    requests: getAllRequests(),
    notifications: getNotifications(),
    stats: getStats(),
    profile: getProfile(),
  });

  socket.on('disconnect', () => {
    console.log(`[Socket] Client disconnected: ${clientId}`);
  });

  // Client can trigger a test offer submission
  socket.on('offer:submit', (data) => {
    const offer = createOffer(data);
    const notif = createNotification({
      type: 'new-offer', icon: '🎯',
      title: 'New Offer Received!',
      message: `${offer.company} submitted: ${offer.product} at ₹${offer.price.toLocaleString('en-IN')}`,
    });
    io.emit('offer:new', offer);
    io.emit('notification:new', notif);
    io.emit('stats:update', getStats());
  });
});

// ─── Auto-simulate real-time activity ────────────────────────
const COMPANIES = [
  { name: 'TechNova',     logo: '🚀', rating: 4.7 },
  { name: 'DealZone',     logo: '💎', rating: 4.5 },
  { name: 'SmartBuy',     logo: '🛒', rating: 4.6 },
  { name: 'QuickDeals',   logo: '⚡', rating: 4.3 },
  { name: 'PrimePlus',    logo: '🌟', rating: 4.8 },
  { name: 'TrendyBazaar', logo: '🎀', rating: 4.4 },
  { name: 'HomeCrafters', logo: '🛋️', rating: 4.9 },
  { name: 'WanderLust',   logo: '🌍', rating: 4.7 },
];

const PRODUCTS = {
  'electronics': [
    { name: 'POCO X6 Pro 5G', basePrice: 18999 },
    { name: 'Sony WH-1000XM5', basePrice: 24999 },
    { name: 'Samsung 4K Smart TV', basePrice: 35999 },
  ],
  'gaming': [
    { name: 'HP Victus 15', basePrice: 55999 },
    { name: 'Acer Nitro 5', basePrice: 58499 },
    { name: 'PS5 DualSense Controller', basePrice: 5299 },
  ],
  'sports': [
    { name: 'Adidas Ultraboost 22', basePrice: 4599 },
    { name: 'Yonex Astrox 99 Badminton Racket', basePrice: 4299 },
    { name: 'Nivia Football Pro', basePrice: 899 },
  ],
  'fashion': [
    { name: 'Levi\'s 511 Slim Jeans', basePrice: 2199 },
    { name: 'Nike Dri-FIT Tech Top', basePrice: 1499 },
    { name: 'H&M Linen Blend Shirt', basePrice: 1299 },
  ],
  'home': [
    { name: 'Wakefit Orthopedic Mattress', basePrice: 11500 },
    { name: 'Philips Hue Smart Bulb', basePrice: 2499 },
    { name: 'IKEA Poang Chair', basePrice: 4999 },
  ],
  'travel': [
    { name: 'American Tourister Trolley', basePrice: 3499 },
    { name: 'Skybags 32L Backpack', basePrice: 1299 },
    { name: 'Wildcraft Trekking Tent', basePrice: 5999 },
  ],
  'services': [
    { name: 'Urban Company AC Service', basePrice: 999 },
    { name: 'Deep Home Cleaning', basePrice: 2499 },
    { name: 'Car Full Polish', basePrice: 1499 },
  ]
};

const CITIES = ['Mumbai', 'Delhi', 'Bengaluru', 'Pune', 'Hyderabad', 'Chennai'];
const ZONES = {
  'Mumbai': ['Bandra', 'Andheri', 'Powai', 'Colaba'],
  'Delhi': ['CP', 'Saket', 'Vasant Kunj', 'Dwarka'],
  'Bengaluru': ['Koramangala', 'Indiranagar', 'Whitefield', 'HSR Layout'],
  'Pune': ['Kharadi', 'Koregaon Park', 'Viman Nagar', 'Hinjewadi'],
  'Hyderabad': ['Hitech City', 'Banjara Hills', 'Jubilee Hills', 'Gachibowli'],
  'Chennai': ['T-Nagar', 'Adyar', 'Velachery', 'Anna Nagar'],
};

function simulateActivity() {
  const requests = getAllRequests();
  if (!requests.length) return;

  // Pick a random active request
  const activeRequests = requests.filter(r => r.status === 'active' || r.status === 'new');
  if (!activeRequests.length) return;

  const req = activeRequests[Math.floor(Math.random() * activeRequests.length)];
  const company = COMPANIES[Math.floor(Math.random() * COMPANIES.length)];
  const products = PRODUCTS[req.category] || PRODUCTS['electronics'];
  const product = products[Math.floor(Math.random() * products.length)];
  const discount = Math.floor(10 + Math.random() * 25);
  const originalPrice = product.basePrice + Math.floor(Math.random() * 3000);
  const price = Math.round(originalPrice * (1 - discount / 100));

  // Generate real-time live location tracking semantics
  const city = CITIES[Math.floor(Math.random() * CITIES.length)];
  const zone = ZONES[city][Math.floor(Math.random() * ZONES[city].length)];
  const distanceKm = (0.5 + Math.random() * 15).toFixed(1);

  const offer = createOffer({
    requestId: req.id,
    company: company.name, companyLogo: company.logo, companyRating: company.rating,
    product: product.name, price, originalPrice, discount,
    rating: parseFloat((3.8 + Math.random() * 1.2).toFixed(1)),
    reviews: Math.floor(500 + Math.random() * 5000),
    deliveryDays: Math.floor(1 + Math.random() * 4),
    // Attach location mapping payload
    location: `${zone}, ${city}`,
    distanceKm: parseFloat(distanceKm),
    badge: ['Best Match', 'Trending Offer', 'Best Price', 'Nearest'][Math.floor(Math.random() * 4)],
    badgeType: ['best-match', 'trending', 'best-price', 'local'][Math.floor(Math.random() * 4)],
    highlights: ['Fast Delivery', 'Official Warranty', `${discount}% Discount`, 'Local Seller'],
    stockLeft: Math.floor(3 + Math.random() * 25),
  });

  const notif = createNotification({
    type: 'new-offer', icon: '🎯',
    title: 'New Offer Received!',
    message: `${company.name} submitted: ${product.name} at ₹${price.toLocaleString('en-IN')} (${discount}% off) from ${zone}`,
  });

  io.emit('offer:new', offer);
  io.emit('notification:new', notif);
  io.emit('request:updated', { id: req.id, offersCount: req.offersCount });
  io.emit('stats:update', getStats());

  console.log(`[SIM] New offer: ${company.name} (${zone}) → ${product.name} ₹${price}`);
}

// Push live stats update every 30 seconds
setInterval(() => {
  io.emit('stats:update', getStats());
}, 30000);

// Simulate a new company offer every 45 seconds
setInterval(simulateActivity, 45000);

// ─── Start ───────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;

async function startServer() {
  if (process.env.MONGO_URI) {
    try {
      await mongoose.connect(process.env.MONGO_URI);
      console.log('🌱 Connected to MongoDB Atlas GeoJSON enabled');
    } catch (err) {
      console.error('MongoDB connection error:', err);
    }
  } else {
    console.warn('⚠️ MONGO_URI not found in .env. Skipping MongoDB connection.');
  }

  httpServer.listen(PORT, () => {
    console.log(`\n🚀 DemandAI Server running on http://localhost:${PORT}`);
    console.log(`📡 Socket.IO ready for real-time connections`);
  });
}

startServer();
