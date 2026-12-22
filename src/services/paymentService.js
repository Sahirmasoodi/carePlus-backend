const PaymentModel = require("../models/Payment");
const AppError = require("../utils/AppError");

async function processCapturedPayment(payment, razorpayPayment) {
  // validate payment details
  if (
    razorpayPayment.order_id !== payment.orderId ||
    razorpayPayment.amount !== payment.amout ||
    razorpayPayment.currency !== payment.currency
  ) {
    throw new AppError("Payment details do not match", 400);
  }

  //validate payment status
  if (razorpayPayment.status !== "captured") {
    throw new AppError("Payment not captured", 400);
  }

  //atomic condition
  const updatedPayment = await PaymentModel.findOneAndUpdate(
    {
      _id: payment._id,
      status: { $in: ["created", "authorized"] },
    },
    {
      $set: {
        paymentId: razorpayPayment.id,
        status: razorpayPayment.status,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  // Handle duplicate processing
  if (!updatedPayment) {
    const existingPayment = await PaymentModel.findOne({
      _id: payment._id,
    });

    if (
      existingPayment.status == "captured" &&
      existingPayment.paymentId == razorpayPayment.id
    ) {
      console.log("Payment already captured, no update needed");
      return existingPayment;
    } else {
      throw new AppError("Unexpected payment state", 409);
    }
  }
  console.log("Payment processed successfully");
  return updatedPayment;
}

function validatePaymentDetails(payment, razorpayPayment) {
  if (
    razorpayPayment.order_id !== payment.orderId ||
    razorpayPayment.amount !== payment.amount ||
    razorpayPayment.currency !== payment.currency
  ) {
    throw new AppError("Payment details do not match", 400);
  }
}

module.exports = { processCapturedPayment, validatePaymentDetails };
