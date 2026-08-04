/**
 * Appointment booking routes.
 */
const express = require('express');
const router = express.Router();

// GET /api/appointments — get my appointments
router.get('/', async (req, res) => {
  // TODO: return appointments where farmer_id = user.id OR consultant_id = user.id
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/appointments — book an appointment (farmer only)
router.post('/', async (req, res) => {
  // TODO: validate consultant is verified
  // TODO: check no double-booking at the same time slot
  // TODO: create appointment with status = 'pending'
  // TODO: notify consultant
  res.status(501).json({ message: 'Not implemented yet' });
});

// PATCH /api/appointments/:id/status — confirm/complete/cancel
router.patch('/:id/status', async (req, res) => {
  // TODO: validate role permissions for each status transition
  // TODO: on 'completed' → unlock consultant_reviews for this appointment
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
