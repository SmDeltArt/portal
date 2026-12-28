/**
 * SmΔrt Animated Favicon v2.3
 * S-shaped logo with animated gradient (Blue → Purple → Fuchsia)
 * Syncs with smart-title-animation.js - stops when title stops at X/3
 */

(function() {
    'use strict';
    
    const CONFIG = {
        size: 32,
        viewBox: '0 0 6.35 6.35',
        strokeWidth: 0.6,
        sPath: 'm 5.1352175,4.582347 c 0.5744806,0.00569 0.9445062,0.092822 0.9153526,-0.4784522 -0.029975,-0.3479764 0.00537,-1.4944131 -0.014537,-2.1091742 -0.018829,-0.581402 -0.087241,-0.6675427 -0.8596248,-0.64505 -0.098163,-0.005 -0.2930949,0.00354 -0.3989365,0.0089 C 4.2018836,1.3876986 4.3054565,1.2072976 4.2745702,0.71195845 4.2511639,0.53339874 4.1982513,0.4281098 4.0304373,0.34976535 3.9602843,0.31701341 3.7808835,0.33643175 3.6868575,0.32900151 3.5650806,0.35977091 2.3533195,0.2230639 1.6116514,0.36119826 0.35831382,0.59463068 0.19157619,2.077126 0.3504584,2.3899912 1.2803602,4.2211202 3.1077987,3.2176348 3.0404974,4.4609657 3.0281491,4.6890446 2.7758338,5.0124277 2.4106715,5.1282569 1.8775962,5.229487 0.36588165,5.6311749 0.33576955,4.8621563 0.32395872,4.4758587 0.3291789,4.0503216 0.34667585,3.84177 M 4.5617327,1.3570607 C 4.2899062,1.3578571 2.1430906,1.2577335 1.8696711,1.532503 1.26437,2.1407929 2.0300231,2.5237354 2.6210638,2.7003693 3.036879,2.8246365 3.5173956,2.849365 3.8832531,3.0776019 4.6614633,3.5630828 4.7731374,5.2096718 3.5303823,5.8068136 3.3552072,5.8909849 3.0604566,6.0020533 2.8540466,6.0522937',
        // Gradient colors: Blue → Purple → Fuchsia (matches studio branding)
        colors: [
            { start: '#00d4ff', end: '#7c3aed' },  // Blue to Purple
            { start: '#7c3aed', end: '#a855f7' },  // Purple to Fuchsia  
            { start: '#a855f7', end: '#00d4ff' }   // Fuchsia to Blue
        ],
        intervalMs: 400  // Match title animation timing (~120° each)
    };
    
    let favicon = null;
    let colorIndex = 0;
    let thirdCount = 0;  // Count thirds like title animation (X/3)
    let stopAt = null;
    let isStopped = false;
    let isPaused = false;
    let intervalId = null;
    
    /**
     * Get or create shared stopAt value (syncs with title animation)
     */
    function getSharedStopAt() {
        if (!window._smartAnimationStopAt) {
            window._smartAnimationStopAt = 4 + Math.floor(Math.random() * 3);
            console.log(`🎲 Studio animation stopAt set to ${window._smartAnimationStopAt}/3`);
        }
        return window._smartAnimationStopAt;
    }
    
    /**
     * Create SVG with specific gradient colors (-45° angle)
     */
    function createFaviconSVG(startColor, endColor) {
        const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${CONFIG.size}' height='${CONFIG.size}' viewBox='${CONFIG.viewBox}'>
  <defs>
    <linearGradient id='g' x1='0%' y1='0%' x2='100%' y2='100%'>
      <stop offset='0%' stop-color='${startColor}'/>
      <stop offset='100%' stop-color='${endColor}'/>
    </linearGradient>
  </defs>
  <path fill='none' stroke='url(#g)' stroke-width='${CONFIG.strokeWidth}' stroke-linecap='round' stroke-linejoin='round' d='${CONFIG.sPath}'/>
</svg>`;
        
        return 'data:image/svg+xml,' + encodeURIComponent(svg);
    }
    
    /**
     * Update favicon to next color in cycle (counts as 1/3 each change)
     */
    function updateFavicon() {
        if (!favicon || isStopped || isPaused) return;
        
        const colors = CONFIG.colors[colorIndex];
        favicon.href = createFaviconSVG(colors.start, colors.end);
        
        // Move to next color (each color = 1 third, like 120° rotation)
        colorIndex = (colorIndex + 1) % CONFIG.colors.length;
        thirdCount++;
        
        // Check if we should stop (sync with title animation at X/3)
        if (thirdCount >= stopAt) {
            isPaused = true;
            setTimeout(function() {
                isStopped = true;
                if (intervalId) {
                    clearInterval(intervalId);
                    intervalId = null;
                }
                const colorNames = ['blue', 'purple', 'fuchsia'];
                const stoppedColor = colorNames[(colorIndex + 2) % 3]; // Previous color
                console.log(`✅ Studio favicon stopped at ${thirdCount}/3 (color: ${stoppedColor})`);
            }, 400);
        } else {
            // Brief pause at each color change (like title animation)
            isPaused = true;
            setTimeout(function() {
                isPaused = false;
            }, 300);
        }
    }
    
    /**
     * Start the animated favicon
     */
    function start() {
        // Find or create favicon element
        favicon = document.querySelector('link[rel="icon"]') || document.getElementById('favicon');
        
        if (!favicon) {
            favicon = document.createElement('link');
            favicon.rel = 'icon';
            favicon.type = 'image/svg+xml';
            favicon.id = 'favicon';
            document.head.appendChild(favicon);
        }
        
        // Get shared stopAt value (syncs with title)
        stopAt = getSharedStopAt();
        colorIndex = 0;
        thirdCount = 0;
        isStopped = false;
        isPaused = false;
        
        // Set initial favicon
        const colors = CONFIG.colors[colorIndex];
        favicon.href = createFaviconSVG(colors.start, colors.end);
        
        // Start color cycling with pauses (like title animation)
        if (!intervalId) {
            intervalId = setInterval(updateFavicon, CONFIG.intervalMs);
        }
        
        console.log(`✅ Studio S favicon started (will stop at ${stopAt}/3)`);
    }
    
    /**
     * Stop the animation
     */
    function stop() {
        isStopped = true;
        if (intervalId) {
            clearInterval(intervalId);
            intervalId = null;
        }
    }
    
    // Export API
    window.SmartFavicon = {
        start,
        stop,
        CONFIG,
        isRunning: () => intervalId !== null && !isStopped,
        getSharedStopAt
    };
    
    // Auto-start when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
