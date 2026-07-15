const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
require('dotenv').config();

const authRoutes = require('./src/routes/auth');
const chatRoutes = require('./src/routes/chat');
const User = require('./src/models/User');
const Message = require('./src/models/Message');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/chat-app', {
    useNewUrlParser: true,
    useUnifiedTopology: true
})
.then(() => console.log('Connected to MongoDB'))
.catch(err => console.error('MongoDB connection error:', err));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);

// Socket.io
const users = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('userOnline', async (userId) => {
        users.set(userId, socket.id);
        await User.findByIdAndUpdate(userId, { online: true });
        io.emit('userStatus', { userId, online: true });
    });

    socket.on('joinRoom', (roomId) => {
        socket.join(roomId);
    });

    socket.on('leaveRoom', (roomId) => {
        socket.leave(roomId);
    });

    socket.on('sendMessage', async (data) => {
        try {
            const message = new Message({
                room: data.room,
                sender: data.sender,
                content: data.content,
                type: data.type || 'text'
            });
            await message.save();
            
            const populatedMessage = await Message.findById(message._id)
                .populate('sender', 'username avatar');
            
            io.to(data.room).emit('newMessage', populatedMessage);
        } catch (error) {
            console.error('Failed to send message');
        }
    });

    socket.on('typing', (data) => {
        socket.to(data.room).emit('userTyping', {
            userId: data.userId,
            username: data.username
        });
    });

    socket.on('stopTyping', (data) => {
        socket.to(data.room).emit('userStopTyping', {
            userId: data.userId
        });
    });

    socket.on('disconnect', async () => {
        for (const [userId, socketId] of users.entries()) {
            if (socketId === socket.id) {
                users.delete(userId);
                await User.findByIdAndUpdate(userId, { online: false });
                io.emit('userStatus', { userId, online: false });
                break;
            }
        }
        console.log('User disconnected:', socket.id);
    });
});

// Serve static files
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
