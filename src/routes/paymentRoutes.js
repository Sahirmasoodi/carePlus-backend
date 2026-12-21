const express = require("express");
const {
  createPayment,
  verifyPayment,
} = require("../controllers/paymentController");
const { protect } = require("../middleware/authMiddleware");
const paymentRouter = express.Router();
paymentRouter.use(protect);

paymentRouter.post("/create", createPayment);
paymentRouter.post("/verify", verifyPayment);

module.exports = { paymentRouter };
