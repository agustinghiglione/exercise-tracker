const mongoose = require('mongoose');

const exerciseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  duration: {
    type: Number,
    required: true,
    min: 1 // Duración mínima 1 minuto
  },
  date: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Formatear fecha al estilo FreeCodeCamp (Mon Jan 01 1990)
exerciseSchema.methods.toFCCFormat = function() {
  return {
    description: this.description,
    duration: this.duration,
    date: this.date.toDateString() // Formato requerido por FCC
  };
};

module.exports = mongoose.model('Exercise', exerciseSchema);