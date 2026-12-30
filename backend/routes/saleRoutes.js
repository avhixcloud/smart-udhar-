const express = require('express');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const UdharTransaction = require('../models/UdharTransaction');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// GET /api/sales - list all sales for this shop (most recent first)
router.get('/', async (req, res, next) => {
  try {
    const sales = await Sale.find({ shop: req.shopId })
      .populate('customer', 'name phone')
      .sort({ createdAt: -1 });
    res.json(sales);
  } catch (err) {
    next(err);
  }
});

// GET /api/sales/customer/:customerId - sale history for one customer
router.get('/customer/:customerId', async (req, res, next) => {
  try {
    const sales = await Sale.find({ shop: req.shopId, customer: req.params.customerId }).sort({ createdAt: -1 });
    res.json(sales);
  } catch (err) {
    next(err);
  }
});

// POST /api/sales
// body: { customerId, items: [{ productId, quantity }], amountPaidNow }
// This is the core workflow step: "Add Sale -> Paid or Udhar -> Inventory Updated"
router.post('/', async (req, res, next) => {
  const { customerId, items, amountPaidNow } = req.body;

  if (!customerId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'customerId and a non-empty items array are required' });
  }

  try {
    const customer = await Customer.findOne({ _id: customerId, shop: req.shopId });
    if (!customer) return res.status(404).json({ message: 'Customer not found' });

    // Aggregate quantities by productId so duplicate cart lines cannot oversell stock
    const qtyByProduct = new Map();
    for (const line of items) {
      if (!line.productId) {
        return res.status(400).json({ message: 'Each item must include a productId' });
      }
      const quantity = Number(line.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return res.status(400).json({ message: 'Each item must have a positive quantity' });
      }
      const id = String(line.productId);
      qtyByProduct.set(id, (qtyByProduct.get(id) || 0) + quantity);
    }

    // Validate stock and build sale line items
    const saleItems = [];
    let totalAmount = 0;

    for (const [productId, quantity] of qtyByProduct.entries()) {
      const product = await Product.findOne({ _id: productId, shop: req.shopId });
      if (!product) {
        return res.status(404).json({ message: `Product ${productId} not found` });
      }
      if (product.stockQuantity < quantity) {
        return res.status(400).json({ message: `Not enough stock for ${product.name}. Available: ${product.stockQuantity}` });
      }
      const lineTotal = round2(product.sellingPrice * quantity);
      totalAmount = round2(totalAmount + lineTotal);
      saleItems.push({
        product: product._id,
        name: product.name,
        quantity,
        unitPrice: product.sellingPrice,
        lineTotal,
      });
    }

    const rawPaid = amountPaidNow === undefined || amountPaidNow === '' ? 0 : Number(amountPaidNow);
    if (!Number.isFinite(rawPaid) || rawPaid < 0) {
      return res.status(400).json({ message: 'amountPaidNow must be a non-negative number' });
    }
    const paidNow = round2(Math.min(rawPaid, totalAmount));
    const udharAmount = round2(totalAmount - paidNow);
    const paymentStatus = udharAmount === 0 ? 'paid' : paidNow === 0 ? 'udhar' : 'partial';

    // Atomically decrement inventory for each product sold, rolling back on conflict
    const decremented = [];
    for (const item of saleItems) {
      const updated = await Product.findOneAndUpdate(
        { _id: item.product, shop: req.shopId, stockQuantity: { $gte: item.quantity } },
        { $inc: { stockQuantity: -item.quantity } },
        { new: true }
      );
      if (!updated) {
        for (const prev of decremented) {
          await Product.updateOne({ _id: prev.product }, { $inc: { stockQuantity: prev.quantity } });
        }
        return res.status(400).json({ message: `Not enough stock for ${item.name}. Please try again.` });
      }
      decremented.push(item);
    }

    // Create the sale record
    const sale = await Sale.create({
      shop: req.shopId,
      customer: customer._id,
      items: saleItems,
      totalAmount,
      amountPaidNow: paidNow,
      udharAmount,
      paymentStatus,
    });

    // If any part of the sale is unpaid, add it to the customer's udhar balance
    if (udharAmount > 0) {
      customer.outstandingBalance = round2(customer.outstandingBalance + udharAmount);
      await customer.save();

      await UdharTransaction.create({
        shop: req.shopId,
        customer: customer._id,
        type: 'sale',
        amount: udharAmount,
        relatedSale: sale._id,
        balanceAfter: customer.outstandingBalance,
        note: `Udhar from sale #${sale._id.toString().slice(-6)}`,
      });
    }

    res.status(201).json({ sale, customerBalance: customer.outstandingBalance });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
