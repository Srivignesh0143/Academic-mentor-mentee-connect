const mongoose = require('mongoose');

const menteeSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  mentor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  studentId: {
    type: String,
    unique: true,
    required: true
  },
  gpa: {
    type: Number,
    min: 0,
    max: 4,
    default: 0
  },
  attendance: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  goals: [{
    title: String,
    description: String,
    status: {
      type: String,
      enum: ['pending', 'in-progress', 'completed'],
      default: 'pending'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  academicYear: {
    type: String
  },
  major: {
    type: String
  },
  notes: {
    type: String
  },
  marksheetImage: {
    type: String,
    default: null
  },
  attendanceImage: {
    type: String,
    default: null
  },
  marksheetReviewed: {
    type: Boolean,
    default: false
  },
  attendanceReviewed: {
    type: Boolean,
    default: false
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

menteeSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Mentee', menteeSchema);
