const express = require('express');
const Sale = require('../models/Sale');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Payment = require('../models/Payment');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// GET /api/dashboard - summary numbers for the dashboard home screen
router.get('/', async (req, res, next) => {
  try {
    const shop = req.shopId;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [todaySales, allCustomers, allProducts, todayPayments] = await Promise.all([
      Sale.find({ shop, createdAt: { $gte: startOfToday } }),
      Customer.find({ shop }),
      Product.find({ shop }),
      Payment.find({ shop, createdAt: { $gte: startOfToday } }),
    ]);

    const todaySalesTotal = round2(todaySales.reduce((sum, s) => sum + s.totalAmount, 0));
    const todayCollectionTotal = round2(todayPayments.reduce((sum, p) => sum + p.amount, 0));
    const totalOutstandingUdhar = round2(allCustomers.reduce((sum, c) => sum + c.outstandingBalance, 0));
    const lowStockProducts = allProducts.filter((p) => p.stockQuantity <= p.lowStockThreshold);

    res.json({
      todaySalesTotal,
      todaySalesCount: todaySales.length,
      todayCollectionTotal,
      totalOutstandingUdhar,
      totalCustomers: allCustomers.length,
      totalProducts: allProducts.length,
      lowStockCount: lowStockProducts.length,
      lowStockProducts,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
