async function readChatStream(response, appendText) {
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/x-ndjson')) {
        const data = await response.json();
        if (!response.ok || !data.answer) throw new Error(data.error || 'Could not get an answer.');
        appendText(data.answer);
        return;
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = '';
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) throw new Error('The answer was interrupted. Please try again.');
            const lines = (pending + value).split('\n');
            pending = lines.pop();
            for (const line of lines) {
                const event = JSON.parse(line);
                if (event.type === 'delta') appendText(event.text);
                if (event.type === 'error') throw new Error(event.message);
                if (event.type === 'done') return;
            }
        }
    } finally {
        await reader.cancel();
        reader.releaseLock();
    }
}

const REVEAL_INTERVAL_MS = 32;

async function revealChatStream(response, appendText) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const characters = [];
    let displayed = 0;
    let streamComplete = false;
    let timer;
    const finished = new Promise((resolve) => {
        timer = setInterval(() => {
            if (displayed < characters.length) appendText(characters[displayed++]);
            if (streamComplete && displayed === characters.length) resolve();
        }, REVEAL_INTERVAL_MS);
    });
    try {
        await readChatStream(response, (text) => {
            for (const { segment } of segmenter.segment(text)) characters.push(segment);
        });
        streamComplete = true;
        await finished;
    } finally {
        clearInterval(timer);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const chatHistory = document.getElementById('chat-history');
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const closeBtn = document.getElementById('close-btn');
    const langSelect = document.getElementById('language-select');
    const startChatBtn = document.getElementById('start-chat-btn');
    const langSelectorContainer = document.getElementById('lang-selector-container');

    let googleApiKey = '';
    let currentVideoId = '';
    const BACKEND_URL = 'http://127.0.0.1:5000';

    // --- Helper Functions ---
    function addMessage(text, sender, type = 'normal') {
        const messageContainer = document.createElement('div');
        messageContainer.classList.add('message-container', sender);

        const avatar = document.createElement('div');
        avatar.classList.add('avatar', sender);
        avatar.textContent = sender === 'bot' ? '✨' : '👤';

        const messageElement = document.createElement('div');
        messageElement.classList.add('message', sender);

        if (type === 'status') {
            messageElement.classList.add('status');
            messageElement.textContent = text;
            messageContainer.appendChild(messageElement); // No avatar for status
        } else if (type === 'thinking') {
            messageElement.classList.add('thinking-indicator');
            messageElement.innerHTML = '<div class="dot"></div><div class="dot"></div><div class="dot"></div>';
            messageContainer.appendChild(avatar);
            messageContainer.appendChild(messageElement);
        } else {
            messageElement.textContent = text;
            messageContainer.appendChild(avatar);
            messageContainer.appendChild(messageElement);
        }
        
        chatHistory.appendChild(messageContainer);
        chatHistory.scrollTop = chatHistory.scrollHeight;
        return messageContainer;
    }

    function disableInput(disabled) {
        chatInput.disabled = disabled;
        sendBtn.disabled = disabled;
    }

    function getYouTubeVideoId(url) {
        const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
        const match = url.match(regex);
        return match ? match[1] : null;
    }

    // --- Main Logic ---
    function initialize() {
        disableInput(true);
        addMessage('Select the transcript language and click "Start Chat".', 'bot', 'status');

        startChatBtn.disabled = true;
        chrome.storage.sync.get('googleApiKey', (result) => {
            googleApiKey = result.googleApiKey || '';
            startChatBtn.disabled = false;
        });
    }

    function requestHeaders() {
        const headers = { 'Content-Type': 'application/json' };
        if (googleApiKey) headers.Authorization = `Google ${googleApiKey}`;
        return headers;
    }

    function handleStartChat() {
        const selectedLang = langSelect.value;
        langSelectorContainer.style.display = 'none'; // Hide selector
        loadVideo(selectedLang);
    }

    function loadVideo(language) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs[0];
            if (!tab || !tab.url) {
                addMessage('Could not get current tab information.', 'bot', 'status');
                return;
            }

            const videoId = getYouTubeVideoId(tab.url);
            if (videoId) {
                currentVideoId = videoId;
                addMessage('Loading video transcript...', 'bot', 'status');
                
                fetch(`${BACKEND_URL}/load_video`, {
                    method: 'POST',
                    headers: requestHeaders(),
                    body: JSON.stringify({ url: tab.url, lang: language })
                })
                .then(response => response.json())
                .then(data => {
                    // Remove the "Loading..." message
                    const statusMessage = chatHistory.querySelector('.message.status');
                    if (statusMessage) statusMessage.parentElement.remove();

                    if (data.status === 'loaded' && data.video_id === currentVideoId) {
                        addMessage("I'm ready! Ask me anything about the video.", 'bot');
                        disableInput(false);
                        chatInput.focus();
                    } else {
                        throw new Error(data.error || 'Failed to load video.');
                    }
                })
                .catch(error => {
                    const statusMessage = chatHistory.querySelector('.message.status');
                    if (statusMessage) statusMessage.parentElement.remove();
                    addMessage(`Error: ${error.message}`, 'bot', 'status');
                    langSelectorContainer.style.display = 'flex'; // Show selector again on error
                });

            } else {
                addMessage('Not a YouTube video page.', 'bot', 'status');
                langSelectorContainer.style.display = 'flex';
            }
        });
    }

    async function handleSend() {
        const question = chatInput.value.trim();
        if (chatInput.disabled || !question || !currentVideoId) return;

        addMessage(question, 'user');
        chatInput.value = '';
        disableInput(true);
        const reply = addMessage('', 'bot', 'thinking');
        const bubble = reply.querySelector('.message');
        const answerText = document.createTextNode('');
        try {
            const response = await fetch(`${BACKEND_URL}/chat`, {
                method: 'POST',
                headers: requestHeaders(),
                body: JSON.stringify({ question, video_id: currentVideoId, stream: true })
            });
            await revealChatStream(response, (text) => {
                const atBottom = chatHistory.scrollHeight - chatHistory.clientHeight - chatHistory.scrollTop < 8;
                if (!answerText.parentNode) {
                    bubble.classList.remove('thinking-indicator');
                    bubble.replaceChildren(answerText);
                }
                answerText.appendData(text);
                if (atBottom) chatHistory.scrollTop = chatHistory.scrollHeight;
            });
        } catch (error) {
            reply.remove();
            addMessage(`Error: ${error.message}`, 'bot', 'status');
        } finally {
            disableInput(false);
            chatInput.focus();
        }
    }

    // --- Event Listeners ---
    startChatBtn.addEventListener('click', handleStartChat);
    sendBtn.addEventListener('click', handleSend);
    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            handleSend();
        }
    });
    closeBtn.addEventListener('click', () => window.close());

    // --- Start ---
    initialize();
});
