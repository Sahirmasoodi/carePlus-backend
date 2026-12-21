const express = require("express");
const router = express.Router();

const {
  overview,
  listHospitals,
  createHospital,
  updateHospitalStatus,
  updateSubscription,
} = require("../controllers/platformController");

const { protect, allowRoles } = require("../middleware/authMiddleware");

router.use(protect, allowRoles("superadmin"));

router.get("/overview", overview);

router.get("/hospitals", listHospitals);

router.post("/hospitals", createHospital);

router.patch("/hospitals/:hospitalId/status", updateHospitalStatus);

router.patch("/hospitals/:hospitalId/subscription", updateSubscription);

module.exports = router;
