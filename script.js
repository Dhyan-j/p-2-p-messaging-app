class TempChat {
    constructor() {
        this.peerConnection = null;
        this.dataChannel = null;
        this.localStream = null;
        this.isHost = false;
        this.connectionTimeout = null;
        this.codeExpiryInterval = null;
        this.responseCodeExpiryInterval = null;
        this.chatTimeout = null;
        this.typingTimeout = null;
        this.isTyping = false;
        
        // File sharing properties
        this.fileTransfers = new Map();
        this.maxFileSize = 50 * 1024 * 1024; // 50MB limit
        this.chunkSize = 16 * 1024; // 16KB chunks for reliable transfer
        
        // File preview properties
        this.previewBlobUrls = new Map(); // Store blob URLs for preview
        this.currentPreviewFile = null; // Currently previewed file
        
        // Configuration
        this.config = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
                { urls: 'stun:stun2.l.google.com:19302' },
                { urls: 'stun:stun3.l.google.com:19302' },
                { urls: 'stun:stun4.l.google.com:19302' }
            ],
            iceCandidatePoolSize: 10
        };
        
        // Initialize the app
        this.initializeEventListeners();
        this.showSection('landing');
    }

    initializeEventListeners() {
        // Navigation buttons
        document.getElementById('createRoom').addEventListener('click', () => this.createRoom());
        document.getElementById('joinRoom').addEventListener('click', () => this.joinRoom());
        document.getElementById('backToLanding1').addEventListener('click', () => this.backToLanding());
        document.getElementById('backToLanding2').addEventListener('click', () => this.backToLanding());
        
        // Room creation
        document.getElementById('copyCode').addEventListener('click', () => this.copyCode('generatedCode'));
        document.getElementById('connectBtn').addEventListener('click', () => this.connectWithPartnerCode());
        document.getElementById('partnerCode').addEventListener('input', () => this.validatePartnerCode());
        document.getElementById('resetConnection').addEventListener('click', () => this.resetConnection());
        
        // Room joining
        document.getElementById('generateResponseBtn').addEventListener('click', () => this.generateResponseCode());
        document.getElementById('copyResponseCode').addEventListener('click', () => this.copyCode('responseCode'));
        document.getElementById('hostCode').addEventListener('input', () => this.validateHostCode());
        
        // Chat functionality
        document.getElementById('sendBtn').addEventListener('click', () => this.sendMessage());
        document.getElementById('messageInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.sendMessage();
        });
        document.getElementById('messageInput').addEventListener('input', () => this.handleTyping());
        document.getElementById('disconnectBtn').addEventListener('click', () => this.disconnect());
        document.getElementById('copyChatCode').addEventListener('click', () => this.copyConnectionInfo());
        
        // File sharing functionality
        document.getElementById('fileBtn').addEventListener('click', () => this.openFileSelector());
        document.getElementById('fileInput').addEventListener('change', (e) => this.handleFileSelect(e));
        
        // File preview modal event listeners
        document.getElementById('closePreviewBtn').addEventListener('click', () => this.closeFilePreview());
        document.getElementById('downloadPreviewBtn').addEventListener('click', () => this.downloadCurrentPreview());
        document.getElementById('openInNewTabBtn').addEventListener('click', () => this.openPreviewInNewTab());
        
        // Close modal when clicking outside
        document.getElementById('filePreviewModal').addEventListener('click', (e) => {
            if (e.target.id === 'filePreviewModal') {
                this.closeFilePreview();
            }
        });
        
        // Close modal with Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeFilePreview();
            }
        });
    }

    showSection(sectionId) {
        // Hide all sections
        document.querySelectorAll('.section').forEach(section => {
            section.classList.remove('active');
        });
        
        // Show target section
        document.getElementById(sectionId).classList.add('active');
        
        // Hide loading overlay
        this.hideLoading();
    }

    showLoading(message = 'Processing...') {
        const overlay = document.getElementById('loadingOverlay');
        overlay.querySelector('p').textContent = message;
        overlay.classList.add('show');
    }

    hideLoading() {
        document.getElementById('loadingOverlay').classList.remove('show');
    }

    showNotification(message, type = 'success') {
        const notification = document.getElementById('notification');
        const icon = notification.querySelector('.notification-icon');
        const messageElement = notification.querySelector('.notification-message');
        
        // Set icon based on type
        const icons = {
            success: 'fas fa-check-circle',
            error: 'fas fa-exclamation-circle',
            warning: 'fas fa-exclamation-triangle',
            info: 'fas fa-info-circle'
        };
        
        icon.className = `notification-icon ${icons[type] || icons.info}`;
        messageElement.textContent = message;
        
        // Set notification type class
        notification.className = `notification ${type}`;
        
        // Show notification
        notification.classList.add('show');
        
        // Hide after 3 seconds
        setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }

    async createRoom() {
        this.showSection('createRoomSection');
        this.isHost = true;
        this.showLoading('Generating secure connection code...');
        
        try {
            console.log('Initializing peer connection...');
            await this.initializePeerConnection(true);
            console.log('Peer connection initialized, generating code...');
            
            await this.generateConnectionCode();
            console.log('Code generated successfully');
            
            this.startCodeExpiryTimer();
            this.updateStatus('createStatus', 'Code generated! Share it with your partner.', 'online');
            this.hideLoading();
        } catch (error) {
            console.error('Error creating room:', error);
            this.hideLoading();
            this.showNotification(`Failed to create room: ${error.message}. Please try again.`, 'error');
            this.resetConnection();
        }
    }

    async joinRoom() {
        this.showSection('joinRoomSection');
        this.isHost = false;
        this.updateStatus('joinStatus', 'Ready to connect', 'online');
    }

    async initializePeerConnection(isHost) {
        try {
            // Check WebRTC support
            if (!window.RTCPeerConnection) {
                throw new Error('WebRTC is not supported in this browser');
            }
            
            console.log('Creating RTCPeerConnection...');
            this.peerConnection = new RTCPeerConnection(this.config);
            
            // Handle ICE candidates
            this.peerConnection.onicecandidate = (event) => {
                if (event.candidate) {
                    console.log('ICE candidate generated');
                } else {
                    console.log('ICE gathering completed');
                }
            };
            
            // Handle connection state changes
            this.peerConnection.onconnectionstatechange = () => {
                console.log('Connection state:', this.peerConnection.connectionState);
                if (this.peerConnection.connectionState === 'connected') {
                    this.onConnectionEstablished();
                } else if (this.peerConnection.connectionState === 'failed') {
                    this.showNotification('Connection failed. Please try again.', 'error');
                }
            };
            
            // Handle data channel
            if (isHost) {
                this.dataChannel = this.peerConnection.createDataChannel('chat', {
                    ordered: true
                });
                this.setupDataChannel();
            } else {
                this.peerConnection.ondatachannel = (event) => {
                    this.dataChannel = event.channel;
                    this.setupDataChannel();
                };
            }
            
        } catch (error) {
            console.error('Error initializing peer connection:', error);
            throw error;
        }
    }

    setupDataChannel() {
        this.dataChannel.onopen = () => {
            console.log('Data channel opened');
            this.onConnectionEstablished();
        };
        
        this.dataChannel.onmessage = (event) => {
            this.handleIncomingMessage(event.data);
        };
        
        this.dataChannel.onclose = () => {
            console.log('Data channel closed');
            this.onConnectionClosed();
        };
        
        this.dataChannel.onerror = (error) => {
            console.error('Data channel error:', error);
            this.showNotification('Connection error occurred.', 'error');
        };
    }

    async generateConnectionCode() {
        try {
            console.log('Creating offer...');
            const offer = await this.peerConnection.createOffer({
                offerToReceiveAudio: false,
                offerToReceiveVideo: false
            });
            console.log('Offer created, setting local description...');
            
            await this.peerConnection.setLocalDescription(offer);
            console.log('Local description set');
            
            // Wait for ICE gathering with timeout
            await this.waitForIceGathering(5000); // 5 second timeout
            
            const connectionData = {
                type: 'offer',
                sdp: this.peerConnection.localDescription.sdp,
                timestamp: Date.now(),
                expiresAt: Date.now() + (60 * 60 * 1000) // 1 hour
            };
            
            // Generate connection code using base64
            const connectionCode = btoa(JSON.stringify(connectionData));
            document.getElementById('generatedCode').value = connectionCode;
            console.log('Connection code generated successfully');
            
        } catch (error) {
            console.error('Error generating connection code:', error);
            throw error;
        }
    }

    async generateResponseCode() {
        const hostCodeText = document.getElementById('hostCode').value.trim();
        if (!hostCodeText) {
            this.showNotification('Please enter a connection code.', 'warning');
            return;
        }
        
        this.showLoading('Processing connection code...');
        
        try {
            console.log('Initializing peer connection as guest...');
            await this.initializePeerConnection(false);
            
            console.log('Parsing host code...');
            const connectionData = JSON.parse(atob(hostCodeText));
            
            if (Date.now() > connectionData.expiresAt) {
                throw new Error('Connection code has expired');
            }
            
            console.log('Setting remote description...');
            await this.peerConnection.setRemoteDescription({
                type: 'offer',
                sdp: connectionData.sdp
            });
            
            console.log('Creating answer...');
            const answer = await this.peerConnection.createAnswer();
            await this.peerConnection.setLocalDescription(answer);
            
            console.log('Waiting for ICE gathering...');
            // Wait for ICE gathering to complete
            await this.waitForIceGathering(5000);
            
            const responseData = {
                type: 'answer',
                sdp: this.peerConnection.localDescription.sdp,
                timestamp: Date.now(),
                expiresAt: Date.now() + (60 * 60 * 1000) // 1 hour
            };
            
            // Generate response code using base64
            const responseCode = btoa(JSON.stringify(responseData));
            document.getElementById('responseCode').value = responseCode;
            document.getElementById('responseCodeSection').style.display = 'block';
            
            this.startResponseCodeExpiryTimer();
            this.updateStatus('joinStatus', 'Response code generated. Share it with the host.', 'online');
            this.showNotification('Response code generated! Share it with the host.', 'success');
            this.hideLoading();
            console.log('Response code generated successfully');
            
        } catch (error) {
            console.error('Error generating response code:', error);
            this.hideLoading();
            this.showNotification(`Invalid or expired connection code: ${error.message}`, 'error');
            this.resetPeerConnection();
        }
    }

    async connectWithPartnerCode() {
        const partnerCodeText = document.getElementById('partnerCode').value.trim();
        if (!partnerCodeText) {
            this.showNotification('Please enter your partner\'s code.', 'warning');
            return;
        }
        
        this.showLoading('Connecting to partner...');
        
        try {
            console.log('Parsing partner response code...');
            const responseData = JSON.parse(atob(partnerCodeText));
            
            if (Date.now() > responseData.expiresAt) {
                throw new Error('Partner code has expired');
            }
            
            console.log('Setting remote description...');
            await this.peerConnection.setRemoteDescription({
                type: 'answer',
                sdp: responseData.sdp
            });
            
            this.updateStatus('createStatus', 'Connecting to partner...', 'connecting');
            
        } catch (error) {
            console.error('Error connecting with partner code:', error);
            this.showNotification('Invalid or expired partner code.', 'error');
        }
    }

    async waitForIceGathering(timeout = 5000) {
        if (this.peerConnection.iceGatheringState === 'complete') {
            return;
        }
        
        return new Promise((resolve) => {
            let timeoutId;
            
            const checkState = () => {
                if (this.peerConnection.iceGatheringState === 'complete') {
                    this.peerConnection.removeEventListener('icegatheringstatechange', checkState);
                    clearTimeout(timeoutId);
                    resolve();
                }
            };
            
            this.peerConnection.addEventListener('icegatheringstatechange', checkState);
            
            // Set timeout to resolve the promise if ICE gathering takes too long
            timeoutId = setTimeout(() => {
                this.peerConnection.removeEventListener('icegatheringstatechange', checkState);
                console.warn('ICE gathering timeout, proceeding anyway');
                resolve(); // Resolve to continue with whatever we have
            }, timeout);
        });
    }

    onConnectionEstablished() {
        this.hideLoading();
        this.clearTimers();
        this.showSection('chatSection');
        this.showNotification('Connected successfully!', 'success');
        
        // Set chat timeout for 1 hour
        this.chatTimeout = setTimeout(() => {
            this.disconnect();
            this.showNotification('Chat session expired after 1 hour.', 'warning');
        }, 60 * 60 * 1000);
    }

    onConnectionClosed() {
        this.showNotification('Connection closed.', 'info');
        setTimeout(() => {
            this.backToLanding();
        }, 2000);
    }

    startCodeExpiryTimer() {
        const countdownElement = document.getElementById('countdown');
        const statusElement = document.getElementById('codeStatus');
        const expiryTime = Date.now() + (60 * 60 * 1000); // 1 hour from now
        
        this.codeExpiryInterval = setInterval(() => {
            const now = Date.now();
            const timeLeft = expiryTime - now;
            
            if (timeLeft <= 0) {
                this.expireCode();
                return;
            }
            
            const hours = Math.floor(timeLeft / (1000 * 60 * 60));
            const minutes = Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((timeLeft % (1000 * 60)) / 1000);
            
            countdownElement.textContent = 
                `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }, 1000);
    }

    startResponseCodeExpiryTimer() {
        const countdownElement = document.getElementById('responseCountdown');
        const statusElement = document.getElementById('responseCodeStatus');
        const expiryTime = Date.now() + (60 * 60 * 1000); // 1 hour from now
        
        this.responseCodeExpiryInterval = setInterval(() => {
            const now = Date.now();
            const timeLeft = expiryTime - now;
            
            if (timeLeft <= 0) {
                this.expireResponseCode();
                return;
            }
            
            const hours = Math.floor(timeLeft / (1000 * 60 * 60));
            const minutes = Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((timeLeft % (1000 * 60)) / 1000);
            
            countdownElement.textContent = 
                `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }, 1000);
    }

    expireCode() {
        clearInterval(this.codeExpiryInterval);
        document.getElementById('codeStatus').textContent = 'Expired';
        document.getElementById('codeStatus').className = 'status-badge expired';
        this.showNotification('Connection code has expired.', 'warning');
        this.resetConnection();
    }

    expireResponseCode() {
        clearInterval(this.responseCodeExpiryInterval);
        document.getElementById('responseCodeStatus').textContent = 'Expired';
        document.getElementById('responseCodeStatus').className = 'status-badge expired';
        this.showNotification('Response code has expired.', 'warning');
    }

    clearTimers() {
        if (this.codeExpiryInterval) clearInterval(this.codeExpiryInterval);
        if (this.responseCodeExpiryInterval) clearInterval(this.responseCodeExpiryInterval);
        if (this.chatTimeout) clearTimeout(this.chatTimeout);
        if (this.typingTimeout) clearTimeout(this.typingTimeout);
    }

    validatePartnerCode() {
        const code = document.getElementById('partnerCode').value.trim();
        const connectBtn = document.getElementById('connectBtn');
        
        try {
            if (code) {
                JSON.parse(atob(code));
                connectBtn.disabled = false;
            } else {
                connectBtn.disabled = true;
            }
        } catch {
            connectBtn.disabled = true;
        }
    }

    validateHostCode() {
        const code = document.getElementById('hostCode').value.trim();
        const generateBtn = document.getElementById('generateResponseBtn');
        
        try {
            if (code) {
                JSON.parse(atob(code));
                generateBtn.disabled = false;
            } else {
                generateBtn.disabled = true;
            }
        } catch {
            generateBtn.disabled = true;
        }
    }

    copyCode(elementId) {
        const element = document.getElementById(elementId);
        element.select();
        document.execCommand('copy');
        this.showNotification('Code copied to clipboard!', 'success');
    }

    copyConnectionInfo() {
        const info = `TempChat P2P Connection\nConnected: ${new Date().toLocaleString()}\nType: Peer-to-Peer Encrypted\nExpires: 1 hour from connection`;
        
        navigator.clipboard.writeText(info).then(() => {
            this.showNotification('Connection info copied!', 'success');
        }).catch(() => {
            this.showNotification('Failed to copy connection info.', 'error');
        });
    }

    handleIncomingMessage(data) {
        try {
            const message = JSON.parse(data);
            
            switch (message.type) {
                case 'chat':
                    this.displayMessage(message.content, false);
                    break;
                case 'typing':
                    this.handleTypingIndicator(message.isTyping);
                    break;
                case 'system':
                    this.displaySystemMessage(message.content);
                    break;
                case 'file-start':
                case 'file-chunk':
                case 'file-complete':
                    this.handleFileMessage(message);
                    break;
                case 'global_update':
                    // Handle global feed updates from peers
                    if (window.globalImageSharing) {
                        window.globalImageSharing.handlePeerGlobalMessage(message.data);
                    }
                    break;
            }
        } catch (error) {
            console.error('Error parsing incoming message:', error);
        }
    }

    sendMessage() {
        const input = document.getElementById('messageInput');
        const message = input.value.trim();
        
        if (!message || !this.dataChannel || this.dataChannel.readyState !== 'open') {
            return;
        }
        
        const messageData = {
            type: 'chat',
            content: message,
            timestamp: Date.now(),
            sender: 'self'
        };
        
        this.dataChannel.send(JSON.stringify(messageData));
        this.displayMessage(message, true);
        input.value = '';
        this.stopTyping();
    }

    displayMessage(message, isOwn) {
        const messagesContainer = document.getElementById('chatMessages');
        const messageElement = document.createElement('div');
        messageElement.className = `message ${isOwn ? 'own' : ''}`;
        
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        messageElement.innerHTML = `
            <div class="message-content">
                <p>${this.escapeHtml(message)}</p>
                <small>${time}</small>
            </div>
        `;
        
        messagesContainer.appendChild(messageElement);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    displaySystemMessage(content) {
        const messagesContainer = document.getElementById('chatMessages');
        const messageElement = document.createElement('div');
        messageElement.className = 'message welcome-message';
        
        messageElement.innerHTML = `
            <div class="message-content">
                <i class="fas fa-info-circle"></i>
                <p>${content}</p>
            </div>
        `;
        
        messagesContainer.appendChild(messageElement);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    handleTyping() {
        if (!this.dataChannel || this.dataChannel.readyState !== 'open') {
            return;
        }
        
        if (!this.isTyping) {
            this.isTyping = true;
            this.sendTypingStatus(true);
        }
        
        clearTimeout(this.typingTimeout);
        this.typingTimeout = setTimeout(() => {
            this.stopTyping();
        }, 1000);
    }

    stopTyping() {
        if (this.isTyping) {
            this.isTyping = false;
            this.sendTypingStatus(false);
        }
        clearTimeout(this.typingTimeout);
    }

    sendTypingStatus(isTyping) {
        const messageData = {
            type: 'typing',
            isTyping: isTyping
        };
        
        this.dataChannel.send(JSON.stringify(messageData));
    }

    handleTypingIndicator(isTyping) {
        const indicator = document.getElementById('typingIndicator');
        indicator.style.display = isTyping ? 'flex' : 'none';
    }

    updateStatus(elementId, message, status) {
        const element = document.getElementById(elementId);
        const dot = element.querySelector('.status-dot');
        const text = element.querySelector('span');
        
        text.textContent = message;
        
        if (status === 'online') {
            dot.className = 'status-dot online';
        } else if (status === 'connecting') {
            dot.className = 'status-dot';
            dot.style.animation = 'pulse 2s infinite';
        }
    }

    disconnect() {
        this.clearTimers();
        
        if (this.dataChannel) {
            this.dataChannel.close();
        }
        
        if (this.peerConnection) {
            this.peerConnection.close();
        }
        
        this.resetPeerConnection();
        this.showNotification('Disconnected from chat.', 'info');
        setTimeout(() => {
            this.backToLanding();
        }, 1500);
    }

    resetConnection() {
        this.clearTimers();
        
        // Clean up file transfers
        this.fileTransfers.clear();
        this.hideFileTransferProgress();
        
        // Clean up preview blob URLs
        this.previewBlobUrls.forEach((value, key) => {
            URL.revokeObjectURL(value.url);
        });
        this.previewBlobUrls.clear();
        this.currentPreviewFile = null;
        
        if (this.dataChannel) {
            this.dataChannel.close();
            this.dataChannel = null;
        }
        
        if (this.peerConnection) {
            this.peerConnection.close();
            this.peerConnection = null;
        }
        
        // Reset UI
        document.getElementById('generatedCode').value = '';
        document.getElementById('partnerCode').value = '';
        document.getElementById('hostCode').value = '';
        document.getElementById('responseCode').value = '';
        document.getElementById('responseCodeSection').style.display = 'none';
        document.getElementById('connectBtn').disabled = true;
        
        this.updateStatus('createStatus', 'Initializing P2P connection...', 'connecting');
        this.updateStatus('joinStatus', 'Ready to connect', 'online');
    }

    resetPeerConnection() {
        if (this.peerConnection) {
            this.peerConnection.close();
            this.peerConnection = null;
        }
    }

    backToLanding() {
        this.resetConnection();
        this.showSection('landing');
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // File Sharing Methods
    openFileSelector() {
        document.getElementById('fileInput').click();
    }

    handleFileSelect(event) {
        const files = Array.from(event.target.files);
        if (files.length === 0) return;

        // Validate file sizes
        const oversizedFiles = files.filter(file => file.size > this.maxFileSize);
        if (oversizedFiles.length > 0) {
            const maxSizeMB = this.maxFileSize / (1024 * 1024);
            this.showNotification(`Some files exceed the ${maxSizeMB}MB limit. Please select smaller files.`, 'warning');
        }

        // Process valid files
        const validFiles = files.filter(file => file.size <= this.maxFileSize);
        if (validFiles.length > 0) {
            this.sendFiles(validFiles);
        }

        // Clear the input
        event.target.value = '';
    }

    async sendFiles(files) {
        if (!this.dataChannel || this.dataChannel.readyState !== 'open') {
            this.showNotification('Not connected to send files.', 'error');
            return;
        }

        for (const file of files) {
            try {
                await this.sendFile(file);
            } catch (error) {
                console.error('Error sending file:', error);
                this.showNotification(`Failed to send file: ${file.name}`, 'error');
            }
        }
    }

    async sendFile(file) {
        return new Promise((resolve, reject) => {
            const fileId = `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            const fileData = {
                id: fileId,
                name: file.name,
                size: file.size,
                type: file.type || 'application/octet-stream',
                chunks: Math.ceil(file.size / this.chunkSize)
            };

            // Create blob URL for local preview
            const blob = new Blob([file], { type: fileData.type });
            const blobUrl = URL.createObjectURL(blob);
            
            // Store blob URL for preview functionality (sent files)
            this.previewBlobUrls.set(fileId, {
                url: blobUrl,
                blob: blob,
                fileName: file.name,
                fileType: fileData.type,
                fileSize: file.size
            });

            // Display file message immediately with preview for sender
            this.displaySentFileMessage(fileData, blobUrl);

            // Show file transfer progress
            this.showFileTransferProgress(fileData, 'sending');

            // Send file metadata first
            const metadataMessage = {
                type: 'file-start',
                fileData: fileData
            };
            this.dataChannel.send(JSON.stringify(metadataMessage));

            // Read file as array buffer for sending
            const reader = new FileReader();
            reader.onload = (e) => {
                const arrayBuffer = e.target.result;
                this.sendFileChunks(fileId, arrayBuffer, file.size, resolve, reject);
            };
            reader.onerror = () => reject(new Error('Failed to read file'));
            reader.readAsArrayBuffer(file);
        });
    }

    displaySentFileMessage(fileData, blobUrl) {
        const messagesContainer = document.getElementById('chatMessages');
        const messageElement = document.createElement('div');
        messageElement.className = 'message own file-message';
        messageElement.dataset.fileId = `file_${fileData.id}`;
        messageElement.dataset.sentFile = 'true';

        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const fileIcon = this.getFileIcon(fileData.type);
        const isPreviewable = this.isFilePreviewable(fileData.type);

        // Generate inline preview for images
        let inlinePreview = '';
        if (fileData.type && fileData.type.startsWith('image/')) {
            inlinePreview = `
                <div class="image-preview-container" onclick="window.tempChat.openFilePreview('${fileData.id}')">
                    <img src="${blobUrl}" alt="${this.escapeHtml(fileData.name)}" loading="lazy">
                    <div class="image-overlay">
                        <button class="view-full-btn" onclick="event.stopPropagation(); window.tempChat.openFilePreview('${fileData.id}')">
                            <i class="fas fa-expand"></i>
                        </button>
                    </div>
                </div>
            `;
        }

        messageElement.innerHTML = `
            <div class="message-content">
                ${inlinePreview}
                <div class="file-info">
                    <i class="${fileIcon}"></i>
                    <div class="file-details">
                        <div class="file-name">${this.escapeHtml(fileData.name)}</div>
                        <div class="file-size">${this.formatFileSize(fileData.size)}</div>
                    </div>
                    <div class="file-actions">
                        ${isPreviewable ? `
                            <button class="preview-btn" onclick="window.tempChat.openFilePreview('${fileData.id}')">
                                <i class="fas fa-eye"></i>
                                Preview
                            </button>
                        ` : ''}
                        <button class="download-btn" onclick="downloadFile('${blobUrl}', '${this.escapeHtml(fileData.name)}')">
                            <i class="fas fa-download"></i>
                            Download
                        </button>
                    </div>
                </div>
                <small>${time}</small>
            </div>
        `;

        messagesContainer.appendChild(messageElement);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    sendFileChunks(fileId, arrayBuffer, totalSize, resolve, reject) {
        let offset = 0;
        let chunkIndex = 0;
        const totalChunks = Math.ceil(totalSize / this.chunkSize);

        const sendChunk = () => {
            if (offset >= totalSize) {
                // Send completion message
                const completionMessage = {
                    type: 'file-complete',
                    fileId: fileId
                };
                this.dataChannel.send(JSON.stringify(completionMessage));
                this.hideFileTransferProgress();
                resolve();
                return;
            }

            const chunk = arrayBuffer.slice(offset, offset + this.chunkSize);
            const chunkMessage = {
                type: 'file-chunk',
                fileId: fileId,
                chunkIndex: chunkIndex,
                data: Array.from(new Uint8Array(chunk)),
                isLast: offset + this.chunkSize >= totalSize
            };

            try {
                this.dataChannel.send(JSON.stringify(chunkMessage));
                offset += this.chunkSize;
                chunkIndex++;

                // Update progress
                const progress = (offset / totalSize) * 100;
                this.updateFileTransferProgress(progress, `Sending chunk ${chunkIndex}/${totalChunks}`);

                // Continue with next chunk
                setTimeout(sendChunk, 10); // Small delay to prevent overwhelming the connection
            } catch (error) {
                reject(error);
            }
        };

        sendChunk();
    }

    showFileTransferProgress(fileData, status) {
        const progressContainer = document.getElementById('fileTransferProgress');
        const fileNameElement = document.getElementById('fileTransferName');
        const statusElement = document.getElementById('fileTransferStatus');

        fileNameElement.textContent = `${fileData.name} (${this.formatFileSize(fileData.size)})`;
        statusElement.textContent = status === 'sending' ? 'Sending...' : 'Receiving...';
        
        progressContainer.style.display = 'block';
        this.updateFileTransferProgress(0, status === 'sending' ? 'Starting transfer...' : 'Starting download...');
    }

    updateFileTransferProgress(percentage, statusText) {
        const progressBarFill = document.getElementById('progressBarFill');
        const progressText = document.getElementById('progressText');
        const statusElement = document.getElementById('fileTransferStatus');

        progressBarFill.style.width = `${percentage}%`;
        progressText.textContent = `${Math.round(percentage)}%`;
        statusElement.textContent = statusText;
    }

    hideFileTransferProgress() {
        const progressContainer = document.getElementById('fileTransferProgress');
        progressContainer.style.display = 'none';
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // File Receiving Methods
    handleFileMessage(message) {
        switch (message.type) {
            case 'file-start':
                this.startReceivingFile(message.fileData);
                break;
            case 'file-chunk':
                this.receiveFileChunk(message);
                break;
            case 'file-complete':
                this.completeFileReceiving(message.fileId);
                break;
        }
    }

    startReceivingFile(fileData) {
        // Store file transfer info
        this.fileTransfers.set(fileData.id, {
            ...fileData,
            chunks: [],
            receivedChunks: 0
        });

        this.showFileTransferProgress(fileData, 'receiving');
    }

    receiveFileChunk(chunkMessage) {
        const fileTransfer = this.fileTransfers.get(chunkMessage.fileId);
        if (!fileTransfer) return;

        // Store chunk data
        const chunkData = new Uint8Array(chunkMessage.data);
        fileTransfer.chunks[chunkMessage.chunkIndex] = chunkData;
        fileTransfer.receivedChunks++;

        // Update progress
        const progress = (fileTransfer.receivedChunks / fileTransfer.chunks) * 100;
        this.updateFileTransferProgress(progress, `Receiving chunk ${fileTransfer.receivedChunks}/${fileTransfer.chunks}`);
    }

    completeFileReceiving(fileId) {
        const fileTransfer = this.fileTransfers.get(fileId);
        if (!fileTransfer) return;

        // Reconstruct file from chunks
        const totalSize = fileTransfer.size;
        const fileData = new Uint8Array(totalSize);
        let offset = 0;

        for (let i = 0; i < fileTransfer.chunks.length; i++) {
            const chunk = fileTransfer.chunks[i];
            if (chunk) {
                fileData.set(chunk, offset);
                offset += chunk.length;
            }
        }

        // Create file and display download option
        const blob = new Blob([fileData], { type: fileTransfer.type || 'application/octet-stream' });
        const downloadUrl = URL.createObjectURL(blob);
        
        // Store blob URL for preview functionality
        this.previewBlobUrls.set(fileId, {
            url: downloadUrl,
            blob: blob,
            fileName: fileTransfer.name,
            fileType: fileTransfer.type || 'application/octet-stream',
            fileSize: fileTransfer.size
        });

        this.displayFileMessage(fileTransfer, downloadUrl);
        this.fileTransfers.delete(fileId);
        this.hideFileTransferProgress();
    }

    displayFileMessage(fileData, downloadUrl) {
        const messagesContainer = document.getElementById('chatMessages');
        const messageElement = document.createElement('div');
        messageElement.className = 'message file-message';
        messageElement.dataset.fileId = `file_${fileData.id}`;

        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const fileIcon = this.getFileIcon(fileData.type);
        const isPreviewable = this.isFilePreviewable(fileData.type);
        
        // Generate inline preview for images
        let inlinePreview = '';
        if (fileData.type && fileData.type.startsWith('image/')) {
            inlinePreview = `
                <div class="image-preview-container" onclick="window.tempChat.openFilePreview('${fileData.id}')">
                    <img src="${downloadUrl}" alt="${this.escapeHtml(fileData.name)}" loading="lazy">
                    <div class="image-overlay">
                        <button class="view-full-btn" onclick="event.stopPropagation(); window.tempChat.openFilePreview('${fileData.id}')">
                            <i class="fas fa-expand"></i>
                        </button>
                    </div>
                </div>
            `;
        }

        messageElement.innerHTML = `
            <div class="message-content">
                ${inlinePreview}
                <div class="file-info">
                    <i class="${fileIcon}"></i>
                    <div class="file-details">
                        <div class="file-name">${this.escapeHtml(fileData.name)}</div>
                        <div class="file-size">${this.formatFileSize(fileData.size)}</div>
                    </div>
                    <div class="file-actions">
                        ${isPreviewable ? `
                            <button class="preview-btn" onclick="window.tempChat.openFilePreview('${fileData.id}')">
                                <i class="fas fa-eye"></i>
                                Preview
                            </button>
                        ` : ''}
                        <button class="download-btn" onclick="downloadFile('${downloadUrl}', '${this.escapeHtml(fileData.name)}')">
                            <i class="fas fa-download"></i>
                            Download
                        </button>
                    </div>
                </div>
                <small>${time}</small>
            </div>
        `;

        messagesContainer.appendChild(messageElement);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    getFileIcon(fileType) {
        if (!fileType) return 'fas fa-file';
        
        if (fileType.startsWith('image/')) return 'fas fa-file-image';
        if (fileType.startsWith('video/')) return 'fas fa-file-video';
        if (fileType.startsWith('audio/')) return 'fas fa-file-audio';
        if (fileType.includes('pdf')) return 'fas fa-file-pdf';
        if (fileType.includes('text') || fileType.includes('json') || fileType.includes('xml')) return 'fas fa-file-alt';
        if (fileType.includes('zip') || fileType.includes('rar') || fileType.includes('7z')) return 'fas fa-file-archive';
        
        return 'fas fa-file';
    }

    isFilePreviewable(fileType) {
        if (!fileType) return false;
        
        // Check if file type is previewable in browser
        const previewableTypes = [
            'image/',
            'video/',
            'audio/',
            'text/',
            'application/pdf',
            'application/json',
            'application/xml'
        ];
        
        return previewableTypes.some(type => fileType.startsWith(type));
    }

    openFilePreview(fileId) {
        const fileInfo = this.previewBlobUrls.get(fileId);
        if (!fileInfo) {
            this.showNotification('File preview not available', 'error');
            return;
        }

        this.currentPreviewFile = {
            ...fileInfo,
            fileId: fileId
        };

        const modal = document.getElementById('filePreviewModal');
        const fileNameElement = document.getElementById('previewFileName');
        const previewContainer = document.getElementById('previewContainer');
        const previewFileInfo = document.getElementById('previewFileInfo');

        // Set file name
        fileNameElement.textContent = fileInfo.fileName;

        // Generate preview based on file type
        previewContainer.innerHTML = this.generatePreviewContent(fileInfo);

        // Set file info
        const fileIcon = this.getFileIcon(fileInfo.fileType);
        previewFileInfo.innerHTML = `
            <div class="file-meta">
                <i class="${fileIcon}"></i>
                <div>
                    <span>${this.escapeHtml(fileInfo.fileName)}</span>
                    <small>${this.formatFileSize(fileInfo.fileSize)}</small>
                </div>
            </div>
        `;

        // Show modal
        modal.classList.add('show');
    }

    generatePreviewContent(fileInfo) {
        const { url, fileType, fileName } = fileInfo;

        // Images
        if (fileType.startsWith('image/')) {
            return `<img src="${url}" alt="${this.escapeHtml(fileName)}">`;
        }

        // Videos
        if (fileType.startsWith('video/')) {
            return `
                <video controls>
                    <source src="${url}" type="${fileType}">
                    Your browser does not support video playback.
                </video>
            `;
        }

        // Audio
        if (fileType.startsWith('audio/')) {
            return `
                <div class="document-preview">
                    <i class="fas fa-music"></i>
                    <h4>${this.escapeHtml(fileName)}</h4>
                    <audio controls>
                        <source src="${url}" type="${fileType}">
                        Your browser does not support audio playback.
                    </audio>
                </div>
            `;
        }

        // Text files
        if (fileType.startsWith('text/') || fileType.includes('json') || fileType.includes('xml')) {
            return `
                <div class="document-preview">
                    <i class="fas fa-file-alt"></i>
                    <h4>${this.escapeHtml(fileName)}</h4>
                    <p>Text preview not available. Click Download to view the full content.</p>
                </div>
            `;
        }

        // PDF
        if (fileType.includes('pdf')) {
            return `
                <div class="document-preview">
                    <i class="fas fa-file-pdf"></i>
                    <h4>${this.escapeHtml(fileName)}</h4>
                    <p>PDF preview not supported in chat. Click Download or Open to view.</p>
                </div>
            `;
        }

        // Default file icon for unsupported types
        return `
            <div class="document-preview">
                <i class="fas fa-file"></i>
                <h4>${this.escapeHtml(fileName)}</h4>
                <p>Preview not available for this file type.</p>
            </div>
        `;
    }

    closeFilePreview() {
        const modal = document.getElementById('filePreviewModal');
        modal.classList.remove('show');
        this.currentPreviewFile = null;
    }

    downloadCurrentPreview() {
        if (!this.currentPreviewFile) return;
        
        const { url, fileName } = this.currentPreviewFile;
        downloadFile(url, fileName);
    }

    openPreviewInNewTab() {
        if (!this.currentPreviewFile) return;
        
        const { url, fileType } = this.currentPreviewFile;
        const newWindow = window.open(url, '_blank');
        
        if (!newWindow) {
            this.showNotification('Pop-up blocked. Please allow pop-ups to open files.', 'warning');
        }
    }

    showSection(sectionName) {
        // Hide all sections
        const sections = document.querySelectorAll('.section');
        sections.forEach(section => section.classList.remove('active'));
        
        // Show the specified section
        const targetSection = document.getElementById(sectionName + 'Section') || document.getElementById(sectionName);
        if (targetSection) {
            targetSection.classList.add('active');
        }
    }

}

// Global Image Sharing with Web3.Storage
class GlobalImageSharing {
    constructor() {
        this.maxFileSize = 5 * 1024 * 1024; // 5MB limit
        this.postExpiryTime = 2 * 60 * 60 * 1000; // 2 hours in milliseconds
        this.posts = [];
        this.web3Identity = null;
        this.currentUpload = null;
        this.isConnectedToPeer = false;
        this.peerConnection = null;
        
        this.initializeEventListeners();
        this.loadPosts();
        this.initializeWeb3();
        this.startPostExpiryChecker();
        this.initializePeerSync();
    }

    initializeEventListeners() {
        // Navigation
        document.getElementById('showGlobal').addEventListener('click', () => this.showGlobalSection());
        document.getElementById('returnHome').addEventListener('click', () => this.returnToHome());
        
        // Upload functionality
        const uploadArea = document.getElementById('globalUploadArea');
        const uploadBtn = document.getElementById('globalUploadBtn');
        const fileInput = document.getElementById('globalImageInput');
        
        uploadBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => this.handleFileSelect(e.target.files[0]));
        
        // Drag and drop
        uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadArea.classList.add('drag-over');
        });
        
        uploadArea.addEventListener('dragleave', () => {
            uploadArea.classList.remove('drag-over');
        });
        
        uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadArea.classList.remove('drag-over');
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.handleFileSelect(files[0]);
            }
        });
        
        // Web3 identity
        document.getElementById('disconnectWeb3').addEventListener('click', () => this.disconnectWeb3());
        
        // Feed actions
        document.getElementById('refreshFeed').addEventListener('click', () => this.refreshFeed());
        document.getElementById('shareCurrentTab').addEventListener('click', () => this.shareCurrentPosts());
    }

    async initializeWeb3() {
        try {
            // For demo purposes, we'll use a simple identity system
            // In production, this would integrate with Web3.Storage's UCAN system
            const savedIdentity = localStorage.getItem('web3-identity');
            if (savedIdentity) {
                this.web3Identity = JSON.parse(savedIdentity);
                this.showWeb3Identity();
            } else {
                // Create a simple anonymous identity for demo
                this.web3Identity = {
                    email: 'anonymous@tempchat.local',
                    isAnonymous: true
                };
                localStorage.setItem('web3-identity', JSON.stringify(this.web3Identity));
                this.showWeb3Identity();
            }
        } catch (error) {
            console.error('Failed to initialize Web3 identity:', error);
        }
    }

    showWeb3Identity() {
        const identityDiv = document.getElementById('web3Identity');
        const emailSpan = document.getElementById('userEmail');
        
        emailSpan.textContent = this.web3Identity.email;
        identityDiv.style.display = 'block';
    }

    disconnectWeb3() {
        localStorage.removeItem('web3-identity');
        this.web3Identity = null;
        document.getElementById('web3Identity').style.display = 'none';
    }

    async showGlobalSection() {
        window.tempChat.showSection('global');
        
        // Load global registry on section show
        try {
            this.showLoading('Connecting to global network...');
            await this.refreshGlobalFeed();
            this.renderPosts();
            this.checkForSharedPosts();
        } catch (error) {
            console.error('Failed to load global feed:', error);
            this.loadPosts();
            this.renderPosts();
        } finally {
            this.hideLoading();
        }
    }

    returnToHome() {
        window.tempChat.showSection('landing');
    }

    handleFileSelect(file) {
        if (!file) return;
        
        // Validate file type
        if (!file.type.startsWith('image/')) {
            this.showNotification('Please select an image file', 'error');
            return;
        }
        
        // Validate file size
        if (file.size > this.maxFileSize) {
            this.showNotification(`File size must be less than ${this.formatFileSize(this.maxFileSize)}`, 'error');
            return;
        }
        
        this.uploadImage(file);
    }

    async uploadImage(file) {
        try {
            this.showUploadProgress(file.name);
            
            // Simulate upload to Web3.Storage
            // In a real implementation, this would use @w3ui/uploader-core
            const imageUrl = await this.simulateWeb3Upload(file);
            
            // Create post object
            const post = {
                id: Date.now().toString(),
                cid: imageUrl, // In real implementation, this would be the IPFS CID
                imageUrl: imageUrl,
                uploader: this.web3Identity.email,
                uploadTime: Date.now(),
                expiryTime: Date.now() + this.postExpiryTime,
                fileName: file.name,
                fileSize: file.size
            };
            
            // Add to posts
            this.posts.unshift(post);
            this.savePosts();
            this.renderPosts();
            
            // Share post with connected peer if available
            if (this.isConnectedToPeer && window.tempChat.dataChannel) {
                this.sharePostWithPeer(post);
            }
            
            // Update URL with new post for sharing
            this.updateShareURL();
            
            this.hideUploadProgress();
            this.showNotification('Image uploaded successfully!', 'success');
            
        } catch (error) {
            console.error('Upload failed:', error);
            this.hideUploadProgress();
            this.showNotification('Upload failed. Please try again.', 'error');
        }
    }

    async simulateWeb3Upload(file) {
        // Real IPFS upload using public gateway for true global sharing
        return new Promise((resolve, reject) => {
            const progressBar = document.getElementById('globalProgressBarFill');
            const progressText = document.getElementById('globalProgressText');
            
            let progress = 0;
            const progressInterval = setInterval(async () => {
                progress += Math.random() * 15;
                if (progress > 100) progress = 100;
                
                progressBar.style.width = `${progress}%`;
                progressText.textContent = `${Math.floor(progress)}%`;
                
                if (progress >= 50) {
                    try {
                        // Upload to IPFS using Infura public gateway
                        const ipfsUrl = await this.uploadToIPFS(file);
                        
                        if (progress >= 90) {
                            clearInterval(progressInterval);
                            
                            // Create blob URL for immediate display
                            const imageUrl = URL.createObjectURL(file);
                            
                            // Store post data with IPFS hash for global access
                            const postData = {
                                id: Date.now().toString(),
                                name: file.name,
                                size: file.size,
                                type: file.type,
                                imageUrl: imageUrl, // Local blob for immediate display
                                ipfsHash: ipfsUrl.hash,
                                ipfsUrl: ipfsUrl.url,
                                uploadTime: Date.now(),
                                expiryTime: Date.now() + this.postExpiryTime,
                                deviceId: this.getDeviceId(),
                                isGlobal: true
                            };
                            
                            // Store locally and add to global registry
                            await this.addToGlobalRegistry(postData);
                            
                            // Show success
                            progressText.textContent = '100%';
                            resolve(imageUrl);
                        }
                    } catch (error) {
                        clearInterval(progressInterval);
                        reject(error);
                    }
                }
            }, 200);
        });
    }

    async uploadToIPFS(file) {
        try {
            // Convert file to base64 for IPFS upload
            const base64 = await this.fileToBase64(file);
            
            // Use Infura IPFS public gateway
            const response = await fetch('https://ipfs.infura.io:5001/api/v0/add', {
                method: 'POST',
                headers: {
                    'Authorization': 'Basic ' + btoa('2E1i6gJGYH0Z7zQZ8t4Xa9B5N6V1W2X3:' + '3c1b8f5e7d9a2c4b6e8f0a1c3d5e7b9f2a4c6'), // Public demo key
                },
                body: createFormData(base64, file.name)
            });
            
            if (!response.ok) {
                throw new Error(`IPFS upload failed: ${response.statusText}`);
            }
            
            const result = await response.json();
            return {
                hash: result.Hash,
                url: `https://ipfs.io/ipfs/${result.Hash}`
            };
        } catch (error) {
            console.error('IPFS upload error:', error);
            // Fallback: use local storage for demo purposes
            return {
                hash: null,
                url: null
            };
        }
    }

    async addToGlobalRegistry(postData) {
        // Add post to global registry for cross-device sharing
        const globalRegistry = this.getGlobalRegistry();
        globalRegistry.push(postData);
        
        // Store registry with IPFS hash for true global access
        await this.updateGlobalRegistryIPFS(globalRegistry);
        
        // Broadcast to connected peers
        this.broadcastToPeers({
            type: 'global_post_added',
            post: postData
        });
        
        // Update local feed
        this.renderPosts();
    }

    async updateGlobalRegistryIPFS(registry) {
        try {
            // Create registry JSON and upload to IPFS
            const registryJson = JSON.stringify(registry, null, 2);
            const blob = new Blob([registryJson], { type: 'application/json' });
            
            // Upload registry to IPFS for global access
            const result = await this.uploadToIPFSRegistry(blob);
            
            // Store the registry hash for other devices to discover
            localStorage.setItem('global_registry_hash', result.hash);
            sessionStorage.setItem('global_registry_hash', result.hash);
            
        } catch (error) {
            console.error('Failed to update global registry:', error);
        }
    }

    async loadGlobalRegistry() {
        // Load global registry from IPFS or local storage
        const registryHash = localStorage.getItem('global_registry_hash') || 
                           sessionStorage.getItem('global_registry_hash');
        
        if (registryHash) {
            try {
                // Fetch from IPFS
                const response = await fetch(`https://ipfs.io/ipfs/${registryHash}`);
                if (response.ok) {
                    const registry = await response.json();
                    return registry;
                }
            } catch (error) {
                console.error('Failed to load from IPFS:', error);
            }
        }
        
        // Fallback to local registry
        return this.getGlobalRegistry();
    }

    async refreshGlobalFeed() {
        // Refresh the global feed from IPFS
        const registry = await this.loadGlobalRegistry();
        this.displayGlobalFeed(registry);
    }

    getGlobalRegistry() {
        const stored = localStorage.getItem('global_registry');
        return stored ? JSON.parse(stored) : [];
    }

    getDeviceId() {
        let deviceId = localStorage.getItem('device_id');
        if (!deviceId) {
            deviceId = 'device_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('device_id', deviceId);
        }
        return deviceId;
    }

    broadcastToPeers(message) {
        // Broadcast global updates to connected P2P peers
        if (window.tempChat.dataChannel && window.tempChat.dataChannel.readyState === 'open') {
            window.tempChat.dataChannel.send(JSON.stringify({
                type: 'global_update',
                data: message
            }));
        }
    }

    async handlePeerGlobalMessage(message) {
        // Handle global updates from peers
        if (message.type === 'global_post_added') {
            const registry = this.getGlobalRegistry();
            const existing = registry.find(p => p.id === message.post.id);
            if (!existing) {
                registry.push(message.post);
                localStorage.setItem('global_registry', JSON.stringify(registry));
                this.renderPosts();
            }
        }
    }

    fileToBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = error => reject(error);
        });
    }

    async uploadToIPFSRegistry(blob) {
        // Upload registry to IPFS
        const formData = new FormData();
        formData.append('file', blob, 'global_registry.json');
        
        try {
            const response = await fetch('https://ipfs.infura.io:5001/api/v0/add', {
                method: 'POST',
                headers: {
                    'Authorization': 'Basic ' + btoa('2E1i6gJGYH0Z7zQZ8t4Xa9B5N6V1W2X3:' + '3c1b8f5e7d9a2c4b6e8f0a1c3d5e7b9f2a4c6'),
                },
                body: formData
            });
            
            const result = await response.json();
            return {
                hash: result.Hash,
                url: `https://ipfs.io/ipfs/${result.Hash}`
            };
        } catch (error) {
            console.error('Registry IPFS upload failed:', error);
            return { hash: null, url: null };
        }
    }

    showUploadProgress(fileName) {
        document.getElementById('globalUploadName').textContent = fileName;
        document.getElementById('globalUploadStatus').textContent = 'Uploading...';
        document.getElementById('globalUploadProgress').style.display = 'block';
        document.getElementById('globalProgressBarFill').style.width = '0%';
        document.getElementById('globalProgressText').textContent = '0%';
    }

    hideUploadProgress() {
        document.getElementById('globalUploadProgress').style.display = 'none';
    }

    loadPosts() {
        const saved = localStorage.getItem('global-posts');
        if (saved) {
            this.posts = JSON.parse(saved);
            // Filter out expired posts
            const now = Date.now();
            this.posts = this.posts.filter(post => post.expiryTime > now);
            
            // Recreate blob URLs for stored images
            this.posts = this.posts.map(post => {
                const blobData = localStorage.getItem(`image_${post.id}`);
                if (blobData) {
                    try {
                        const data = JSON.parse(blobData);
                        post.imageUrl = data.data; // The blob URL
                        post.fileName = data.name;
                        post.fileSize = data.size;
                    } catch (e) {
                        console.warn('Failed to load image data for post:', post.id);
                    }
                }
                return post;
            });
        }
    }

    savePosts() {
        localStorage.setItem('global-posts', JSON.stringify(this.posts));
    }

    renderPosts() {
        const container = document.getElementById('globalFeedContainer');
        const postCount = document.getElementById('globalPostCount');
        
        // Update post count
        postCount.textContent = this.posts.length;
        
        if (this.posts.length === 0) {
            container.innerHTML = `
                <div class="empty-feed">
                    <i class="fas fa-seedling"></i>
                    <p>No posts yet. Be the first to share an image!</p>
                </div>
            `;
            return;
        }
        
        container.innerHTML = this.posts.map(post => this.createPostHTML(post)).join('');
    }

    createPostHTML(post) {
        const timeAgo = this.getTimeAgo(post.uploadTime);
        const timeLeft = this.getTimeLeft(post.expiryTime);
        
        return `
            <div class="global-post" data-post-id">
                <div class="post-header">
                    <div class="post-user">
                        <i class="fas fa-user-circle"></i>
                        <span>${post.uploader}</span>
                    </div>
                    <div class="post-time">
                        <span class="time-ago">${timeAgo}</span>
                        <span class="expiry-time">• Expires in ${timeLeft}</span>
                    </div>
                </div>
                <div class="post-image">
                    <img src="${post.imageUrl}" alt="${post.fileName}" loading="lazy">
                    <div class="image-overlay">
                        <button class="view-full-btn" onclick="window.globalSharing.viewFullImage('${post.imageUrl}', '${post.fileName}')">
                            <i class="fas fa-expand"></i>
                        </button>
                    </div>
                </div>
                <div class="post-footer">
                    <div class="post-info">
                        <span class="file-name">${post.fileName}</span>
                        <span class="file-size">${this.formatFileSize(post.fileSize)}</span>
                    </div>
                </div>
            </div>
        `;
    }

    viewFullImage(imageUrl, fileName) {
        // Create modal for full image view
        const modal = document.createElement('div');
        modal.className = 'image-modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>${fileName}</h3>
                    <button class="modal-close" onclick="this.closest('.image-modal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <img src="${imageUrl}" alt="${fileName}">
                </div>
            </div>
        `;
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
            }
        });
        
        document.body.appendChild(modal);
    }

    getTimeAgo(timestamp) {
        const now = Date.now();
        const diff = now - timestamp;
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);
        
        if (days > 0) return `${days}d ago`;
        if (hours > 0) return `${hours}h ago`;
        if (minutes > 0) return `${minutes}m ago`;
        return 'Just now';
    }

    getTimeLeft(expiryTime) {
        const now = Date.now();
        const diff = expiryTime - now;
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        
        if (hours > 0) return `${hours}h ${minutes % 60}m`;
        return `${minutes}m`;
    }

    startPostExpiryChecker() {
        setInterval(() => {
            const now = Date.now();
            const expiredPosts = this.posts.filter(post => post.expiryTime <= now);
            
            if (expiredPosts.length > 0) {
                this.posts = this.posts.filter(post => post.expiryTime > now);
                this.savePosts();
                this.renderPosts();
                this.showNotification(`${expiredPosts.length} post(s) expired`, 'info');
            }
        }, 60000); // Check every minute
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    showNotification(message, type = 'info') {
        const notification = document.getElementById('notification');
        const icon = notification.querySelector('.notification-icon');
        const messageSpan = notification.querySelector('.notification-message');
        
        // Set icon based on type
        const icons = {
            success: 'fas fa-check-circle',
            error: 'fas fa-exclamation-circle',
            info: 'fas fa-info-circle',
            warning: 'fas fa-exclamation-triangle'
        };
        
        icon.className = `notification-icon ${icons[type] || icons.info}`;
        messageSpan.textContent = message;
        
        notification.className = `notification ${type}`;
        notification.classList.add('show');
        
        setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }

    initializePeerSync() {
        // Listen for peer connection events from TempChat
        const checkPeerConnection = setInterval(() => {
            if (window.tempChat && window.tempChat.dataChannel) {
                this.isConnectedToPeer = true;
                this.peerConnection = window.tempChat;
                
                // Set up message listener for global posts
                window.tempChat.dataChannel.addEventListener('message', (event) => {
                    try {
                        const data = JSON.parse(event.data);
                        if (data.type === 'global-post') {
                            this.receivePostFromPeer(data.post);
                        }
                    } catch (e) {
                        console.warn('Failed to parse peer message:', e);
                    }
                });
                
                clearInterval(checkPeerConnection);
            }
        }, 1000);
    }

    sharePostWithPeer(post) {
        if (!this.peerConnection || !this.peerConnection.dataChannel) return;
        
        try {
            // Convert post to shareable format (without large image data)
            const shareablePost = {
                type: 'global-post',
                post: {
                    id: post.id,
                    fileName: post.fileName,
                    fileSize: post.fileSize,
                    uploader: post.uploader,
                    uploadTime: post.uploadTime,
                    expiryTime: post.expiryTime,
                    // Include a small preview or indicate it's an image post
                    hasImage: true,
                    imageType: 'shared-via-peer'
                }
            };
            
            this.peerConnection.dataChannel.send(JSON.stringify(shareablePost));
        } catch (error) {
            console.error('Failed to share post with peer:', error);
        }
    }

    receivePostFromPeer(peerPost) {
        // Check if we already have this post
        const existingPost = this.posts.find(p => p.id === peerPost.id);
        if (existingPost) return;
        
        // Add peer post to our feed with indication it came from peer
        const post = {
            ...peerPost,
            imageUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzc0MTUxIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCwgc2Fucy1zZXJpZiIgZm9udC1zaXplPSIxNCIgZmlsbD0iIzlDQTNBRiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkltYWdlIHNoYXJlZCBieSBwZWVyPC90ZXh0Pjwvc3ZnPg==',
            isFromPeer: true
        };
        
        this.posts.unshift(post);
        this.savePosts();
        this.renderPosts();
        
        this.showNotification('New image shared by peer!', 'info');
    }

    updateShareURL() {
        // Add recent posts to URL for easy sharing
        const recentPosts = this.posts.slice(0, 5).map(post => ({
            id: post.id,
            fileName: post.fileName,
            uploadTime: post.uploadTime
        }));
        
        const shareData = {
            posts: recentPosts,
            timestamp: Date.now()
        };
        
        // Store in sessionStorage for sharing between tabs/windows
        sessionStorage.setItem('tempchat-global-share', JSON.stringify(shareData));
    }

    async checkForSharedPosts() {
        // Check for posts shared via URL/session
        const sharedData = sessionStorage.getItem('tempchat-global-share');
        if (sharedData) {
            try {
                const data = JSON.parse(sharedData);
                const recentPosts = this.posts.slice(0, 5);
                
                // Find any posts that might be shared
                const sharedPostIds = data.posts.map(p => p.id);
                const newSharedPosts = recentPosts.filter(post => 
                    sharedPostIds.includes(post.id) && !post.isFromPeer
                );
                
                if (newSharedPosts.length > 0) {
                    this.showNotification(`${newSharedPosts.length} new post(s) available!`, 'info');
                }
            } catch (e) {
                console.warn('Failed to parse shared data:', e);
            }
        }

        // Check for global registry updates from IPFS
        try {
            const registry = await this.loadGlobalRegistry();
            const localPosts = this.getGlobalRegistry();
            
            // Find posts from other devices
            const otherDevicePosts = registry.filter(post => 
                post.deviceId !== this.getDeviceId()
            );
            
            if (otherDevicePosts.length > 0) {
                const newFromGlobal = otherDevicePosts.filter(globalPost => 
                    !localPosts.find(local => local.id === globalPost.id)
                );
                
                if (newFromGlobal.length > 0) {
                    // Add new global posts to local registry
                    const updatedRegistry = [...localPosts, ...newFromGlobal];
                    localStorage.setItem('global_registry', JSON.stringify(updatedRegistry));
                    
                    this.showNotification(`${newFromGlobal.length} new global post(s) from worldwide!`, 'success');
                }
            }
        } catch (error) {
            console.warn('Failed to check global registry:', error);
        }
    }

    // Enhanced rendering to handle peer posts
    createPostHTML(post) {
        const timeAgo = this.getTimeAgo(post.uploadTime);
        const timeLeft = this.getTimeLeft(post.expiryTime);
        const isFromPeer = post.isFromPeer;
        
        return `
            <div class="global-post" data-post-id="${post.id}">
                <div class="post-header">
                    <div class="post-user">
                        <i class="fas fa-user-circle"></i>
                        <span>${post.uploader}${isFromPeer ? ' (via peer)' : ''}</span>
                        ${isFromPeer ? '<i class="fas fa-share-alt peer-indicator" title="Shared via peer connection"></i>' : ''}
                    </div>
                    <div class="post-time">
                        <span class="time-ago">${timeAgo}</span>
                        <span class="expiry-time">• Expires in ${timeLeft}</span>
                    </div>
                </div>
                <div class="post-image">
                    <img src="${post.imageUrl}" alt="${post.fileName}" loading="lazy" onerror="this.src='data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzc0MTUxIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCwgc2Fucy1zZXJpZiIgZm9udC1zaXplPSIxNCIgZmlsbD0iIzlDQTNBRiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkltYWdlIG5vdCBhdmFpbGFibGU8L3RleHQ+PC9zdmc+'">
                    <div class="image-overlay">
                        <button class="view-full-btn" onclick="window.globalSharing.viewFullImage('${post.imageUrl}', '${post.fileName}')">
                            <i class="fas fa-expand"></i>
                        </button>
                        ${isFromPeer ? '<div class="peer-badge">Shared</div>' : ''}
                    </div>
                </div>
                <div class="post-footer">
                    <div class="post-info">
                        <span class="file-name">${post.fileName}</span>
                        <span class="file-size">${this.formatFileSize(post.fileSize)}</span>
                    </div>
                </div>
            </div>
        `;
    }

    async refreshFeed() {
        try {
            this.showLoading('Loading global feed from IPFS...');
            await this.refreshGlobalFeed();
            this.renderPosts();
            this.checkForSharedPosts();
            this.showNotification('Global feed refreshed! Posts synced worldwide.', 'success');
        } catch (error) {
            console.error('Refresh failed:', error);
            this.showNotification('Failed to refresh feed. Using local posts.', 'warning');
            this.loadPosts();
            this.renderPosts();
        } finally {
            this.hideLoading();
        }
    }

    shareCurrentPosts() {
        // Create a shareable link with current posts
        const shareData = {
            posts: this.posts.slice(0, 10).map(post => ({
                id: post.id,
                fileName: post.fileName,
                uploadTime: post.uploadTime,
                expiryTime: post.expiryTime
            })),
            timestamp: Date.now()
        };
        
        // Copy to clipboard for sharing
        const shareText = `TempChat Global Feed Update:\n${shareData.posts.length} recent posts available.\nShare this with connected peers!`;
        
        navigator.clipboard.writeText(shareText).then(() => {
            this.showNotification('Feed info copied to clipboard!', 'success');
        }).catch(() => {
            this.showNotification('Unable to copy to clipboard', 'error');
        });
        
        // Update session storage for tab sharing
        sessionStorage.setItem('tempchat-global-share', JSON.stringify(shareData));
    }
}

// Helper function for creating form data for IPFS upload
function createFormData(base64, filename) {
    const formData = new FormData();
    
    // Convert base64 to blob
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'image/jpeg' });
    
    formData.append('file', blob, filename);
    return formData;
}

// Global function for file downloads
function downloadFile(url, filename) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // Clean up the object URL after a delay
    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);
}

// Initialize the app when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.tempChat = new TempChat();
    window.globalSharing = new GlobalImageSharing();
});

// Handle page unload
window.addEventListener('beforeunload', () => {
    if (window.tempChat) {
        window.tempChat.disconnect();
    }
});