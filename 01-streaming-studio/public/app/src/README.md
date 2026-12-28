# SmΔrt API Integration Library

Universal AI API integration system for all SmΔrt Collection apps, providing consistent access to Text, Image, TTS, and Audio AI services across paid and free providers.

## Features

### 🤖 **Universal AI Services**
- **Text Generation**: ChatGPT, Claude, Gemini, HuggingFace, Cohere
- **Image Generation**: DALL-E, Midjourney, Stable Diffusion, Pollinations  
- **Text-to-Speech**: OpenAI TTS, ElevenLabs, Browser Speech API
- **Speech-to-Text**: Whisper, AssemblyAI, Browser Recognition

### 💰 **Smart Cost Management**
- **Free-First Approach**: Prioritizes free APIs by default
- **Paid Fallbacks**: Seamlessly switches to premium services when needed
- **Cost Awareness**: Clear indication of free vs paid service usage

### 🌐 **Websim Integration**
- **Hosting Detection**: Auto-detects Websim environment
- **Proxy Support**: Routes requests through Websim when available
- **CORS Handling**: Bypasses browser limitations in hosted environments

### 🔄 **Cross-App Synchronization**
- **Unified Settings**: API keys and preferences sync across all Collection apps
- **Real-time Updates**: Settings changes propagate immediately
- **Encrypted Export/Import**: Secure settings backup via clipboard

## Quick Start

### Basic Integration

```html
<!-- Include in your Collection app -->
<script src="../__actual_vs/_Collection_Library/SmΔrt_API_Integration/smart-api-integration.js" type="module"></script>
<script src="../__actual_vs/_Collection_Library/SmΔrt_API_Integration/smart-api-helpers.js"></script>
```

### Initialize in Your App

```javascript
// Initialize API integration
const apiStatus = SmartAPI.collection.init('Your App Name');
console.log('AI Services Available:', apiStatus);
```

## API Usage Examples

### Text Generation
```javascript
// Simple text generation
const response = await SmartAPI.text.generate('Write a creative story');

// Summarize content
const summary = await SmartAPI.text.summarize(longText, { length: 'brief' });

// Translate text
const translation = await SmartAPI.text.translate('Hello world', 'Spanish');

// Improve writing
const improved = await SmartAPI.text.improve(roughDraft, 'make it more professional');
```

### Image Generation
```javascript
// Generate image from prompt
const image = await SmartAPI.image.generate('A futuristic city at sunset');

// Create variations
const variations = await SmartAPI.image.createVariations(imageFile, { count: 3 });
```

### Text-to-Speech
```javascript
// Convert text to speech
const audio = await SmartAPI.tts.speak('Hello, this is a test');

// Use browser TTS as fallback
SmartAPI.tts.playBrowser('This uses the browser voice');
```

### Speech-to-Text
```javascript
// Transcribe audio file
const transcript = await SmartAPI.audio.transcribe(audioFile);

// Start browser recognition
const recognition = await SmartAPI.audio.startBrowserRecognition();
```

## Configuration

### API Keys Management
```javascript
// Check if API key is configured
if (SmartAPI.utils.hasApiKey('openai')) {
    // Use premium OpenAI services
}

// Open settings manager
SmartAPI.utils.openSettings();
```

### Settings Structure
```javascript
{
    preferFree: true,           // Prefer free APIs over paid
    apiKeys: {
        openai: 'sk-...',       // OpenAI API key
        anthropic: 'sk-...',    // Claude API key
        elevenlabs: 'sk-...'    // ElevenLabs API key
    },
    selectedProviders: {
        text: 'auto',           // Auto-select best provider
        image: 'auto',
        tts: 'auto',
        audio: 'auto'
    },
    fallbackEnabled: true,      // Enable fallbacks when primary fails
    websimHosting: true         // Use Websim proxy when available
}
```

## UI Enhancement Helpers

### Smart Textarea
```javascript
// Enhance any textarea with AI features
const textarea = document.getElementById('myTextarea');
SmartAPI.collection.enhanceTextarea(textarea, {
    defaultLanguage: 'French'
});
```

### API Status Indicator
```javascript
// Add status indicator to your app
const container = document.getElementById('status-container');
SmartAPI.collection.addStatusIndicator(container);
```

## Integration with SmΔrt Popup Library

The API Integration seamlessly works with the SmΔrt Popup Library:

```javascript
// Open API settings using popup library
SmartAPI.utils.openSettings();

// Settings automatically sync across all open popups and apps
```

## Websim-Specific Features

### Automatic Environment Detection
```javascript
// The library automatically detects Websim hosting
const websimInfo = SmartAPI.websimIntegration;
console.log('Is Websim:', websimInfo.isWebsim);
console.log('Has Hosting:', websimInfo.hasHosting);
console.log('Can Proxy:', websimInfo.canProxy);
```

### Free API Optimization
When running in Websim, the library prioritizes:
1. **Browser APIs**: Speech synthesis, recognition (no keys needed)
2. **Free Services**: HuggingFace, Pollinations, VoiceRSS
3. **Proxy Services**: Websim-proxied requests for CORS handling

## Error Handling & Fallbacks

### Automatic Fallbacks
```javascript
try {
    // Try premium API first
    const result = await SmartAPI.text.generate(prompt, { preferPaid: true });
} catch (error) {
    // Automatically falls back to free service
    console.log('Fell back to free service');
}
```

### Manual Fallback Control
```javascript
// Disable fallbacks for specific requests
const result = await SmartAPI.text.generate(prompt, { 
    preferPaid: true, 
    noFallback: true 
});
```

## Cross-App Communication

### Settings Synchronization
```javascript
// Listen for settings changes from other apps
window.addEventListener('smartApiSettingsChanged', (event) => {
    console.log('Settings updated:', event.detail);
    updateUIBasedOnSettings(event.detail);
});

// Update settings (will sync to all apps)
SmartAPI.settings.preferFree = false;
SmartAPI.saveSettings();
```

### Message Passing
```javascript
// Send settings to iframe/popup
iframe.contentWindow.postMessage({
    type: 'smart-api-settings-updated',
    settings: SmartAPI.settings
}, '*');
```

## Collection Apps Integration

Each SmΔrt Collection app should:

1. **Include the libraries** in their HTML
2. **Initialize on startup** with `SmartAPI.collection.init(appName)`
3. **Use consistent APIs** for AI functionality
4. **Provide settings access** via `SmartAPI.utils.openSettings()`

### Current Integrations:
- ✅ **Streaming Studio**: Full AI integration with smart redactor, voice recorder
- ✅ **Clipboard Manager**: API settings synchronization
- 🔄 **Image Production Suite**: In progress
- 🔄 **Documentation Generator**: In progress

## File Structure

```
__actual_vs/_Collection_Library/SmΔrt_API_Integration/
├── smart-api-integration.js    # Core integration library
├── smart-api-helpers.js        # Helper functions & UI enhancements
└── README.md                   # This documentation
```

## Best Practices

1. **Always check availability** before using paid APIs
2. **Provide fallback options** for free users
3. **Use consistent error handling** across apps
4. **Respect user preferences** for free vs paid services
5. **Keep settings synchronized** across all Collection apps

---

**SmΔrt Collection Integration**: This library ensures all Collection apps have uniform, reliable access to AI services while respecting user preferences and cost considerations.
