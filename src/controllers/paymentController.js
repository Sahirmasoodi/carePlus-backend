const { razorpayInstance } = require("../config/razorpay");
const PaymentModel = require("../models/Payment");
const crypto = require("crypto");
const AppError = require("../utils/AppError");

async function razorpayWebhook(req, res, next) {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(req.body)
      .digest("hex");

    if (signature !== generatedSignature) {
      throw new AppError("Invalid webhook signature", 400);
    }
    const event = JSON.parse(req.body.toString());
    if (event.event == "payment.captured") {
      const razorpayPayment = event.payload.payment.entity;
      const payment = await PaymentModel.findOne({
        orderId: razorpayPayment.order_id,
      });
      if (!payment) {
        throw new AppError("Payment not found", 404);
      }
      if (
        razorpayPayment.order_id !== payment.orderId ||
        razorpayPayment.amount !== payment.amount ||
        razorpayPayment.currency !== payment.currency
      ) {
        throw new AppError("Payment details do not match", 400);
      }
      if (razorpayPayment.status !== "captured") {
        throw new AppError("Payment not successfull", 400);
      }
      //   payment.paymentId = razorpayPayment.id;
      //   payment.status = razorpayPayment.status;
      //   await payment.save();
      //
      // console.log("razopray webhook verified");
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

      if (!updatedPayment) {
        const existingPayment = await PaymentModel.findById(payment._id);
        if (
          existingPayment.status === "captured" &&
          existingPayment.paymentId === razorpayPayment.id
        ) {
          console.log("Payment already captured, no update needed");
        } else {
          throw new AppError("Unexpected payment state", 409);
        }
      } else {
        console.log("Payment processed successfully");
      }
    }

    res.status(200).json({
      success: true,
      data: {
        message: "Signature verified successfully",
      },
    });
  } catch (error) {
    next(error);
  }
}

async function verifyPayment(req, res, next) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      req.body;
    const user = req.user;
    const payment = await PaymentModel.findOne({
      orderId: razorpay_order_id,
      userId: user._id,
    });

    if (!payment) {
      throw new AppError("Payment not found", 404);
    }
    const body = payment.orderId + "|" + razorpay_payment_id;

    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");

    if (generatedSignature !== razorpay_signature) {
      throw new AppError("Invalid payment signature", 400);
    }
    const razorpayPayment =
      await razorpayInstance.payments.fetch(razorpay_payment_id);

    if (
      razorpayPayment.order_id !== payment.orderId ||
      razorpayPayment.amount !== payment.amount ||
      razorpayPayment.currency !== payment.currency
    ) {
      throw new AppError("Payment details do not match", 400);
    }

    if (
      razorpayPayment.status == "authorized" ||
      razorpayPayment.status == "created"
    ) {
      return res.status(202).json({
        success: false,
        message: "Payment is being processed",
        status: razorpayPayment.status,
      });
    }

    if (razorpayPayment.status !== "captured") {
      throw new AppError("Payment not successfull", 400);
    }
    // payment.paymentId = razorpayPayment.id;
    // payment.status = razorpayPayment.status;
    // await payment.save();
    // console.log("frontend verified verified");

    const updatedPayment = await PaymentModel.findOneAndUpdate(
      {
        _id: payment._id,
        status: { $in: ["created", "authorized"] },
      },
      {
        $set: {
          paymentId: razorpayPayment.id,
          status: razorpayPayment.status,
          capturedAt: new Date(),
        },
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!updatedPayment) {
      const existingPayment = await PaymentModel.findById(payment._id);
      if (
        existingPayment.status == "captured" &&
        existingPayment.paymentId == razorpayPayment.id
      ) {
        console.log("Payment already captured, no update needed");
      } else {
        throw new AppError("Unexpected payment state", 409);
      }
    } else {
      console.log("Payment processed successfully");
    }

    res.status(200).json({
      success: true,
      data: {
        message: "Payment verified successfully",
        paymentId: razorpayPayment.id,
        status: razorpayPayment.status,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function createPayment(req, res, next) {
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
    const payment = new PaymentModel({
      amount: order.amount,
      currency: order.currency,
      paymentId: null,
      status: "created",
      userId: user._id,
      orderId: order.id,
      notes: order.notes,
    });
    await payment.save();
    res.json({
      success: true,
      data: { ...payment.toJSON(), keyId: process.env.RAZORPAY_KEY_ID },
    });
  } catch (error) {
    next(error);
  }
}
module.exports = { createPayment, verifyPayment, razorpayWebhook };
