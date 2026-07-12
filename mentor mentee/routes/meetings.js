const express = require('express');
const router = express.Router();
const Meeting = require('../models/Meeting');
const Message = require('../models/Message');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { sendMail } = require('../utils/mailer');

function idStr(val) {
  if (!val) return null;
  if (val._id) return val._id.toString();
  try { return val.toString(); } catch (e) { return null; }
}


router.get('/', protect, async (req, res) => {
  try {
    const query = {
      $or: [{ mentor: req.user._id }, { mentee: req.user._id }]
    };

    const meetings = await Meeting.find(query)
      .populate('mentor', 'name email')
      .populate('mentee', 'name email')
      .sort('-scheduledDate');

    res.json({ success: true, count: meetings.length, data: meetings });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.get('/:id', protect, async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id)
      .populate('mentor', 'name email')
      .populate('mentee', 'name email');

    if (!meeting) {
      return res.status(404).json({ message: 'Meeting not found' });
    }

    const isMentor = meeting.mentor && meeting.mentor._id && meeting.mentor._id.toString() === req.user._id.toString();
    let isMentee = false;
    if (Array.isArray(meeting.mentee)) {
      isMentee = meeting.mentee.some(m => m && m._id && m._id.toString() === req.user._id.toString());
    } else if (meeting.mentee && meeting.mentee._id) {
      isMentee = meeting.mentee._id.toString() === req.user._id.toString();
    }

    if (!isMentor && !isMentee) {
      return res.status(403).json({ message: 'Not authorized to view this meeting' });
    }

    res.json({ success: true, data: meeting });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.post('/', protect, async (req, res) => {
  try {
    const { mentee, title, topic, scheduledDate, duration, location, notes } = req.body;

    let meetingData = {
      title,
      topic,
      scheduledDate,
      duration,
      location,
      notes
    };

    if (req.user.role === 'mentor') {
      meetingData.mentor = req.user._id;
      // Allow mentee to be a single value or an array
      if (Array.isArray(mentee)) meetingData.mentee = mentee;
      else if (typeof mentee === 'string' && mentee.trim() !== '') meetingData.mentee = [mentee];
      else meetingData.mentee = [];
    } 
    
    else if (req.user.role === 'mentee') {
      meetingData.mentee = [req.user._id];
      meetingData.mentor = req.body.mentor;
    }

    const meeting = await Meeting.create(meetingData);
    const populatedMeeting = await Meeting.findById(meeting._id)
      .populate('mentor', 'name email')
      .populate('mentee', 'name email');

    // Notify mentees by creating in-app messages and sending email
    try {
      const mentorUser = populatedMeeting.mentor;
      const meetingText = `Meeting scheduled: ${populatedMeeting.title} on ${new Date(populatedMeeting.scheduledDate).toLocaleString()}`;
      if (Array.isArray(populatedMeeting.mentee)) {
        for (const menteeUser of populatedMeeting.mentee) {
          try {
            await Message.create({ sender: mentorUser._id, receiver: menteeUser._id, content: meetingText });
          } catch (msgErr) {
            console.warn('Failed to create in-app message for', menteeUser._id, msgErr.message || msgErr);
          }

          // send email if email exists
          if (menteeUser.email) {
            try {
              await sendMail({
                to: menteeUser.email,
                subject: `New meeting scheduled: ${populatedMeeting.title}`,
                text: `${mentorUser.name} scheduled a meeting (${populatedMeeting.title}) on ${new Date(populatedMeeting.scheduledDate).toLocaleString()}.\n\nNotes: ${populatedMeeting.notes || 'None'}`
              });
            } catch (mailErr) {
              console.warn('Failed to send meeting email to', menteeUser.email, mailErr.message || mailErr);
            }
          }
        }
      }
    } catch (notifyErr) {
      console.warn('Error notifying mentees after meeting creation', notifyErr.message || notifyErr);
    }

    res.status(201).json({ success: true, data: populatedMeeting });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});


router.put('/:id', protect, async (req, res) => {
  try {
    let meeting = await Meeting.findById(req.params.id).populate('mentor', 'name email').populate('mentee', 'name email');

    if (!meeting) {
      return res.status(404).json({ message: 'Meeting not found' });
    }

    const mentorId = idStr(meeting.mentor);
    const isMentor = mentorId === req.user._id.toString();
    let isMentee = false;
    if (Array.isArray(meeting.mentee)) {
      isMentee = meeting.mentee.some(m => idStr(m) === req.user._id.toString());
    } else if (meeting.mentee) {
      isMentee = idStr(meeting.mentee) === req.user._id.toString();
    }

    if (!isMentor && !isMentee) {
      return res.status(403).json({ message: 'Not authorized to update this meeting' });
    }

    // Only mentors are allowed to cancel meetings
    if (req.body.status && req.body.status === 'cancelled') {
      if (req.user.role !== 'mentor') {
        return res.status(403).json({ message: 'Only mentors are allowed to cancel meetings' });
      }
      // ensure the mentor performing the cancellation is the meeting mentor
      const meetingMentorId = meeting.mentor && (meeting.mentor._id ? meeting.mentor._id.toString() : meeting.mentor.toString());
      if (meetingMentorId !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Only the meeting mentor can cancel this meeting' });
      }
    }

    // record previous status to detect state changes
    const prevStatus = meeting.status;

    meeting = await Meeting.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    })
    .populate('mentor', 'name email')
    .populate('mentee', 'name email');

    // If meeting was cancelled now, notify mentees and mentor
    try {
      if (prevStatus !== 'cancelled' && meeting.status === 'cancelled') {
        const mentorUser = meeting.mentor;
        const cancelText = `Meeting cancelled: ${meeting.title} which was scheduled on ${new Date(meeting.scheduledDate).toLocaleString()}`;
        if (Array.isArray(meeting.mentee)) {
          for (const menteeUser of meeting.mentee) {
            try {
              await Message.create({ sender: mentorUser._id, receiver: menteeUser._id, content: cancelText });
            } catch (msgErr) {
              console.warn('Failed to create cancellation message for', menteeUser._id, msgErr.message || msgErr);
            }

            if (menteeUser.email) {
              try {
                await sendMail({
                  to: menteeUser.email,
                  subject: `Meeting cancelled: ${meeting.title}`,
                  text: `${mentorUser.name} cancelled the meeting (${meeting.title}) that was scheduled on ${new Date(meeting.scheduledDate).toLocaleString()}\n\nNotes: ${meeting.notes || 'None'}`
                });
              } catch (mailErr) {
                console.warn('Failed to send cancellation email to', menteeUser.email, mailErr.message || mailErr);
              }
            }
          }
        }
        // Optionally notify the mentor as well via in-app message
        try {
          await Message.create({ sender: mentorUser._id, receiver: mentorUser._id, content: `You cancelled meeting: ${meeting.title}` });
        } catch (e) { /* ignore */ }
      }
    } catch (notifyErr) {
      console.warn('Error during meeting cancellation notifications', notifyErr.message || notifyErr);
    }

    res.json({ success: true, data: meeting });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.delete('/:id', protect, async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id);

    if (!meeting) {
      return res.status(404).json({ message: 'Meeting not found' });
    }


    const mentorIdDel = idStr(meeting.mentor);
    const isMentorDel = mentorIdDel === req.user._id.toString();
    let isMenteeDel = false;
    if (Array.isArray(meeting.mentee)) {
      isMenteeDel = meeting.mentee.some(m => idStr(m) === req.user._id.toString());
    } else if (meeting.mentee) {
      isMenteeDel = idStr(meeting.mentee) === req.user._id.toString();
    }

    if (!isMentorDel && !isMenteeDel) {
      return res.status(403).json({ message: 'Not authorized to delete this meeting' });
    }

    await meeting.deleteOne();

    res.json({ success: true, message: 'Meeting deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
