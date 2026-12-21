const Hospital = require("../models/Hospital");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const slugify = require("../utils/slugify");
const { validateHospitalInput } = require("../validators/hospitalValidator");

const overview = asyncHandler(async (req, res) => {
  const [hospitals, active, suspended, users] = await Promise.all([
    Hospital.countDocuments(),
    Hospital.countDocuments({ status: "active" }),
    Hospital.countDocuments({ status: "suspended" }),
    User.countDocuments({ role: { $ne: "superadmin" } }),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      hospitals,
      active,
      suspended,
      users,
    },
  });
});

const listHospitals = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const filter = {};

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { slug: { $regex: search, $options: "i" } },
    ];
  }

  const hospitals = await Hospital.find(filter)
    .sort({ createdAt: -1 })
    .limit(100);

  return res.status(200).json({
    success: true,
    data: hospitals,
  });
});

const createHospital = asyncHandler(async (req, res) => {
  validateHospitalInput(req.body);

  const {
    name,
    email,
    city,
    address,
    phone,
    adminFirstName,
    adminLastName,
    adminEmail,
    adminPassword,
    plan = "trial",
  } = req.body;

  // Generate a unique hospital slug
  const baseSlug = slugify(name);
  let slug = baseSlug;
  let suffix = 2;

  while (await Hospital.exists({ slug })) {
    slug = `${baseSlug}-${suffix}`;
    suffix++;
  }

  // Prepare subscription details
  const subscription = {
    plan,
    status: "active",
    startedAt: new Date(),
  };

  if (plan === "trial") {
    const trialDays = Number(process.env.TRIAL_DAYS || 14);

    const expiryDate = new Date();
    expiryDate.setTime(expiryDate.getTime() + trialDays * 24 * 60 * 60 * 1000);

    subscription.status = "trial";
    subscription.expiresAt = expiryDate;
  }

  const hospital = await Hospital.create({
    name,
    slug,
    email,
    city,
    address,
    phone,
    status: "active",
    subscription,
  });

  try {
    const hashedPassword = await User.hashPassword(adminPassword);

    const admin = await User.create({
      hospital: hospital._id,
      role: "admin",
      firstName: adminFirstName,
      lastName: adminLastName,
      email: adminEmail.toLowerCase(),
      password: hashedPassword,
    });

    return res.status(201).json({
      success: true,
      data: {
        hospital,
        admin: {
          id: admin._id,
          email: admin.email,
        },
      },
    });
  } catch (error) {
    // Remove the hospital if admin creation fails
    await Hospital.findByIdAndDelete(hospital._id);
    throw error;
  }
});

const updateHospitalStatus = asyncHandler(async (req, res) => {
  const { hospitalId } = req.params;
  const { status, suspensionReason } = req.body;

  if (!["active", "suspended"].includes(status)) {
    throw new AppError("Status must be active or suspended", 400);
  }

  const updateData = {
    status,
    suspensionReason: "",
  };

  if (status === "suspended") {
    updateData.suspensionReason =
      suspensionReason || "Suspended by platform administrator";
  }

  const hospital = await Hospital.findByIdAndUpdate(hospitalId, updateData, {
    new: true,
    runValidators: true,
  });

  if (!hospital) {
    throw new AppError("Hospital not found", 404);
  }

  if (status === "suspended" && global.io) {
    global.io.to(`hospital:${hospital._id}`).emit("workspace:suspended", {
      message: "This hospital workspace has been suspended",
    });
  }

  return res.status(200).json({
    success: true,
    data: hospital,
  });
});

const updateSubscription = asyncHandler(async (req, res) => {
  const { hospitalId } = req.params;
  const { plan, status, expiresAt } = req.body;

  const allowedPlans = ["trial", "basic", "professional", "enterprise"];

  const allowedStatuses = ["trial", "active", "expired", "cancelled"];

  const hospital = await Hospital.findById(hospitalId);

  if (!hospital) {
    throw new AppError("Hospital not found", 404);
  }

  if (plan && !allowedPlans.includes(plan)) {
    throw new AppError("Invalid plan", 400);
  }

  if (status && !allowedStatuses.includes(status)) {
    throw new AppError("Invalid subscription status", 400);
  }

  if (plan) {
    hospital.subscription.plan = plan;
  }

  if (status) {
    hospital.subscription.status = status;
  }

  if (expiresAt) {
    hospital.subscription.expiresAt = new Date(expiresAt);
  }

  await hospital.save();

  return res.status(200).json({
    success: true,
    data: hospital,
  });
});

module.exports = {
  overview,
  listHospitals,
  createHospital,
  updateHospitalStatus,
  updateSubscription,
};
