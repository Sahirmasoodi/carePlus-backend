const express = require("express");
const { createPayment } = require("../controllers/paymentController");
const { protect } = require("../middleware/authMiddleware");
const paymentRouter = express.Router();
paymentRouter.use(protect);

paymentRouter.post("/create", createPayment);

module.exports = { paymentRouter };
