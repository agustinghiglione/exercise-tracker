const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true
  }
}, {
  timestamps: true // Agrega createdAt y updatedAt automáticamente
});

// Virtual para obtener ejercicios del usuario
userSchema.virtual('exercises', {
  ref: 'Exercise',
  localField: '_id',
  foreignField: 'userId'
});

module.exports = mongoose.model('User', userSchema);