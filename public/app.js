document.addEventListener('DOMContentLoaded', function() {
    const API_URL = window.location.origin + '/api';
    const socket = io();

    let token = localStorage.getItem('token');
    let currentUser = null;
    let currentRoom = null;
    let rooms = [];
    let typingTimeout = null;

    // Initialize
    init();

    function init() {
        if (token) {
            checkAuth();
        } else {
            document.getElementById('authModal').classList.add('active');
        }

        setupEventListeners();
    }

    function setupEventListeners() {
        document.getElementById('authForm').addEventListener('submit', handleAuth);
        document.getElementById('closeAuthModal').addEventListener('click', () => {
            if (token) document.getElementById('authModal').classList.remove('active');
        });
        document.getElementById('authToggleBtn').addEventListener('click', toggleAuthMode);
        document.getElementById('logoutBtn').addEventListener('click', logout);
        document.getElementById('createGroupBtn').addEventListener('click', showGroupModal);
        document.getElementById('closeGroupModal').addEventListener('click', () => {
            document.getElementById('groupModal').classList.remove('active');
        });
        document.getElementById('groupForm').addEventListener('submit', createGroup);
        document.getElementById('sendBtn').addEventListener('click', sendMessage);
        document.getElementById('messageText').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendMessage();
            else handleTyping();
        });
        document.getElementById('searchRooms').addEventListener('input', filterRooms);

        // Socket events
        socket.on('newMessage', handleNewMessage);
        socket.on('userTyping', handleUserTyping);
        socket.on('userStopTyping', handleUserStopTyping);
        socket.on('userStatus', handleUserStatus);
    }

    // Auth Functions
    let isLoginMode = true;

    async function checkAuth() {
        try {
            const response = await fetch(`${API_URL}/auth/users`);
            const users = await response.json();
            // Simple check - in real app, verify token
            const userData = JSON.parse(localStorage.getItem('user'));
            if (userData) {
                currentUser = userData;
                showApp();
                loadRooms();
                socket.emit('userOnline', currentUser.id);
            } else {
                document.getElementById('authModal').classList.add('active');
            }
        } catch (error) {
            document.getElementById('authModal').classList.add('active');
        }
    }

    async function handleAuth(e) {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const username = document.getElementById('username').value;

        try {
            const endpoint = isLoginMode ? '/auth/login' : '/auth/register';
            const body = isLoginMode ? { email, password } : { username, email, password };
            const response = await fetch(`${API_URL}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            const data = await response.json();
            if (response.ok) {
                token = data.token;
                currentUser = data.user;
                localStorage.setItem('token', token);
                localStorage.setItem('user', JSON.stringify(data.user));
                showApp();
                loadRooms();
                socket.emit('userOnline', currentUser.id);
                document.getElementById('authModal').classList.remove('active');
            } else {
                alert(data.message);
            }
        } catch (error) {
            alert('Network error');
        }
    }

    function toggleAuthMode() {
        isLoginMode = !isLoginMode;
        document.getElementById('authModalTitle').textContent = isLoginMode ? 'Login' : 'Register';
        document.getElementById('authSubmitBtn').textContent = isLoginMode ? 'Login' : 'Register';
        document.getElementById('authToggleText').textContent = isLoginMode ? "Don't have an account?" : 'Already have an account?';
        document.getElementById('authToggleBtn').textContent = isLoginMode ? 'Register' : 'Login';
        document.getElementById('usernameGroup').style.display = isLoginMode ? 'none' : 'block';
    }

    function logout() {
        token = null;
        currentUser = null;
        currentRoom = null;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        document.getElementById('app').style.display = 'none';
        document.getElementById('authModal').classList.add('active');
    }

    function showApp() {
        document.getElementById('app').style.display = 'flex';
        document.getElementById('authModal').classList.remove('active');
        document.getElementById('userAvatar').src = currentUser.avatar;
        document.getElementById('userName').textContent = currentUser.username;
    }

    // Room Functions
    async function loadRooms() {
        try {
            const response = await fetch(`${API_URL}/chat/rooms`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            rooms = await response.json();
            renderRooms();
            loadUsers();
        } catch (error) {
            console.error('Failed to load rooms');
        }
    }

    function renderRooms() {
        const container = document.getElementById('roomsList');
        container.innerHTML = rooms.map(room => {
            const otherUser = room.members.find(m => m._id !== currentUser.id);
            const roomName = room.type === 'group' ? room.name : (otherUser?.username || 'Unknown');
            const roomAvatar = room.type === 'group' ? '' : otherUser?.avatar;
            const isOnline = room.type === 'private' && otherUser?.online;

            return `
                <div class="room-item ${currentRoom?._id === room._id ? 'active' : ''}" onclick="selectRoom('${room._id}')">
                    <div class="room-avatar">
                        ${roomAvatar 
                            ? `<img src="${roomAvatar}" alt="${roomName}">`
                            : `<div style="width: 50px; height: 50px; background: var(--primary-color); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white;"><i class="fas fa-users"></i></div>`
                        }
                        ${room.type === 'private' ? `<div class="status-dot ${isOnline ? '' : 'offline'}"></div>` : ''}
                    </div>
                    <div class="room-info">
                        <div class="room-name">${roomName}</div>
                        <div class="room-last-message">${room.lastMessage?.content || 'No messages yet'}</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    async function selectRoom(roomId) {
        currentRoom = rooms.find(r => r._id === roomId);
        if (!currentRoom) return;

        // Update UI
        document.querySelectorAll('.room-item').forEach(item => item.classList.remove('active'));
        event.currentTarget?.classList.add('active');

        const otherUser = currentRoom.members.find(m => m._id !== currentUser.id);
        const roomName = currentRoom.type === 'group' ? currentRoom.name : otherUser?.username;
        const roomAvatar = currentRoom.type === 'group' ? '' : otherUser?.avatar;

        document.getElementById('chatName').textContent = roomName;
        document.getElementById('chatAvatar').src = roomAvatar || '';
        document.getElementById('chatStatus').textContent = currentRoom.type === 'private' && otherUser?.online ? 'Online' : '';
        document.getElementById('messageInput').style.display = 'flex';

        // Join room
        socket.emit('joinRoom', roomId);

        // Load messages
        await loadMessages(roomId);
    }

    async function loadMessages(roomId) {
        try {
            const response = await fetch(`${API_URL}/chat/rooms/${roomId}/messages`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const messages = await response.json();
            renderMessages(messages);
        } catch (error) {
            console.error('Failed to load messages');
        }
    }

    function renderMessages(messages) {
        const container = document.getElementById('messagesContainer');
        container.innerHTML = messages.map(msg => {
            const isSent = msg.sender._id === currentUser.id;
            return `
                <div class="message ${isSent ? 'sent' : ''}">
                    <div class="message-avatar">
                        <img src="${msg.sender.avatar}" alt="${msg.sender.username}">
                    </div>
                    <div class="message-content">
                        <div class="message-text">${escapeHtml(msg.content)}</div>
                        <div class="message-time">${formatTime(msg.createdAt)}</div>
                    </div>
                </div>
            `;
        }).join('');
        container.scrollTop = container.scrollHeight;
    }

    // Message Functions
    function sendMessage() {
        const input = document.getElementById('messageText');
        const content = input.value.trim();
        if (!content || !currentRoom) return;

        socket.emit('sendMessage', {
            room: currentRoom._id,
            sender: currentUser.id,
            content
        });

        input.value = '';
        socket.emit('stopTyping', { room: currentRoom._id, userId: currentUser.id });
    }

    function handleNewMessage(message) {
        if (message.room === currentRoom?._id) {
            const container = document.getElementById('messagesContainer');
            const isSent = message.sender._id === currentUser.id;
            const msgHtml = `
                <div class="message ${isSent ? 'sent' : ''}">
                    <div class="message-avatar">
                        <img src="${message.sender.avatar}" alt="${message.sender.username}">
                    </div>
                    <div class="message-content">
                        <div class="message-text">${escapeHtml(message.content)}</div>
                        <div class="message-time">${formatTime(message.createdAt)}</div>
                    </div>
                </div>
            `;
            container.insertAdjacentHTML('beforeend', msgHtml);
            container.scrollTop = container.scrollHeight;
        }
    }

    function handleTyping() {
        if (!currentRoom) return;
        socket.emit('typing', {
            room: currentRoom._id,
            userId: currentUser.id,
            username: currentUser.username
        });

        clearTimeout(typingTimeout);
        typingTimeout = setTimeout(() => {
            socket.emit('stopTyping', { room: currentRoom._id, userId: currentUser.id });
        }, 2000);
    }

    function handleUserTyping(data) {
        if (data.userId !== currentUser.id) {
            const indicator = document.getElementById('typingIndicator');
            indicator.style.display = 'flex';
            indicator.innerHTML = `<span style="font-size: 0.85rem; color: var(--text-light);">${data.username} is typing...</span>`;
        }
    }

    function handleUserStopTyping(data) {
        if (data.userId !== currentUser.id) {
            document.getElementById('typingIndicator').style.display = 'none';
        }
    }

    function handleUserStatus(data) {
        // Update user status in UI
        loadRooms();
    }

    // User Functions
    async function loadUsers() {
        try {
            const response = await fetch(`${API_URL}/auth/users`);
            const users = await response.json();
            renderOnlineUsers(users);
            renderUsersCheckbox(users);
        } catch (error) {
            console.error('Failed to load users');
        }
    }

    function renderOnlineUsers(users) {
        const container = document.getElementById('onlineUsers');
        container.innerHTML = users.filter(u => u._id !== currentUser.id).map(user => `
            <div class="user-item" onclick="startPrivateChat('${user._id}')">
                <img src="${user.avatar}" alt="${user.username}">
                <div>
                    <div>${user.username}</div>
                    <div class="status-dot ${user.online ? '' : 'offline'}"></div>
                </div>
            </div>
        `).join('');
    }

    function renderUsersCheckbox(users) {
        const container = document.getElementById('usersList');
        container.innerHTML = users.filter(u => u._id !== currentUser.id).map(user => `
            <div class="checkbox-item">
                <input type="checkbox" value="${user._id}" id="user_${user._id}">
                <img src="${user.avatar}" alt="${user.username}">
                <label for="user_${user._id}">${user.username}</label>
            </div>
        `).join('');
    }

    async function startPrivateChat(userId) {
        try {
            const response = await fetch(`${API_URL}/chat/rooms/private`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ userId })
            });
            const room = await response.json();
            if (!rooms.find(r => r._id === room._id)) {
                rooms.unshift(room);
                renderRooms();
            }
            selectRoomById(room._id);
        } catch (error) {
            alert('Failed to start chat');
        }
    }

    function selectRoomById(roomId) {
        const roomItem = document.querySelector(`.room-item[onclick*="${roomId}"]`);
        if (roomItem) roomItem.click();
    }

    // Group Functions
    function showGroupModal() {
        loadUsers();
        document.getElementById('groupModal').classList.add('active');
    }

    async function createGroup(e) {
        e.preventDefault();
        const name = document.getElementById('groupName').value;
        const checkboxes = document.querySelectorAll('#usersList input:checked');
        const members = Array.from(checkboxes).map(cb => cb.value);

        try {
            const response = await fetch(`${API_URL}/chat/rooms/group`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ name, members })
            });
            const room = await response.json();
            rooms.unshift(room);
            renderRooms();
            document.getElementById('groupModal').classList.remove('active');
            document.getElementById('groupForm').reset();
        } catch (error) {
            alert('Failed to create group');
        }
    }

    // Helper Functions
    function filterRooms() {
        const search = document.getElementById('searchRooms').value.toLowerCase();
        document.querySelectorAll('.room-item').forEach(item => {
            const name = item.querySelector('.room-name').textContent.toLowerCase();
            item.style.display = name.includes(search) ? 'flex' : 'none';
        });
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function formatTime(dateString) {
        const date = new Date(dateString);
        return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }

    // Make functions globally available
    window.selectRoom = selectRoom;
    window.startPrivateChat = startPrivateChat;
});
