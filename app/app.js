/**
 * Authentication helper - dynamically loads authService if available,
 * otherwise falls back to direct SWA authentication.
 */
let _authService = null;
let _isSwaMode = false;

/**
 * Initialize authentication - tries to load authService.js dynamically.
 * If it doesn't exist, falls back to SWA direct mode.
 */
async function initAuth() {
    if (_authService !== null || _isSwaMode) return;
    
    try {
        // Try to dynamically import authService
        await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = '/js/authService.js';
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
        
        if (typeof authService !== 'undefined') {
            _authService = authService;
            await _authService.initialize();
        } else {
            _isSwaMode = true;
        }
    } catch {
        // authService.js doesn't exist - use SWA mode
        _isSwaMode = true;
    }
}

/**
 * Fetch user authentication information.
 * Uses authService if available, otherwise direct SWA calls.
 * @returns {Promise<Object|null>} User information object
 */
async function getUserInfo() {
    try {
        await initAuth();
        
        if (_authService) {
            // Mock mode - use authService
            const authState = await _authService.getCurrentUser();
            if (!authState.isAuthenticated) {
                return null;
            }
            return authState.user;
        } else {
            // SWA mode - call /.auth/me directly
            const response = await fetch('/.auth/me');
            if (!response.ok) return null;
            
            const data = await response.json();
            const principal = data.clientPrincipal;
            if (!principal) return null;
            
            // Map to common user format
            return {
                identityProvider: principal.identityProvider,
                userId: principal.userId,
                userDetails: principal.userDetails,
                userRoles: principal.userRoles,
                fullName: principal.userDetails,
                email: principal.userDetails,
                isSystemAdmin: false,
                personaDescription: ''
            };
        }
    } catch (error) {
        console.error('Error fetching user info:', error);
        return null;
    }
}

/**
 * Display user information on the page
 * @param {Object} user - User information object
 */
async function displayUserInfo(user) {
    const userInfoElement = document.getElementById('userInfo');
    const welcomeTitleElement = document.getElementById('welcomeTitle');
    const welcomeMessageElement = document.getElementById('welcomeMessage');
    const userProfileElement = document.getElementById('userProfile');
    const logoutLink = document.getElementById('logoutLink');

    if (!user) {
        // User not authenticated - redirect to login
        if (_authService) {
            const authMode = _authService.getAuthMode();
            window.location.href = authMode.loginUrl;
        } else {
            window.location.href = '/.auth/login/aad';
        }
        return;
    }

    // Extract first name or use full name
    const userName = user.fullName || user.userDetails || 'User';
    const firstName = userName.split(' ')[0] || userName.split('@')[0];

    // Update navigation user info
    userInfoElement.textContent = userName;

    // Update logout link for mock auth mode (SWA mode uses default href)
    if (logoutLink && _authService) {
        logoutLink.addEventListener('click', async (e) => {
            e.preventDefault();
            await _authService.logout();
        });
    }

    // Update welcome title and message
    welcomeTitleElement.textContent = `Welcome ${firstName}!`;
    welcomeMessageElement.textContent = `You're logged in as ${userName}`;

    // Build user profile display
    const authMode = _authService ? _authService.getAuthMode() : { mode: 'swa' };
    const profileHTML = `
        <div class="grid md:grid-cols-2 gap-6">
            <div class="space-y-4">
                <div class="border-b pb-4">
                    <label class="block text-sm font-semibold text-gray-600 mb-1">Full Name</label>
                    <p class="text-lg text-dark">${escapeHtml(user.fullName || user.userDetails || 'N/A')}</p>
                </div>
                <div class="border-b pb-4">
                    <label class="block text-sm font-semibold text-gray-600 mb-1">Email</label>
                    <p class="text-lg text-dark">${escapeHtml(user.email || user.userDetails || 'N/A')}</p>
                </div>
                <div class="border-b pb-4">
                    <label class="block text-sm font-semibold text-gray-600 mb-1">User ID</label>
                    <p class="text-lg text-dark font-mono text-sm">${escapeHtml(user.userId || 'N/A')}</p>
                </div>
                <div class="border-b pb-4">
                    <label class="block text-sm font-semibold text-gray-600 mb-1">Identity Provider</label>
                    <p class="text-lg text-dark">${escapeHtml(user.identityProvider || 'N/A')}</p>
                </div>
            </div>
            <div class="space-y-4">
                <div class="border-b pb-4">
                    <label class="block text-sm font-semibold text-gray-600 mb-1">Auth Mode</label>
                    <span class="px-3 py-1 ${authMode?.mode === 'mock' ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'} rounded-full text-sm font-semibold">
                        ${authMode?.mode === 'mock' ? '🎭 Mock Auth (Demo)' : '🔐 SWA Auth (Production)'}
                    </span>
                </div>
                ${user.personaDescription ? `
                <div class="border-b pb-4">
                    <label class="block text-sm font-semibold text-gray-600 mb-1">Persona</label>
                    <p class="text-lg text-dark">${escapeHtml(user.personaDescription)}</p>
                </div>
                ` : ''}
                <div class="border-b pb-4">
                    <label class="block text-sm font-semibold text-gray-600 mb-1">User Roles</label>
                    <div class="flex flex-wrap gap-2 mt-2">
                        ${user.userRoles && user.userRoles.length > 0 
                            ? user.userRoles.map(role => 
                                `<span class="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-semibold">${escapeHtml(role)}</span>`
                            ).join('')
                            : '<span class="text-gray-500">No roles assigned</span>'
                        }
                    </div>
                </div>
                ${user.isSystemAdmin ? `
                <div class="border-b pb-4">
                    <label class="block text-sm font-semibold text-gray-600 mb-1">Admin Status</label>
                    <span class="px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm font-semibold">
                        🔑 System Administrator
                    </span>
                </div>
                ` : ''}
            </div>
        </div>
        <div class="mt-6 p-4 bg-blue-50 rounded-lg">
            <h4 class="font-semibold text-primary mb-2">Full User Object (Debug)</h4>
            <pre class="text-xs bg-white p-3 rounded overflow-x-auto">${JSON.stringify(user, null, 2)}</pre>
        </div>
    `;

    userProfileElement.innerHTML = profileHTML;
}

/**
 * Escape HTML to prevent XSS
 * @param {string} text - Text to escape
 * @returns {string} Escaped text
 */
function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return String(text).replace(/[&<>"']/g, m => map[m]);
}

/**
 * Initialize the application
 */
async function init() {
    const user = await getUserInfo();
    displayUserInfo(user);

    // Signal that the app shell is ready and the user is authenticated.
    // Page-level scripts should wait for this before making any API calls.
    // Use: await authService.waitForAppShell()
    if (user) {
        window.appShellReady = true;
        window.dispatchEvent(new CustomEvent('app-shell-ready', { detail: { user } }));
    }
}

// Run initialization when DOM is loaded
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
