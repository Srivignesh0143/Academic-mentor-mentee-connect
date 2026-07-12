const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Mentee = require('../models/Mentee');
const { protect, authorize } = require('../middleware/auth');
router.get('/', protect, authorize('admin'), async (req, res) => {
  try {
    const mentors = await User.find({ role: 'mentor' }).select('-password');
    res.json({ success: true, count: mentors.length, data: mentors });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.get('/my-mentees', protect, authorize('mentor'), async (req, res) => {
  try {
    const mentees = await Mentee.find({ mentor: req.user._id })
      .populate('user', 'name email phone department')
      .sort('-createdAt');

    res.json({ success: true, count: mentees.length, data: mentees });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.get('/:id', protect, async (req, res) => {
  try {
    const mentor = await User.findById(req.params.id).select('-password');
    
    if (!mentor || mentor.role !== 'mentor') {
      return res.status(404).json({ message: 'Mentor not found' });
    }

    res.json({ success: true, data: mentor });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
