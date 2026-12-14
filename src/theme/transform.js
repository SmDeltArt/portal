/**
 * SmΔrt Collections Portal - Theme Transformation Module
 * Consolidates all theme-related transformations and ensures consistent styling
 */

/* @tweakable theme transformation delay in milliseconds */
const THEME_INIT_DELAY = 0;

/* @tweakable whether to log theme transformations */
const THEME_DEBUG_MODE = false;

/* @tweakable whether to remove duplicate inline styles */
const REMOVE_INLINE_DUPLICATES = true;

/* @tweakable class name mappings for legacy compatibility */
const CLASS_MAPPINGS = {
    'glass-btn': 'btn',
    'glass-btn-primary': 'btn-primary',
    'glass-btn-secondary': 'btn-secondary',
    'glass-btn-tertiary': 'btn-tertiary',
    'glass-btn-small': 'btn-small',
    'panel': 'smart-panel',
};

/* @tweakable inline style patterns to remove (duplicates from CSS) */
const DUPLICATE_STYLE_PATTERNS = [
    /backdrop-filter:\s*blur\([^)]+\)/gi,
    /background:\s*rgba\([^)]+\)/gi,
    /border-radius:\s*\d+px/gi,
];

/**
 * Main theme transformation function
 * Runs once at portal initialization to ensure consistent theming
 */
export function transformToSmartTheme() {
    if (THEME_DEBUG_MODE) {
        console.log(' SmΔrt Theme Transformation: Starting...');
    }

    // Transform legacy class names
    transformLegacyClasses();

    // Remove duplicate inline styles
    if (REMOVE_INLINE_DUPLICATES) {
        removeDuplicateInlineStyles();
    }

    // Apply smart panel theme
    applySmartPanelTheme();

    // Ensure button consistency
    normalizeButtons();

    if (THEME_DEBUG_MODE) {
        console.log(' SmΔrt Theme Transformation: Complete');
    }
}

/**
 * Transform legacy class names to smart theme classes
 */
function transformLegacyClasses() {
    Object.entries(CLASS_MAPPINGS).forEach(([oldClass, newClass]) => {
        const elements = document.querySelectorAll(`.${oldClass}`);
        elements.forEach(el => {
            if (!el.classList.contains(newClass)) {
                el.classList.add(newClass);
                if (THEME_DEBUG_MODE) {
                    console.log(`Transformed: .${oldClass} → .${newClass}`);
                }
            }
        });
    });
}

/**
 * Remove duplicate inline styles that are already in CSS
 */
function removeDuplicateInlineStyles() {
    const allElements = document.querySelectorAll('[style]');
    let removedCount = 0;

    allElements.forEach(el => {
        const originalStyle = el.getAttribute('style');
        if (!originalStyle) return;

        let newStyle = originalStyle;
        DUPLICATE_STYLE_PATTERNS.forEach(pattern => {
            newStyle = newStyle.replace(pattern, '');
        });

        // Clean up extra semicolons and spaces
        newStyle = newStyle.replace(/;+/g, ';').replace(/;\s*$/, '').trim();

        if (newStyle !== originalStyle) {
            if (newStyle === '') {
                el.removeAttribute('style');
            } else {
                el.setAttribute('style', newStyle);
            }
            removedCount++;
        }
    });

    if (THEME_DEBUG_MODE && removedCount > 0) {
        console.log(`Removed duplicate inline styles from ${removedCount} elements`);
    }
}

/**
 * Apply smart panel theme to all panel elements
 */
function applySmartPanelTheme() {
    const panels = document.querySelectorAll('.smart-panel, .panel, [class*="panel"]');
    panels.forEach(panel => {
        if (!panel.classList.contains('smart-panel')) {
            panel.classList.add('smart-panel');
        }
    });
}

/**
 * Normalize button classes and remove inconsistencies
 */
function normalizeButtons() {
    const buttons = document.querySelectorAll('button, .btn, [class*="btn-"]');
    buttons.forEach(btn => {
        // Ensure all buttons have base .btn class unless they're system buttons
        if (!btn.classList.contains('btn') &&
            !btn.classList.contains('close-btn') &&
            !btn.classList.contains('widget-btn') &&
            !btn.classList.contains('slim-close')) {

            // Check if it has a specific button variant
            const hasVariant = ['btn-primary', 'btn-secondary', 'btn-tertiary', 'btn-small']
                .some(variant => btn.classList.contains(variant));

            if (hasVariant) {
                btn.classList.add('btn');
            }
        }
    });
}

/**
 * Initialize theme transformation with optional delay
 */
export function initThemeTransform() {
    if (THEME_INIT_DELAY > 0) {
        setTimeout(transformToSmartTheme, THEME_INIT_DELAY);
    } else {
        transformToSmartTheme();
    }
}