const User = require("../models/User");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");

const hospitalId = (req) => req.hospital._id;

const listPeople = asyncHandler(async (req, res, next) => {
  try {
    const { role, search } = req.query;

    if (!["doctor", "patient"].includes(role)) {
      throw new AppError("Choose doctors or patients", 400);
    }

    const filter = {
      hospital: hospitalId(req),
      role,
    };

    if (search) {
      filter.$or = [
        { firstName: { $regex: search, $options: "i" } },
        { lastName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const users = await User.find(filter)
      .select("-password")
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({
      success: true,
      data: users,
    });
  } catch (error) {
    next(error);
  }
});


const createPerson = asyncHandler(async (req, res, next) => {
  try {
    const { firstName, lastName, email, password, role, ...profile } =
      req.body || {};

    if (
      !["doctor", "patient"].includes(role) ||
      !firstName ||
      !email ||
      !password ||
      password.length < 10
    ) {
      throw new AppError(
        "Valid name, email, role and a 10-character temporary password are required",
        400,
      );
    }

    const existingUser = await User.findOne({
      hospital: hospitalId(req),
      email: email.toLowerCase(),
    });

    if (existingUser) {
      throw new AppError(
        "This email already has an account in this hospital",
        409,
      );
    }

    const userData = {
      hospital: hospitalId(req),
      role,
      firstName,
      lastName,
      email: email.toLowerCase(),
      password: await User.hashPassword(password),
    };

    if (role === "doctor") {
      userData.specialization = profile.specialization;
      userData.department = profile.department;
      userData.qualification = profile.qualification;
      userData.licenseNumber = profile.licenseNumber;
      userData.experience = profile.experience;
    }

    userData.phone = profile.phone;

    const user = await User.create(userData);

    res.status(201).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
});


const updatePersonStatus = asyncHandler(async (req, res, next) => {
  try {
    const { userId } = req.params;

    const user = await User.findOne({
      _id: userId,
      hospital: hospitalId(req),
      role: { $in: ["doctor", "patient"] },
    });

    if (!user) {
      throw new AppError("Person not found in this hospital", 404);
    }

    user.isActive = Boolean(req.body.isActive);

    await user.save();

    res.json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
});


const listDoctors = asyncHandler(async (req, res, next) => {
  try {
    const doctors = await User.find({
      hospital: hospitalId(req),
      role: "doctor",
      isActive: true,
    }).select(
      "firstName lastName specialization department qualification experience profileImage",
    );

    res.json({
      success: true,
      data: doctors,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = {
  listPeople,
  createPerson,
  updatePersonStatus,
  listDoctors,
};
