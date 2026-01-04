/**
 * Gym Workout Tracker - Main Application Logic
 * 
 * This app uses Google Sheets as a data store with the following structure:
 * - Program sheet: Read-only program data (Day, Exercise, Sets, Reps, Notes)
 * - Workout_Entries sheet: Read/write workout log (date, program_day, exercise, weight, notes)
 */

// Application state
const AppState = {
    authenticated: false,
    tokenClient: null,
    accessToken: null, // OAuth access token for API calls
    programData: [], // Array of program exercises grouped by day
    workoutEntries: [], // Array of workout entries from sheet
    selectedDate: null,
    selectedDay: null,
    userInfo: null
};

// Storage keys
const STORAGE_KEYS = {
    ACCESS_TOKEN: 'gym_tracker_access_token',
    USER_INFO: 'gym_tracker_user_info'
};

/**
 * Save authentication state to localStorage
 */
function saveAuthState() {
    if (AppState.accessToken) {
        localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, AppState.accessToken);
    }
    if (AppState.userInfo) {
        localStorage.setItem(STORAGE_KEYS.USER_INFO, JSON.stringify(AppState.userInfo));
    }
}

/**
 * Load authentication state from localStorage
 */
function loadAuthState() {
    const token = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    const userInfoStr = localStorage.getItem(STORAGE_KEYS.USER_INFO);
    
    if (token && userInfoStr) {
        try {
            AppState.accessToken = token;
            AppState.userInfo = JSON.parse(userInfoStr);
            return true;
        } catch (error) {
            console.error('Error loading auth state:', error);
            clearAuthState();
            return false;
        }
    }
    return false;
}

/**
 * Clear authentication state from localStorage
 */
function clearAuthState() {
    localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER_INFO);
}

/**
 * Validate stored access token by making a test API call
 */
