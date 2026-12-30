const express = require('express');
const Customer = require('../models/Customer');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

// GET /api/customers  - list all customers for this shop
router.get('/', async (req, res, next) => {
  try {
    const customers = await Customer.find({ shop: req.shopId }).sort({ createdAt: -1 });
    res.json(customers);
  } catch (err) {
    next(err);
  }
});

// GET /api/customers/:id
router.get('/:id', async (req, res, next) => {
  try {
    const customer = await Customer.findOne({ _id: req.params.id, shop: req.shopId });
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    res.json(customer);
  } catch (err) {
    next(err);
  }
});

// POST /api/customers
router.post('/', async (req, res, next) => {
  try {
    const { name, phone, address } = req.body;
    if (!name || !phone) return res.status(400).json({ message: 'name and phone are required' });
    const customer = await Customer.create({ shop: req.shopId, name, phone, address });
    res.status(201).json(customer);
  } catch (err) {
    next(err);
  }
});

// PUT /api/customers/:id
router.put('/:id', async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.name !== undefined) updates.name = String(req.body.name).trim();
    if (req.body.phone !== undefined) updates.phone = String(req.body.phone).trim();
    if (req.body.address !== undefined) updates.address = String(req.body.address).trim();
    if (updates.name === '' || updates.phone === '') {
      return res.status(400).json({ message: 'name and phone cannot be empty' });
    }
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, shop: req.shopId },
      updates,
      { new: true, runValidators: true }
    );
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    res.json(customer);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/customers/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const customer = await Customer.findOne({ _id: req.params.id, shop: req.shopId });
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    if (customer.outstandingBalance > 0) {
      return res.status(400).json({ message: 'Cannot delete a customer with an outstanding udhar balance' });
    }
    await customer.deleteOne();
    res.json({ message: 'Customer deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
