// server.js - Exercise Tracker for FreeCodeCamp
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const User = require('./models/User');
const Exercise = require('./models/Exercise');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({ optionsSuccessStatus: 200 }));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static('public'));

// Conectar a MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/exercise-tracker', {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => {
  console.log('✅ Connected to MongoDB');
}).catch(err => {
  console.log('❌ MongoDB connection error:', err.message);
  console.log('⚠️  Using in-memory storage instead');
});

// Almacenamiento en memoria (fallback si MongoDB no está disponible)
const memoryStorage = {
  users: new Map(),
  exercises: new Map(),
  nextUserId: 1,
  nextExerciseId: 1
};

// Helper functions para storage
const getStorageMode = () => {
  return mongoose.connection.readyState === 1 ? 'mongodb' : 'memory';
};

// Ruta principal
app.get('/', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

// ============ API ENDPOINTS ============

// 1. POST /api/users - Crear nuevo usuario (Tests 2-3)
app.post('/api/users', async (req, res) => {
  const { username } = req.body;
  
  if (!username || username.trim() === '') {
    return res.status(400).json({ error: 'Username is required' });
  }
  
  const trimmedUsername = username.trim();
  
  try {
    let user;
    
    if (getStorageMode() === 'mongodb') {
      // Verificar si usuario ya existe
      const existingUser = await User.findOne({ username: trimmedUsername });
      if (existingUser) {
        return res.json({
          username: existingUser.username,
          _id: existingUser._id
        });
      }
      
      // Crear nuevo usuario en MongoDB
      user = new User({ username: trimmedUsername });
      await user.save();
    } else {
      // Almacenamiento en memoria
      // Verificar si usuario ya existe
      for (let [id, existingUser] of memoryStorage.users) {
        if (existingUser.username === trimmedUsername) {
          return res.json({
            username: existingUser.username,
            _id: id
          });
        }
      }
      
      // Crear nuevo usuario en memoria
      const userId = memoryStorage.nextUserId++;
      user = {
        username: trimmedUsername,
        _id: userId.toString()
      };
      memoryStorage.users.set(userId.toString(), user);
    }
    
    // Responder con formato FreeCodeCamp
    res.json({
      username: user.username,
      _id: user._id
    });
    
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ error: 'Server error creating user' });
  }
});

// 2. GET /api/users - Obtener todos los usuarios (Tests 4-6)
app.get('/api/users', async (req, res) => {
  try {
    let users;
    
    if (getStorageMode() === 'mongodb') {
      users = await User.find({}).select('username _id');
    } else {
      // Obtener todos los usuarios de memoria
      users = Array.from(memoryStorage.users.values()).map(user => ({
        username: user.username,
        _id: user._id
      }));
    }
    
    res.json(users);
    
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Server error fetching users' });
  }
});