async function validateStoredToken() {
    if (!AppState.accessToken) {
        return false;
    }

    try {
        // Make a lightweight API call to validate the token
        const spreadsheetId = window.CONFIG.SPREADSHEET_ID;
        const testRange = encodeURIComponent('Program!A1:A1'); // Just check if we can access the sheet
        
        const response = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${testRange}`,
            {
                headers: {
                    'Authorization': `Bearer ${AppState.accessToken}`
                }
            }
        );

        if (response.ok) {
            return true;
        } else if (response.status === 401) {
            // Token expired or invalid
            clearAuthState();
            return false;
        }
        return false;
    } catch (error) {
        console.error('Error validating token:', error);
        return false;
    }
}

// DOM element references
const elements = {
    signinButton: null,
    signinButtonPrompt: null,
    signoutButton: null,
    userInfo: null,
    userName: null,
    loading: null,
    error: null,
    errorMessage: null,
    appContent: null,
    signinPrompt: null,
    dateInput: null,
    daySelect: null,
    exercisesContainer: null,
    saveButton: null,
    saveStatus: null
};

/**
 * Initialize the application
 */
function init() {
    // Cache DOM elements
    elements.signinButton = document.getElementById('signin-button');
    elements.signinButtonPrompt = document.getElementById('signin-button-prompt');
    elements.signoutButton = document.getElementById('signout-button');
    elements.userInfo = document.getElementById('user-info');
    elements.userName = document.getElementById('user-name');
    elements.loading = document.getElementById('loading');
    elements.error = document.getElementById('error');
    elements.errorMessage = document.getElementById('error-message');
    elements.appContent = document.getElementById('app-content');
    elements.signinPrompt = document.getElementById('signin-prompt');
    elements.dateInput = document.getElementById('date-input');
    elements.daySelect = document.getElementById('day-select');
    elements.exercisesContainer = document.getElementById('exercises-container');
    elements.saveButton = document.getElementById('save-button');
    elements.saveStatus = document.getElementById('save-status');

    // Validate configuration
    if (!window.CONFIG.SPREADSHEET_ID || !window.CONFIG.CLIENT_ID) {
        showError('Please configure SPREADSHEET_ID and CLIENT_ID in index.html');
        return;
    }

    // Set up event listeners
    elements.signoutButton.addEventListener('click', handleSignOut);
    elements.dateInput.addEventListener('change', handleDateChange);
    elements.daySelect.addEventListener('change', handleDayChange);
    elements.saveButton.addEventListener('click', handleSave);

    // Set default date to today
    const today = new Date().toISOString().split('T')[0];
    elements.dateInput.value = today;
    AppState.selectedDate = today;

    // Initialize Google Sign-In
    initializeGoogleSignIn();

    // Try to restore authentication from localStorage
    restoreAuthSession();
}

/**
 * Restore authentication session from localStorage
 */
async function restoreAuthSession() {
    // Wait for Google Identity Services to load
    if (typeof google === 'undefined' || !google.accounts) {
        setTimeout(restoreAuthSession, 100);
        return;
    }

    // Load stored credentials
    if (!loadAuthState()) {
        return; // No stored credentials
    }

    // Validate the stored token
    showLoading(true);
    const isValid = await validateStoredToken();
    showLoading(false);

    if (isValid) {
        // Token is valid, restore session
        AppState.authenticated = true;
        updateAuthUI();
        loadData();
    } else {
        // Token is invalid, clear storage and show sign-in
        clearAuthState();
        AppState.accessToken = null;
        AppState.userInfo = null;
    }
}

/**
 * Initialize Google Identity Services for authentication
 */
function initializeGoogleSignIn() {
    // Wait for Google Identity Services to load
    if (typeof google === 'undefined' || !google.accounts) {
        // Retry after a short delay
        setTimeout(initializeGoogleSignIn, 100);
        return;
    }

    try {
        // No longer using Google Identity Services credential flow
        // We use OAuth token client directly to avoid double popups

        // Only render sign-in button in prompt area (header button stays hidden and is never rendered)
        // Ensure header signin button is hidden (it already has 'hidden' class in HTML)
        if (elements.signinButton) {
            elements.signinButton.style.display = 'none';
        }
        
        // Initialize token client for Google Sheets API first
        AppState.tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: window.CONFIG.CLIENT_ID,
            scope: 'https://www.googleapis.com/auth/spreadsheets',
            callback: async (tokenResponse) => {
                if (tokenResponse.error) {
                    if (tokenResponse.error === 'popup_blocked' || tokenResponse.error === 'popup_closed_by_user') {
                        showError('Popup was blocked. Please allow popups for localhost and try again.');
                    } else {
                        showError('Authentication failed: ' + tokenResponse.error);
                    }
                    return;
                }
                AppState.accessToken = tokenResponse.access_token;
                
                // Get user info from Google API using the access token
                await fetchUserInfo();
                
                AppState.authenticated = true;
                // Save authentication state to localStorage
                saveAuthState();
                updateAuthUI();
                loadData();
            }
        });

        // Create custom sign-in button that directly triggers OAuth flow (single popup)
        if (elements.signinButtonPrompt) {
            createCustomSignInButton(elements.signinButtonPrompt);
        }
    } catch (error) {
        console.error('Error initializing Google Sign-In:', error);
        showError('Failed to initialize Google Sign-In. Please refresh the page.');
    }
}

/**
 * Create a custom sign-in button that directly triggers OAuth flow
 * This avoids the double popup issue by using a single OAuth flow
 */
function createCustomSignInButton(container) {
    // Clear container
    container.innerHTML = '';
    
    // Create button element styled like Google's button
    const button = document.createElement('button');
    button.className = 'custom-google-signin';
    button.innerHTML = `
        <svg width="18" height="18" xmlns="http://www.w3.org/2000/svg">
            <g fill="#000" fill-rule="evenodd">
                <path d="M9 3.48c1.69 0 2.83.73 3.48 1.34l2.54-2.48C13.46.89 11.43 0 9 0 5.48 0 2.44 2.02.96 4.96l2.91 2.26C4.6 5.05 6.62 3.48 9 3.48z" fill="#EA4335"/>
                <path d="M17.64 9.2c0-.74-.06-1.28-.19-1.84H9v3.34h4.96c-.21 1.18-.84 2.18-1.79 2.91l2.84 2.2c1.7-1.57 2.68-3.88 2.68-6.61z" fill="#4285F4"/>
                <path d="M3.88 10.78A5.54 5.54 0 0 1 3.58 9c0-.62.11-1.22.29-1.78L.96 4.96A9.008 9.008 0 0 0 0 9c0 1.45.35 2.82.96 4.04l2.92-2.26z" fill="#FBBC05"/>
                <path d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.84-2.2c-.76.53-1.78.9-3.12.9-2.38 0-4.4-1.57-5.12-3.74L.96 13.04C2.45 15.98 5.48 18 9 18z" fill="#34A853"/>
            </g>
        </svg>
        <span>Sign in with Google</span>
    `;
    
    button.addEventListener('click', () => {
        // Directly request access token - this will handle both auth and consent in one popup
        AppState.tokenClient.requestAccessToken({ prompt: 'consent' });
    });
    
    container.appendChild(button);
}

/**
 * Fetch user info from Google API using the access token
 */
async function fetchUserInfo() {
    try {
        const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
            headers: {
                'Authorization': `Bearer ${AppState.accessToken}`
            }
        });
        
        if (response.ok) {
            const userData = await response.json();
            AppState.userInfo = {
                name: userData.name || 'User',
                email: userData.email || ''
            };
        } else {
            // Fallback if userinfo fails
            AppState.userInfo = {
                name: 'User',
                email: ''
            };
        }
    } catch (error) {
        console.error('Error fetching user info:', error);
        // Fallback
        AppState.userInfo = {
            name: 'User',
            email: ''
        };
    }
}

/**
 * Handle sign out
 */
function handleSignOut() {
    google.accounts.id.disableAutoSelect();
    
    // Revoke token
    if (AppState.accessToken) {
        google.accounts.oauth2.revoke(AppState.accessToken);
    }
    
    AppState.authenticated = false;
    AppState.accessToken = null;
    AppState.userInfo = null;
    AppState.programData = [];
    AppState.workoutEntries = [];
    
    // Clear stored authentication state
    clearAuthState();
    
    updateAuthUI();
    clearAppContent();
}

/**
 * Update authentication UI state
 */
function updateAuthUI() {
    if (AppState.authenticated && AppState.userInfo) {
        // Hide sign-in buttons, show user info
        if (elements.signinButton && elements.signinButton.parentElement) {
            elements.signinButton.parentElement.classList.add('hidden');
        }
        if (elements.signinButtonPrompt) {
            elements.signinButtonPrompt.parentElement.classList.add('hidden');
        }
        elements.userInfo.classList.remove('hidden');
        elements.userName.textContent = AppState.userInfo.name;
        elements.signinPrompt.classList.add('hidden');
        elements.appContent.classList.remove('hidden');
    } else {
        // Show sign-in prompt (with button), hide user info
        if (elements.signinButton && elements.signinButton.parentElement) {
            elements.signinButton.parentElement.classList.add('hidden');
        }
        elements.userInfo.classList.add('hidden');
        elements.signinPrompt.classList.remove('hidden');
        elements.appContent.classList.add('hidden');
    }
}

/**
 * Load Program and Workout_Entries data from Google Sheets
 */
async function loadData() {
    showLoading(true);
    clearError();

    try {
        // Verify access token
        if (!AppState.accessToken) {
            showError('No access token available');
            return;
        }

        // Load Program sheet
        await loadProgram();

        // Load Workout_Entries sheet
        await loadWorkoutEntries();

        // Populate day selector
        populateDaySelector();

        // Load workout for selected date
        handleDateChange();

    } catch (error) {
        console.error('Error loading data:', error);
        showError('Failed to load data: ' + (error.message || error));
    } finally {
        showLoading(false);
    }
}

/**
 * Load Program sheet data
 * Sheet structure: Day, Exercise, Sets, Reps, Notes
 */
async function loadProgram() {
    const spreadsheetId = window.CONFIG.SPREADSHEET_ID;
    const range = 'Program!A1:E'; // Start from row 1 to include Day 1

    try {
        // URL encode the range to handle special characters in sheet names
        const encodedRange = encodeURIComponent(range);
        const response = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}`,
            {
                headers: {
                    'Authorization': `Bearer ${AppState.accessToken}`
                }
            }
        );

        if (!response.ok) {
            const error = await response.json();
            const errorMsg = error.error?.message || 'Failed to load Program sheet';
            // Provide more helpful error message
            if (errorMsg.includes('Unable to parse range')) {
                throw new Error(`Sheet "Program" not found or range invalid. Please check that the sheet is named exactly "Program" (case-sensitive).`);
            }
            throw new Error(errorMsg);
        }

        const data = await response.json();
        const rows = data.values || [];

        // Group exercises by day
        AppState.programData = {};
        let currentDay = null;

        for (const row of rows) {
            if (row.length === 0) continue;

            const day = row[0]?.trim();
            const exercise = row[1]?.trim();
            const sets = row[2]?.trim() || '';
            const reps = row[3]?.trim() || '';
            // Make sure we get notes even if the row is shorter than 5 columns
            const notes = (row[4] !== undefined) ? (row[4]?.trim() || '') : '';

            // Only treat values starting with "Day" (case-insensitive) as actual days
            // This filters out "A", "B", "C" and other non-day values
            // Check this FIRST before skipping header rows
            if (day && /^Day\s+\d+/i.test(day)) {
                currentDay = day;
                if (!AppState.programData[currentDay]) {
                    AppState.programData[currentDay] = [];
                }
                // Don't process this row as an exercise if it's a day header row
                continue;
            }

            // Skip header rows (rows where exercise column contains "Exercise" as a header)
            // But only if it's not already a day row
            if (exercise && exercise.toLowerCase() === 'exercise') {
                continue;
            }

            // If exercise column has a value, add exercise to current day
            if (exercise && currentDay) {
                AppState.programData[currentDay].push({
                    exercise,
                    sets,
                    reps,
                    notes: notes || '' // Ensure notes is always a string
                });
            }
        }

    } catch (error) {
        console.error('Error loading Program:', error);
        throw error;
    }
}

