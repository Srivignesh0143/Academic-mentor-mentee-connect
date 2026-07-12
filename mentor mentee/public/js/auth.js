// Authentication utility functions
const API_URL = window.location.origin;

// Check if user is authenticated
function isAuthenticated() {
  return localStorage.getItem('token') !== null;
}

// Global error handlers to aid debugging
window.addEventListener('error', (evt) => {
  console.error('Global JS error:', evt.error || evt.message, evt);
});

window.addEventListener('unhandledrejection', (evt) => {
  console.error('Unhandled promise rejection:', evt.reason);
});

// Get current user data
function getCurrentUser() {
  const userStr = localStorage.getItem('user');
  return userStr ? JSON.parse(userStr) : null;
}

// Get auth token
function getToken() {
  return localStorage.getItem('token');
}

// Set auth data
function setAuthData(token, user) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

// Clear auth data
function clearAuthData() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

// Logout
function logout() {
  clearAuthData();
  window.location.href = '/index.html';
}

// API request helper with auth
async function apiRequest(endpoint, options = {}) {
  const token = getToken();
  
  // If caller provides a FormData body, don't set Content-Type so the browser can set the boundary
  const isFormData = options.body instanceof FormData;

  const defaultHeaders = {
    ...(token && { 'Authorization': `Bearer ${token}` })
  };

  if (!isFormData) {
    defaultHeaders['Content-Type'] = 'application/json';
  }

  const mergedOptions = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers
    }
  };

  try {
    const response = await fetch(`${API_URL}${endpoint}`, mergedOptions);
    let data;
    try {
      data = await response.json();
    } catch (jsonErr) {
      // If response is not JSON, capture text for debugging
      const text = await response.text();
      console.warn('apiRequest: response not JSON, status=', response.status, 'text=', text);
      data = { message: text };
    }

    if (!response.ok) {
      console.warn('apiRequest non-ok response', response.status, data);
      if (response.status === 401) {
        clearAuthData();
        window.location.href = '/index.html';
      }
      throw new Error(data.message || `Request failed with status ${response.status}`);
    }

    console.debug('apiRequest success', endpoint, data);
    return data;
  } catch (error) {
    console.error('API Request Error:', error);
    throw error;
  }
}

// Protect page - redirect if not authenticated
function protectPage() {
  if (!isAuthenticated()) {
    window.location.href = '/index.html';
    return false;
  }
  return true;
}


function checkRoleAccess(allowedRoles) {
  const user = getCurrentUser();
  if (!user || !allowedRoles.includes(user.role)) {
    showAlert('You do not have permission to access this page', 'danger');
    setTimeout(() => {
      window.location.href = getDashboardUrl(user?.role);
    }, 2000);
    return false;
  }
  return true;
}

// Get dashboard URL based on role
function getDashboardUrl(role) {
  switch (role) {
    case 'mentor':
      return '/pages/mentor-dashboard.html';
    case 'mentee':
      return '/pages/mentee-dashboard.html';
    case 'admin':
      return '/pages/admin-dashboard.html';
    default:
      return '/index.html';
  }
}

// Show alert message
function showAlert(message, type = 'success') {
  const alertDiv = document.createElement('div');
  alertDiv.className = `alert alert-${type}`;
  alertDiv.textContent = message;
  
  const container = document.querySelector('.container-custom') || document.body;
  container.insertBefore(alertDiv, container.firstChild);
  
  setTimeout(() => {
    alertDiv.remove();
  }, 5000);
}

// Format date
function formatDate(dateString) {
  const options = { year: 'numeric', month: 'short', day: 'numeric' };
  return new Date(dateString).toLocaleDateString(undefined, options);
}

// Format datetime
function formatDateTime(dateString) {
  const options = { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  };
  return new Date(dateString).toLocaleDateString(undefined, options);
}

// Show loading spinner
function showLoading(element) {
  element.innerHTML = '<div class="spinner"></div>';
}

// Hide loading
function hideLoading(element, content) {
  element.innerHTML = content;
}