// 3. POST /api/users/:_id/exercises - Agregar ejercicio (Tests 7-8)
app.post('/api/users/:_id/exercises', async (req, res) => {
  const userId = req.params._id;
  const { description, duration, date } = req.body;
  
  // Validaciones
  if (!description || description.trim() === '') {
    return res.status(400).json({ error: 'Description is required' });
  }
  
  if (!duration || isNaN(duration) || Number(duration) <= 0) {
    return res.status(400).json({ error: 'Duration must be a positive number' });
  }
  
  // Parsear fecha (usar actual si no se proporciona)
  let exerciseDate;
  if (date) {
    exerciseDate = new Date(date);
    if (isNaN(exerciseDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format' });
    }
  } else {
    exerciseDate = new Date();
  }
  
  try {
    let user;
    let exercise;
    
    if (getStorageMode() === 'mongodb') {
      // Buscar usuario en MongoDB
      user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      // Crear ejercicio en MongoDB
      exercise = new Exercise({
        userId: user._id,
        description: description.trim(),
        duration: Number(duration),
        date: exerciseDate
      });
      await exercise.save();
      
    } else {
      // Almacenamiento en memoria
      user = memoryStorage.users.get(userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      // Crear ejercicio en memoria
      const exerciseId = memoryStorage.nextExerciseId++;
      exercise = {
        _id: exerciseId.toString(),
        userId: userId,
        description: description.trim(),
        duration: Number(duration),
        date: exerciseDate
      };
      memoryStorage.exercises.set(exerciseId.toString(), exercise);
    }
    
    // Responder con formato FreeCodeCamp
    res.json({
      _id: user._id,
      username: user.username,
      description: exercise.description,
      duration: exercise.duration,
      date: exercise.date.toDateString() // Formato específico: "Mon Jan 01 1990"
    });
    
  } catch (error) {
    console.error('Error adding exercise:', error);
    res.status(500).json({ error: 'Server error adding exercise' });
  }
});

// 4. GET /api/users/:_id/logs - Obtener log con filtros (Tests 9-16)
app.get('/api/users/:_id/logs', async (req, res) => {
  const userId = req.params._id;
  const { from, to, limit } = req.query;
  
  try {
    let user;
    let exercises = [];
    
    if (getStorageMode() === 'mongodb') {
      // Buscar usuario en MongoDB
      user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      // Construir query para ejercicios
      let query = { userId: user._id };
      
      // Aplicar filtro 'from' (fecha inicio)
      if (from) {
        const fromDate = new Date(from);
        if (!isNaN(fromDate.getTime())) {
          query.date = { ...query.date, $gte: fromDate };
        }
      }
      
      // Aplicar filtro 'to' (fecha fin)
      if (to) {
        const toDate = new Date(to);
        if (!isNaN(toDate.getTime())) {
          query.date = { ...query.date, $lte: toDate };
        }
      }
      
      // Obtener ejercicios
      let exerciseQuery = Exercise.find(query).sort({ date: 1 });
      
      // Aplicar límite
      if (limit && !isNaN(limit) && Number(limit) > 0) {
        exerciseQuery = exerciseQuery.limit(Number(limit));
      }
      
      exercises = await exerciseQuery;
      
    } else {
      // Almacenamiento en memoria
      user = memoryStorage.users.get(userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      // Obtener ejercicios del usuario
      exercises = Array.from(memoryStorage.exercises.values())
        .filter(ex => ex.userId === userId);
      
      // Aplicar filtro 'from'
      if (from) {
        const fromDate = new Date(from);
        if (!isNaN(fromDate.getTime())) {
          exercises = exercises.filter(ex => new Date(ex.date) >= fromDate);
        }
      }
      
      // Aplicar filtro 'to'
      if (to) {
        const toDate = new Date(to);
        if (!isNaN(toDate.getTime())) {
          exercises = exercises.filter(ex => new Date(ex.date) <= toDate);
        }
      }
      
      // Ordenar por fecha
      exercises.sort((a, b) => new Date(a.date) - new Date(b.date));
      
      // Aplicar límite
      if (limit && !isNaN(limit) && Number(limit) > 0) {
        exercises = exercises.slice(0, Number(limit));
      }
    }
    
    // Formatear ejercicios al estilo FreeCodeCamp
    const formattedExercises = exercises.map(ex => {
      const exerciseDate = ex.date instanceof Date ? ex.date : new Date(ex.date);
      return {
        description: ex.description,
        duration: ex.duration,
        date: exerciseDate.toDateString() // Formato requerido
      };
    });
    
    // Responder con formato FreeCodeCamp
    res.json({
      _id: user._id,
      username: user.username,
      count: formattedExercises.length,
      log: formattedExercises
    });
    
  } catch (error) {
    console.error('Error fetching logs:', error);
    res.status(500).json({ error: 'Server error fetching logs' });
  }
});

// Ruta de prueba/status
app.get('/api/status', (req, res) => {
  res.json({
    status: 'OK',
    storage: getStorageMode(),
    usersCount: getStorageMode() === 'mongodb' ? 'Check DB' : memoryStorage.users.size,
    exercisesCount: getStorageMode() === 'mongodb' ? 'Check DB' : memoryStorage.exercises.size
  });
});

// Iniciar servidor
const listener = app.listen(PORT, () => {
  console.log(`🚀 Exercise Tracker running on port ${listener.address().port}`);
  console.log(`🏠 Homepage: http://localhost:${PORT}/`);
  console.log(`📊 Storage mode: ${getStorageMode()}`);
  console.log('\n📋 API Endpoints:');
  console.log(`  POST   /api/users`);
  console.log(`  GET    /api/users`);
  console.log(`  POST   /api/users/:_id/exercises`);
  console.log(`  GET    /api/users/:_id/logs`);
});

module.exports = app;