/**
 * Load Workout_Entries sheet data
 * Sheet structure: date, program_day, exercise, weight, notes
 */
async function loadWorkoutEntries() {
    const spreadsheetId = window.CONFIG.SPREADSHEET_ID;
    const range = 'Workout_Entries!A2:E'; // Skip header row

    try {
        // URL encode the range to handle special characters in sheet names
        const encodedRange = encodeURIComponent(range);
        const response = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}`,
            {
                headers: {
                    'Authorization': `Bearer ${AppState.accessToken}`
                }
            }
        );

        if (!response.ok) {
            const error = await response.json();
            const errorMsg = error.error?.message || 'Failed to load Workout_Entries sheet';
            // Provide more helpful error message
            if (errorMsg.includes('Unable to parse range')) {
                throw new Error(`Sheet "Workout_Entries" not found or range invalid. Please check that the sheet is named exactly "Workout_Entries" (case-sensitive).`);
            }
            throw new Error(errorMsg);
        }

        const data = await response.json();
        const rows = data.values || [];

        // Parse workout entries
        AppState.workoutEntries = rows.map((row, index) => ({
            rowIndex: index + 2, // +2 because we skip header and 0-indexed
            date: row[0]?.trim() || '',
            program_day: row[1]?.trim() || '',
            exercise: row[2]?.trim() || '',
            weight: row[3]?.trim() || '',
            notes: row[4]?.trim() || ''
        }));

    } catch (error) {
        console.error('Error loading Workout_Entries:', error);
        throw error;
    }
}

/**
 * Populate day selector with available program days
 */
function populateDaySelector() {
    elements.daySelect.innerHTML = '<option value="">Select a day...</option>';
    
    const days = Object.keys(AppState.programData).sort();
    for (const day of days) {
        const option = document.createElement('option');
        option.value = day;
        option.textContent = day;
        elements.daySelect.appendChild(option);
    }
}

/**
 * Handle date change - load workout for selected date
 */
function handleDateChange() {
    AppState.selectedDate = elements.dateInput.value;
    
    if (!AppState.selectedDate) {
        clearExercises();
        return;
    }

    // Try to find existing workout for this date
    const entriesForDate = AppState.workoutEntries.filter(
        entry => entry.date === AppState.selectedDate
    );

    if (entriesForDate.length > 0) {
        // Found existing workout - use its program_day
        const programDay = entriesForDate[0].program_day;
        AppState.selectedDay = programDay;
        elements.daySelect.value = programDay;
        displayExercises(programDay, entriesForDate);
    } else {
        // No existing workout - clear exercises
        AppState.selectedDay = null;
        elements.daySelect.value = '';
        clearExercises();
    }
}

/**
 * Handle day selection change - display exercises for selected day
 */
function handleDayChange() {
    AppState.selectedDay = elements.daySelect.value;
    
    if (!AppState.selectedDay) {
        clearExercises();
        return;
    }

    // Find existing entries for selected date and day
    const existingEntries = AppState.workoutEntries.filter(
        entry => entry.date === AppState.selectedDate && 
                 entry.program_day === AppState.selectedDay
    );

    displayExercises(AppState.selectedDay, existingEntries);
}

/**
 * Display exercises for a given program day
 * @param {string} programDay - The program day to display
 * @param {Array} existingEntries - Existing workout entries for this date/day
 */
function displayExercises(programDay, existingEntries) {
    const exercises = AppState.programData[programDay] || [];
    
    if (exercises.length === 0) {
        elements.exercisesContainer.innerHTML = '<p>No exercises found for this day.</p>';
        elements.saveButton.disabled = true;
        return;
    }

    // Create a map of existing entries by exercise name for quick lookup
    const entriesMap = {};
    for (const entry of existingEntries) {
        entriesMap[entry.exercise] = entry;
    }

    // Clear container
    elements.exercisesContainer.innerHTML = '';

    // Create exercise cards
    for (const exercise of exercises) {
        const entry = entriesMap[exercise.exercise] || null;
        const card = createExerciseCard(exercise, entry);
        elements.exercisesContainer.appendChild(card);
    }

    elements.saveButton.disabled = false;
}

/**
 * Create an exercise card element
 * @param {Object} exercise - Exercise from program (exercise, sets, reps, notes)
 * @param {Object|null} entry - Existing workout entry (weight, notes)
 */
function createExerciseCard(exercise, entry) {
    const card = document.createElement('div');
    card.className = 'exercise-card';
    card.dataset.exerciseName = exercise.exercise;

    // Exercise header
    const header = document.createElement('div');
    header.className = 'exercise-header';

    const name = document.createElement('div');
    name.className = 'exercise-name';
    name.textContent = exercise.exercise;

    const prescription = document.createElement('div');
    prescription.className = 'exercise-prescription';
    prescription.textContent = `${exercise.sets} sets × ${exercise.reps} reps`;

    header.appendChild(name);
    header.appendChild(prescription);
    card.appendChild(header);

    // Coaching notes - display if notes exist and are not empty
    if (exercise.notes && exercise.notes.trim()) {
        const notes = document.createElement('div');
        notes.className = 'exercise-notes';
        notes.textContent = exercise.notes;
        card.appendChild(notes);
    }

    // Exercise fields
    const fields = document.createElement('div');
    fields.className = 'exercise-fields';

    // Weight input
    const weightGroup = document.createElement('div');
    weightGroup.className = 'field-group';

    const weightLabel = document.createElement('label');
    weightLabel.className = 'field-label';
    weightLabel.textContent = 'Weight';
    weightLabel.setAttribute('for', `weight-${exercise.exercise}`);

    const weightInput = document.createElement('input');
    weightInput.type = 'number';
    weightInput.id = `weight-${exercise.exercise}`;
    weightInput.className = 'field-input';
    weightInput.step = '0.5';
    weightInput.min = '0';
    weightInput.inputMode = 'decimal'; // Numeric keyboard on mobile
    weightInput.placeholder = 'Enter weight';
    weightInput.value = entry?.weight || '';

    weightGroup.appendChild(weightLabel);
    weightGroup.appendChild(weightInput);
    fields.appendChild(weightGroup);

    // Notes input
    const notesGroup = document.createElement('div');
    notesGroup.className = 'field-group';

    const notesLabel = document.createElement('label');
    notesLabel.className = 'field-label';
    notesLabel.textContent = 'Notes';
    notesLabel.setAttribute('for', `notes-${exercise.exercise}`);

    const notesInput = document.createElement('textarea');
    notesInput.id = `notes-${exercise.exercise}`;
    notesInput.className = 'field-textarea';
    notesInput.placeholder = 'Optional workout notes';
    notesInput.value = entry?.notes || '';

    notesGroup.appendChild(notesLabel);
    notesGroup.appendChild(notesInput);
    fields.appendChild(notesGroup);

    card.appendChild(fields);

    return card;
}

/**
 * Clear exercises container
 */
function clearExercises() {
    elements.exercisesContainer.innerHTML = '';
    elements.saveButton.disabled = true;
}

/**
 * Clear app content
 */
function clearAppContent() {
    clearExercises();
    elements.daySelect.innerHTML = '<option value="">Select a day...</option>';
}

/**
 * Handle save button click - save workout entries to Google Sheets
 */
async function handleSave() {
    if (!AppState.selectedDate || !AppState.selectedDay) {
        showSaveStatus('Please select a date and program day', 'error');
        return;
    }

    const exercises = AppState.programData[AppState.selectedDay] || [];
    if (exercises.length === 0) {
        showSaveStatus('No exercises to save', 'error');
        return;
    }

    showLoading(true);
    elements.saveButton.disabled = true;
    clearSaveStatus();

    try {
        // Collect all entries for this date/day
        const entriesToSave = [];

        for (const exercise of exercises) {
            const weightInput = document.getElementById(`weight-${exercise.exercise}`);
            const notesInput = document.getElementById(`notes-${exercise.exercise}`);

            const weight = weightInput?.value?.trim() || '';
            const notes = notesInput?.value?.trim() || '';

            entriesToSave.push({
                date: AppState.selectedDate,
                program_day: AppState.selectedDay,
                exercise: exercise.exercise,
                weight: weight,
                notes: notes
            });
        }

        // Save to Google Sheets
        await saveWorkoutEntries(entriesToSave);

        // Reload workout entries to get updated data
        await loadWorkoutEntries();

        showSaveStatus('Workout saved successfully!', 'success');
        
        // Update display with saved data
        handleDateChange();

    } catch (error) {
        console.error('Error saving workout:', error);
        showSaveStatus('Failed to save workout: ' + (error.message || error), 'error');
    } finally {
        showLoading(false);
        elements.saveButton.disabled = false;
    }
}

/**
 * Save workout entries to Google Sheets
 * This implements the overwrite logic: one workout per day, one entry per exercise per date
 * @param {Array} entries - Array of entries to save
 */
async function saveWorkoutEntries(entries) {
    const spreadsheetId = window.CONFIG.SPREADSHEET_ID;
    const token = AppState.accessToken;

    // Find all existing entries for this date (one workout per day rule)
    // Delete all entries for the date, regardless of program_day
    const allEntriesForDate = AppState.workoutEntries.filter(
        entry => entry.date === AppState.selectedDate
    );

    // Find rows to delete (all existing entries for this date)
    const rowsToDelete = allEntriesForDate.map(entry => entry.rowIndex).sort((a, b) => b - a);

    // Delete existing entries (from bottom to top to preserve row indices)
    for (const rowIndex of rowsToDelete) {
        await deleteRow(spreadsheetId, token, 'Workout_Entries', rowIndex);
    }

    // Prepare new rows to append
    const newRows = entries.map(entry => [
        entry.date,
        entry.program_day,
        entry.exercise,
        entry.weight,
        entry.notes
    ]);

    // Append new entries
    if (newRows.length > 0) {
        await appendRows(spreadsheetId, token, 'Workout_Entries', newRows);
    }
}

/**
 * Delete a row from a sheet
 */
async function deleteRow(spreadsheetId, token, sheetName, rowIndex) {
    // Use the Sheets API batchUpdate to delete the row
    const request = {
        requests: [{
            deleteDimension: {
                range: {
                    sheetId: await getSheetId(spreadsheetId, token, sheetName),
                    dimension: 'ROWS',
                    startIndex: rowIndex - 1, // Convert to 0-indexed
                    endIndex: rowIndex
                }
            }
        }]
    };

    const response = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
        {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(request)
        }
    );

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'Failed to delete row');
    }
}

/**
 * Append rows to a sheet
 */
async function appendRows(spreadsheetId, token, sheetName, rows) {
    const range = `${sheetName}!A:E`;
    // URL encode the range to handle special characters in sheet names
    const encodedRange = encodeURIComponent(range);

    const response = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}:append?valueInputOption=USER_ENTERED`,
        {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                values: rows
            })
        }
    );

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'Failed to append rows');
    }
}

/**
 * Get sheet ID by name (required for batchUpdate operations)
 */
async function getSheetId(spreadsheetId, token, sheetName) {
    const response = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`,
        {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        }
    );

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'Failed to get sheet info');
    }

    const data = await response.json();
    const sheet = data.sheets?.find(s => s.properties.title === sheetName);
    
    if (!sheet) {
        throw new Error(`Sheet "${sheetName}" not found`);
    }

    return sheet.properties.sheetId;
}

/**
 * UI Helper Functions
 */
function showLoading(show) {
    if (show) {
        elements.loading.classList.remove('hidden');
    } else {
        elements.loading.classList.add('hidden');
    }
}

function showError(message) {
    elements.errorMessage.textContent = message;
    elements.error.classList.remove('hidden');
}

function clearError() {
    elements.error.classList.add('hidden');
    elements.errorMessage.textContent = '';
}

function showSaveStatus(message, type) {
    elements.saveStatus.textContent = message;
    elements.saveStatus.className = `save-status ${type}`;
    
    // Clear status after 5 seconds
    setTimeout(() => {
        clearSaveStatus();
    }, 5000);
}

function clearSaveStatus() {
    elements.saveStatus.textContent = '';
    elements.saveStatus.className = 'save-status';
}

// Initialize app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
