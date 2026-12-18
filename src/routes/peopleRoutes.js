const express = require("express");
const router = express.Router();

const { allowRoles, protect } = require("../middleware/authMiddleware");

const {
  listPeople,
  createPerson,
  updatePersonStatus,
  listDoctors,
} = require("../controllers/peopleController");
router.use(protect);

router.get("/people", allowRoles("admin"), listPeople);

router.post("/people", allowRoles("admin"), createPerson);

router.patch("/people/:userId/status", allowRoles("admin"), updatePersonStatus);

router.get("/doctors", allowRoles("patient", "admin"), listDoctors);

module.exports = router;
