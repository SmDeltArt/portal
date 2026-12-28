/**
 * SmΔrt Animated S Logo Favicon v1.0
 * Animated S logo with color cycling: blue → purple → fuchsia
 * Features stroke draw animation on load, then continuous color cycling
 * 
 * Usage: Include this script in any HTML file
 * <script src="shared/smart-favicon-logo.js"></script>
 */

(function() {
    'use strict';
    
    const CONFIG = {
        colors: [
            { r: 0, g: 212, b: 255 },    // #00d4ff - cyan/blue
            { r: 124, g: 58, b: 237 },   // #7c3aed - purple
            { r: 168, g: 85, b: 247 }    // #a855f7 - fuchsia
        ],
        size: 32,
        strokeWidth: 2,
        colorCycleDuration: 4000, // 4 seconds per color cycle
        frameRate: 60
    };
    
    // Complete S path scaled for 32x32 favicon - proper S curve
    const S_PATH = "M 24 5 C 24 5 8 4 6 10 C 4 16 26 13 26 20 C 26 27 8 26 6 26";
    
    let animationId = null;
    let startTime = null;
    let faviconLink = null;
    
    function interpolateColor(t) {
        const colors = CONFIG.colors;
        const cyclePos = (t % 1) * 3;
        const idx = Math.floor(cyclePos) % 3;
        const nextIdx = (idx + 1) % 3;
        const factor = cyclePos % 1;
        
        const r = Math.round(colors[idx].r + (colors[nextIdx].r - colors[idx].r) * factor);
        const g = Math.round(colors[idx].g + (colors[nextIdx].g - colors[idx].g) * factor);
        const b = Math.round(colors[idx].b + (colors[nextIdx].b - colors[idx].b) * factor);
        
        return `rgb(${r},${g},${b})`;
    }
    
    function createFaviconSVG(time) {
        const t = time / CONFIG.colorCycleDuration;
        const color1 = interpolateColor(t);
        const color2 = interpolateColor(t + 0.33);
        const color3 = interpolateColor(t + 0.66);
        
        // Create gradient ID unique to avoid conflicts
        const gradId = 'sfg';
        
        const svg = `
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
                <defs>
                    <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="${color1}"/>
                        <stop offset="50%" stop-color="${color2}"/>
                        <stop offset="100%" stop-color="${color3}"/>
                    </linearGradient>
                </defs>
                <path 
                    d="${S_PATH}"
                    fill="none" 
                    stroke="url(#${gradId})" 
                    stroke-width="${CONFIG.strokeWidth}"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                />
            </svg>
        `;
        
        return 'data:image/svg+xml,' + encodeURIComponent(svg.trim());
    }
    
    function updateFavicon(time) {
        if (!faviconLink) {
            faviconLink = document.querySelector('link[rel="icon"]');
            if (!faviconLink) {
                faviconLink = document.createElement('link');
                faviconLink.rel = 'icon';
                faviconLink.type = 'image/svg+xml';
                document.head.appendChild(faviconLink);
            }
        }
        
        faviconLink.href = createFaviconSVG(time);
    }
    
    function animate(currentTime) {
        if (!startTime) startTime = currentTime;
        const elapsed = currentTime - startTime;
        
        updateFavicon(elapsed);
        
        animationId = requestAnimationFrame(animate);
    }
    
    function start() {
        if (animationId) return;
        startTime = null;
        animationId = requestAnimationFrame(animate);
        console.log('🎨 SmΔrt S Logo Favicon started');
    }
    
    function stop() {
        if (animationId) {
            cancelAnimationFrame(animationId);
            animationId = null;
            console.log('⏹️ SmΔrt S Logo Favicon stopped');
        }
    }
    
    // Auto-start when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
    
    // Expose API
    window.SmartFaviconLogo = { start, stop };
    
})();
