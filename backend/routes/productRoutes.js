const express = require('express');
const Product = require('../models/Product');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

// GET /api/products
router.get('/', async (req, res, next) => {
  try {
    const products = await Product.find({ shop: req.shopId }).sort({ name: 1 });
    res.json(products);
  } catch (err) {
    next(err);
  }
});

// GET /api/products/low-stock
router.get('/low-stock', async (req, res, next) => {
  try {
    const products = await Product.find({ shop: req.shopId });
    const lowStock = products.filter((p) => p.stockQuantity <= p.lowStockThreshold);
    res.json(lowStock);
  } catch (err) {
    next(err);
  }
});

// POST /api/products
router.post('/', async (req, res, next) => {
  try {
    const { name, category, unit, costPrice, sellingPrice, stockQuantity, lowStockThreshold } = req.body;
    const price = Number(sellingPrice);
    const cost = costPrice === undefined || costPrice === '' ? 0 : Number(costPrice);
    const stock = stockQuantity === undefined || stockQuantity === '' ? 0 : Number(stockQuantity);
    const threshold = lowStockThreshold === undefined || lowStockThreshold === '' ? 5 : Number(lowStockThreshold);

    if (!name || sellingPrice === undefined || sellingPrice === '' || !Number.isFinite(price) || price < 0) {
      return res.status(400).json({ message: 'name and a valid non-negative sellingPrice are required' });
    }
    if (!Number.isFinite(cost) || cost < 0 || !Number.isFinite(stock) || stock < 0 || !Number.isFinite(threshold) || threshold < 0) {
      return res.status(400).json({ message: 'costPrice, stockQuantity, and lowStockThreshold must be non-negative numbers' });
    }

    const product = await Product.create({
      shop: req.shopId,
      name,
      category,
      unit,
      costPrice: cost,
      sellingPrice: price,
      stockQuantity: stock,
      lowStockThreshold: threshold,
    });
    res.status(201).json(product);
  } catch (err) {
    next(err);
  }
});

// PUT /api/products/:id
router.put('/:id', async (req, res, next) => {
  try {
    const allowed = ['name', 'category', 'unit', 'costPrice', 'sellingPrice', 'stockQuantity', 'lowStockThreshold'];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    for (const numKey of ['costPrice', 'sellingPrice', 'stockQuantity', 'lowStockThreshold']) {
      if (updates[numKey] !== undefined) {
        const val = Number(updates[numKey]);
        if (!Number.isFinite(val) || val < 0) {
          return res.status(400).json({ message: `${numKey} must be a non-negative number` });
        }
        updates[numKey] = val;
      }
    }
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, shop: req.shopId },
      updates,
      { new: true, runValidators: true }
    );
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json(product);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/products/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const product = await Product.findOneAndDelete({ _id: req.params.id, shop: req.shopId });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json({ message: 'Product deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
