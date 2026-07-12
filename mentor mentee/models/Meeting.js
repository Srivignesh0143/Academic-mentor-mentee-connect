const mongoose = require('mongoose');

const meetingSchema = new mongoose.Schema({
  mentor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  mentee: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  title: {
    type: String,
    required: [true, 'Meeting title is required'],
    trim: true
  },
  topic: {
    type: String,
    required: [true, 'Meeting topic is required'],
    trim: true
  },
  scheduledDate: {
    type: Date,
    required: [true, 'Meeting date is required']
  },
  duration: {
    type: Number,
    default: 60 // in minutes
  },
  location: {
    type: String,
    default: 'Online'
  },
  status: {
    type: String,
    enum: ['scheduled', 'completed', 'cancelled'],
    default: 'scheduled'
  },
  feedback: {
    type: String,
    trim: true
  },
  notes: {
    type: String,
    trim: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

meetingSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Meeting', meetingSchema);
