# Chat Application using Socket.io

A real-time chat application with private messaging, group chat, and online status features.

## Features

- Real-time messaging with Socket.io
- Private one-on-one chat
- Group chat creation
- Online/offline user status
- Typing indicators
- Chat history stored in MongoDB
- User authentication
- Responsive chat interface

## Technologies Used

### Frontend
- HTML5
- CSS3 (Flexbox)
- JavaScript (ES6+)
- Socket.io Client

### Backend
- Node.js
- Express.js
- Socket.io
- MongoDB with Mongoose
- JWT for authentication

## Prerequisites

- Node.js (v14 or higher)
- MongoDB

## Setup

1. Navigate to the project directory:
   ```bash
   cd 12-chat-application
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create `.env` file:
   ```
   PORT=3000
   MONGODB_URI=mongodb://localhost:27017/chat-app
   JWT_SECRET=your-secret-key
   ```
4. Start MongoDB and run the app:
   ```bash
   npm start
   ```
5. Open `http://localhost:3000` in multiple browser tabs to test

## Features in Detail

### Real-time Messaging
- Messages sent and received instantly
- No page refresh required
- Socket.io for WebSocket communication

### Private Chat
- One-on-one conversations
- Click on online users to start chatting
- Automatic room creation

### Group Chat
- Create groups with multiple users
- Group admin functionality
- Group name customization

### User Status
- Online/offline indicators
- Real-time status updates
- Last seen tracking

### Typing Indicators
- See when someone is typing
- Auto-clear after 2 seconds

## API Endpoints

### Auth
- `POST /api/auth/register` - Register
- `POST /api/auth/login` - Login
- `GET /api/auth/users` - Get all users

### Chat
- `GET /api/chat/rooms` - Get user's rooms
- `POST /api/chat/rooms/private` - Create/get private room
- `POST /api/chat/rooms/group` - Create group room
- `GET /api/chat/rooms/:id/messages` - Get room messages

## Socket Events

### Client to Server
- `userOnline` - User comes online
- `joinRoom` - Join a chat room
- `leaveRoom` - Leave a chat room
- `sendMessage` - Send a message
- `typing` - User is typing
- `stopTyping` - User stopped typing

### Server to Client
- `newMessage` - New message received
- `userTyping` - Someone is typing
- `userStopTyping` - Someone stopped typing
- `userStatus` - User online/offline status

## Deployment

Deploy to Heroku, Render, or Railway with MongoDB Atlas.
