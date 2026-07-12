const express = require('express');
const router = express.Router();
const Mentee = require('../models/Mentee');
const User = require('../models/User');
const { protect, authorize } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');


const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'marksheet') cb(null, path.join(__dirname, '..', 'uploads', 'marksheets'));
    else if (file.fieldname === 'attendance') cb(null, path.join(__dirname, '..', 'uploads', 'attendance'));
    else cb(null, path.join(__dirname, '..', 'uploads'));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const name = `${file.fieldname}-${req.params.id || Date.now()}-${Date.now()}${ext}`;
    cb(null, name);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 } 
});
const fs = require('fs');

router.get('/', protect, authorize('mentor', 'admin'), async (req, res) => {
  try {
    let query = {};
    if (req.user.role === 'mentor') {
      query.mentor = req.user._id;
    }

    const mentees = await Mentee.find(query)
      .populate('user', 'name email phone department')
      .populate('mentor', 'name email')
      .sort('-createdAt');

    res.json({ success: true, count: mentees.length, data: mentees });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.get('/my-profile', protect, authorize('mentee'), async (req, res) => {
  try {
    const mentee = await Mentee.findOne({ user: req.user._id })
      .populate('user', 'name email phone department')
      .populate('mentor', 'name email phone department');

    if (!mentee) {
      return res.status(404).json({ message: 'Mentee profile not found' });
    }

    res.json({ success: true, data: mentee });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.get('/:id', protect, async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id)
      .populate('user', 'name email phone department')
      .populate('mentor', 'name email');

    if (!mentee) {
      return res.status(404).json({ message: 'Mentee not found' });
    }

    res.json({ success: true, data: mentee });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.post('/', protect, authorize('admin'), async (req, res) => {
  try {
    const { userId, mentorId, studentId, gpa, attendance, major, academicYear, notes } = req.body;

    const mentee = await Mentee.create({
      user: userId,
      mentor: mentorId,
      studentId,
      gpa,
      attendance,
      major,
      academicYear,
      notes
    });

    const populatedMentee = await Mentee.findById(mentee._id)
      .populate('user', 'name email')
      .populate('mentor', 'name email');

    res.status(201).json({ success: true, data: populatedMentee });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.put('/:id', protect, async (req, res) => {
  try {
    let mentee = await Mentee.findById(req.params.id);

    if (!mentee) {
      return res.status(404).json({ message: 'Mentee not found' });
    }


    if (req.user.role === 'mentee' && mentee.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this profile' });
    }

    if (req.user.role === 'mentor' && mentee.mentor.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this mentee' });
    }

    mentee = await Mentee.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    }).populate('user', 'name email').populate('mentor', 'name email');

    res.json({ success: true, data: mentee });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.post('/:id/upload-marksheet', protect, upload.single('marksheet'), async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id);
    if (!mentee) return res.status(404).json({ message: 'Mentee not found' });

    if (req.user.role === 'mentee' && mentee.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to upload for this profile' });
    }
    if (req.body.gpa !== undefined) {
      const gpa = parseFloat(req.body.gpa);
      if (!isNaN(gpa)) mentee.gpa = gpa;
    }

    if (req.file) {

      mentee.marksheetImage = `/uploads/marksheets/${req.file.filename}`;
    }
    mentee.marksheetReviewed = false;

    await mentee.save();
        const populated = await Mentee.findById(mentee._id)
      .populate('user', 'name email phone department')
      .populate('mentor', 'name email phone department');

    res.json({ success: true, data: populated });
  } catch (error) {
    console.error('Upload marksheet error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: error.message });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.post('/:id/upload-attendance', protect, upload.single('attendance'), async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id);
    if (!mentee) return res.status(404).json({ message: 'Mentee not found' });

    if (req.user.role === 'mentee' && mentee.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to upload for this profile' });
    }

   
    let attendanceRaw = req.body.attendance !== undefined ? req.body.attendance : req.body.attendancePercent;
    if (Array.isArray(attendanceRaw)) {
      attendanceRaw = attendanceRaw.find(v => v !== undefined && v !== null && String(v).trim() !== '') || attendanceRaw[attendanceRaw.length - 1];
    }
    if (attendanceRaw !== undefined) {
      const attendance = parseFloat(attendanceRaw);
      if (!isNaN(attendance)) mentee.attendance = Math.min(100, Math.max(0, attendance));
    }

    if (req.file) {
      mentee.attendanceImage = `/uploads/attendance/${req.file.filename}`;
    }
    mentee.attendanceReviewed = false;

    await mentee.save();
    const populated = await Mentee.findById(mentee._id)
      .populate('user', 'name email phone department')
      .populate('mentor', 'name email phone department');

    res.json({ success: true, data: populated });
  } catch (error) {
    console.error('Upload attendance error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation error', error: error.message });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.delete('/:id/delete-marksheet', protect, async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id);
    if (!mentee) return res.status(404).json({ message: 'Mentee not found' });

  
    if (!(req.user.role === 'admin' || (req.user.role === 'mentee' && mentee.user.toString() === req.user._id.toString()))) {
      return res.status(403).json({ message: 'Not authorized to delete this file' });
    }

    if (mentee.marksheetImage) {
      const rel = mentee.marksheetImage.replace(/^\/+/, '');
      const fullPath = path.join(__dirname, '..', rel);
      fs.unlink(fullPath, (err) => {
        if (err) console.error('Failed to delete marksheet file:', fullPath, err.message);
      });
      mentee.marksheetImage = null;
      mentee.marksheetReviewed = false;
      await mentee.save();
    }

    const populated = await Mentee.findById(mentee._id)
      .populate('user', 'name email phone department')
      .populate('mentor', 'name email phone department');

    res.json({ success: true, data: populated });
  } catch (error) {
    console.error('Delete marksheet error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.delete('/:id/delete-attendance', protect, async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id);
    if (!mentee) return res.status(404).json({ message: 'Mentee not found' });

    if (!(req.user.role === 'admin' || (req.user.role === 'mentee' && mentee.user.toString() === req.user._id.toString()))) {
      return res.status(403).json({ message: 'Not authorized to delete this file' });
    }

    if (mentee.attendanceImage) {
      const rel = mentee.attendanceImage.replace(/^\/+/, '');
      const fullPath = path.join(__dirname, '..', rel);
      fs.unlink(fullPath, (err) => {
        if (err) console.error('Failed to delete attendance file:', fullPath, err.message);
      });
      mentee.attendanceImage = null;
      mentee.attendanceReviewed = false;
      await mentee.save();
    }

    const populated = await Mentee.findById(mentee._id)
      .populate('user', 'name email phone department')
      .populate('mentor', 'name email phone department');

    res.json({ success: true, data: populated });
  } catch (error) {
    console.error('Delete attendance error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id);

    if (!mentee) {
      return res.status(404).json({ message: 'Mentee not found' });
    }

    await mentee.deleteOne();

    res.json({ success: true, message: 'Mentee deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.post('/:id/goals', protect, async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id);

    if (!mentee) {
      return res.status(404).json({ message: 'Mentee not found' });
    }

    mentee.goals.push(req.body);
    await mentee.save();

    res.status(201).json({ success: true, data: mentee });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.put('/:id/goals/:goalId', protect, async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id);

    if (!mentee) {
      return res.status(404).json({ message: 'Mentee not found' });
    }

    const goal = mentee.goals.id(req.params.goalId);
    if (!goal) {
      return res.status(404).json({ message: 'Goal not found' });
    }

    Object.assign(goal, req.body);
    await mentee.save();

    res.json({ success: true, data: mentee });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;


router.put('/:id/review-marksheet', protect, authorize('mentor'), async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id);
    if (!mentee) return res.status(404).json({ message: 'Mentee not found' });

    if (!mentee.mentor || mentee.mentor.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to review this mentee' });
    }

    mentee.marksheetReviewed = true;
    await mentee.save();

    const populated = await Mentee.findById(mentee._id).populate('user', 'name email').populate('mentor', 'name email');
    res.json({ success: true, data: populated });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.put('/:id/review-attendance', protect, authorize('mentor'), async (req, res) => {
  try {
    const mentee = await Mentee.findById(req.params.id);
    if (!mentee) return res.status(404).json({ message: 'Mentee not found' });

    if (!mentee.mentor || mentee.mentor.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to review this mentee' });
    }

    mentee.attendanceReviewed = true;
    await mentee.save();

    const populated = await Mentee.findById(mentee._id).populate('user', 'name email').populate('mentor', 'name email');
    res.json({ success: true, data: populated });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});
