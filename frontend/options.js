document.addEventListener('DOMContentLoaded', () => {
    const optionsForm = document.getElementById('options-form');
    const googleApiKeyInput = document.getElementById('google-api-key');
    const statusMessage = document.getElementById('status-message');

    chrome.storage.sync.get('googleApiKey', (result) => {
        googleApiKeyInput.value = result.googleApiKey || '';
    });

    optionsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const googleApiKey = googleApiKeyInput.value.trim();
        chrome.storage.sync.set({ googleApiKey }, () => {
            statusMessage.textContent = googleApiKey ? 'Gemini key saved.' : 'Using the backend key.';
            statusMessage.style.color = 'var(--success-color)';
        });
    });
});
