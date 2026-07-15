const express = require('express');
const Room = require('../models/Room');
const Message = require('../models/Message');
const jwt = require('jsonwebtoken');

const router = express.Router();

// Auth middleware
const auth = async (req, res, next) => {
    try {
        const token = req.header('Authorization')?.replace('Bearer ', '');
        if (!token) return res.status(401).json({ message: 'Auth required' });
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
        req.userId = decoded.userId;
        next();
    } catch (error) {
        res.status(401).json({ message: 'Invalid token' });
    }
};

// Get user's rooms
router.get('/rooms', auth, async (req, res) => {
    try {
        const rooms = await Room.find({ members: req.userId })
            .populate('members', 'username avatar online')
            .populate('lastMessage')
            .sort({ updatedAt: -1 });
        res.json(rooms);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// Create or get private room
router.post('/rooms/private', auth, async (req, res) => {
    try {
        const { userId } = req.body;
        
        // Check if room already exists
        let room = await Room.findOne({
            type: 'private',
            members: { $all: [req.userId, userId] }
        }).populate('members', 'username avatar online');

        if (!room) {
            room = new Room({
                name: 'private',
                type: 'private',
                members: [req.userId, userId]
            });
            await room.save();
            room = await Room.findById(room._id).populate('members', 'username avatar online');
        }

        res.json(room);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// Create group room
router.post('/rooms/group', auth, async (req, res) => {
    try {
        const { name, members } = req.body;
        const room = new Room({
            name,
            type: 'group',
            members: [...members, req.userId],
            admin: req.userId
        });
        await room.save();
        const populatedRoom = await Room.findById(room._id).populate('members', 'username avatar online');
        res.status(201).json(populatedRoom);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// Get room messages
router.get('/rooms/:roomId/messages', auth, async (req, res) => {
    try {
        const messages = await Message.find({ room: req.params.roomId })
            .populate('sender', 'username avatar')
            .sort({ createdAt: -1 })
            .limit(50);
        res.json(messages.reverse());
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
