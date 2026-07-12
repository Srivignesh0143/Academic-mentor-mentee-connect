const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Mentee = require('../models/Mentee');
const Meeting = require('../models/Meeting');
const Message = require('../models/Message');
const { protect, authorize } = require('../middleware/auth');


router.get('/stats', protect, authorize('admin'), async (req, res) => {
  try {
    const totalMentors = await User.countDocuments({ role: 'mentor' });
    const totalMentees = await User.countDocuments({ role: 'mentee' });
    const totalMeetings = await Meeting.countDocuments();
    const totalMessages = await Message.countDocuments();
    const upcomingMeetings = await Meeting.countDocuments({ 
      scheduledDate: { $gte: new Date() },
      status: 'scheduled'
    });

    res.json({
      success: true,
      data: {
        totalMentors,
        totalMentees,
        totalMeetings,
        totalMessages,
        upcomingMeetings
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.get('/users', protect, authorize('admin'), async (req, res) => {
  try {
    const users = await User.find().select('-password').sort('-createdAt');
    res.json({ success: true, count: users.length, data: users });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.put('/users/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    }).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.delete('/users/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.role === 'mentee') {
      await Mentee.deleteOne({ user: user._id });
    }

    await user.deleteOne();

    res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.post('/assign-mentor', protect, authorize('admin'), async (req, res) => {
  try {
    const { menteeId, mentorId } = req.body;

    const mentee = await Mentee.findByIdAndUpdate(
      menteeId,
      { mentor: mentorId },
      { new: true }
    )
    .populate('user', 'name email')
    .populate('mentor', 'name email');

    if (!mentee) {
      return res.status(404).json({ message: 'Mentee not found' });
    }

    res.json({ success: true, data: mentee });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
