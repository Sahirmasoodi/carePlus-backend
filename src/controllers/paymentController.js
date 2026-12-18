const { razorpayInstance } = require("../config/razorpay");

async function createPayment(req, res) {
  try {
    const user = req.user;

    const order = await razorpayInstance.orders.create({
      amount: 50000, // Amount is in currency subunits.
      currency: "INR",
      receipt: "order_rcptid_11",
      notes: {
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
      },
    });
    res.json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
}
module.exports = { createPayment };
